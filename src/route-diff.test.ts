import { describe, expect, it } from 'vitest';
import { decodePolyline, divergences, pathKm, type LatLng } from './route-diff.js';
import { densify, encodePolyline } from './test/fixtures.js';

describe('decodePolyline', () => {
  it("decodes Google's reference example", () => {
    // https://developers.google.com/maps/documentation/utilities/polylinealgorithm
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453],
    ]);
  });

  it('round-trips an encoded line', () => {
    const pts: LatLng[] = [
      [30.4, 31.2],
      [30.61234, 31.45678],
      [29.9, 32.1],
    ];
    expect(decodePolyline(encodePolyline(pts))).toEqual(pts);
  });

  it('keeps what decoded from a truncated string, and empty is empty', () => {
    const full = encodePolyline([
      [30, 31],
      [30.5, 31.5],
    ]);
    expect(decodePolyline(full.slice(0, -2))).toHaveLength(1);
    expect(decodePolyline('')).toEqual([]);
  });

  it('honours another precision', () => {
    expect(decodePolyline('_p~iF~ps|U', 6)[0]).toEqual([3.85, -12.02]);
  });
});

describe('pathKm', () => {
  it('sums great-circle legs', () => {
    // One degree of latitude is ~111.2 km.
    expect(pathKm([[30, 31], [31, 31]])).toBeCloseTo(111.19, 1);
    expect(pathKm([[30, 31], [30.5, 31], [31, 31]])).toBeCloseTo(111.19, 1);
    expect(pathKm([[30, 31]])).toBe(0);
  });
});

describe('divergences', () => {
  const A: LatLng = [30.4, 31.2];
  const B: LatLng = [30.9, 31.8];

  it('none when both routes take the same roads', () => {
    const r = densify([A, [30.6, 31.4], B]);
    expect(divergences(r, r)).toEqual([]);
  });

  it('finds the stretch where one route bows away, with its length and middle', () => {
    const truck = densify([A, [30.6, 31.4], [30.75, 31.6], B]);
    const best = densify([A, [30.6, 31.4], [30.82, 31.55], B]);
    const d = divergences(best, truck);
    expect(d).toHaveLength(1);
    expect(d[0]!.km).toBeGreaterThan(5);
    expect(d[0]!.km).toBeLessThan(80);
    const [lat, lng] = d[0]!.mid;
    expect(lat).toBeGreaterThan(30.6);
    expect(lng).toBeGreaterThan(31.4);
  });

  it('ignores a few hundred metres at the ends (geofence edge vs pin)', () => {
    const truck = densify([A, B]);
    const best = densify([[A[0] + 0.002, A[1]], B]); // ~220 m off at the start
    expect(divergences(best, truck)).toEqual([]);
  });

  it('keeps the three longest, in driving order', () => {
    // A straight line, and a zigzag that leaves it five times for different lengths.
    const base = densify([[30, 31], [30, 32]], 200);
    const zig: LatLng[] = [[30, 31]];
    const bumps = [0.1, 0.3, 0.5, 0.7, 0.9];
    const sizes = [0.03, 0.08, 0.05, 0.1, 0.02];
    bumps.forEach((x, i) => {
      zig.push([30, 31 + x - 0.04], [30 + sizes[i]!, 31 + x], [30, 31 + x + 0.04]);
    });
    zig.push([30, 32]);
    const d = divergences(densify(zig, 20), base);
    expect(d).toHaveLength(3);
    const mids = d.map((x) => x.mid[1]);
    expect([...mids].sort((a, b) => a - b)).toEqual(mids); // driving order
    // The 0.02 and 0.03 bumps are the two dropped.
    expect(mids.every((m) => m > 31.2)).toBe(true);
  });

  it('a route of one point has nothing to compare', () => {
    expect(divergences([A], [A, B])).toEqual([]);
  });
});
