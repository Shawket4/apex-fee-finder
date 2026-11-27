/**
 * Made-up API answers for the tests (and the local visual harness).
 *
 * Every company, terminal, drop-off, road and figure here is invented: this
 * repo is public. The shapes follow falcon-fees' API contract — every field
 * present, null where it does not apply, the three quote shapes
 * discriminated by `result`, all HTTP 200, errors as `{ "error": "…" }`.
 */

import type { Company, DropOff, Driven, MapRoutes, Quote, RoadStretch, Terminal } from '../types.js';

export const API_BASE = '/fees/api';

export const companies: Company[] = [
  { company: 'Nile Fuels', terminals: 2, drop_offs: 5, mappings: 6 },
  { company: 'Oasis Petroleum', terminals: 1, drop_offs: 2, mappings: 2 },
  { company: 'شركة الواحة', terminals: 1, drop_offs: 1, mappings: 1 },
];

const NORTH: [number, number] = [30.4, 31.2];
const STATION7: [number, number] = [30.9, 31.8];

export const terminals: Record<string, Terminal[]> = {
  'Nile Fuels': [
    { name: 'North Depot', mapped_drop_offs: 2, lat: NORTH[0], lng: NORTH[1], pinned: true },
    { name: 'River Yard', mapped_drop_offs: 1, lat: null, lng: null, pinned: false },
  ],
  'Oasis Petroleum': [{ name: 'East Gate', mapped_drop_offs: 2, lat: 29.9, lng: 32.1, pinned: true }],
  'شركة الواحة': [{ name: 'مستودع الشمال', mapped_drop_offs: 1, lat: 30.2, lng: 31.0, pinned: true }],
};

const row = (d: Partial<DropOff> & { name: string }): DropOff => ({
  mapped: false,
  distance_km: null,
  fee: null,
  osrm_distance_km: null,
  osrm_duration_min: null,
  lat: null,
  lng: null,
  pinned: false,
  ...d,
});

export const dropOffs: Record<string, DropOff[]> = {
  'Nile Fuels|North Depot': [
    row({ name: 'Canal Point', mapped: true, distance_km: 70.25, fee: 4, lat: 30.6, lng: 31.6, pinned: true }),
    row({ name: 'Station 7', mapped: true, distance_km: 118, fee: 6, osrm_distance_km: 121.4, osrm_duration_min: 97, lat: STATION7[0], lng: STATION7[1], pinned: true }),
    row({ name: 'Hill Stop', lat: 30.95, lng: 31.7, pinned: true }),
    row({ name: 'Far Away' }),
  ],
  'Nile Fuels|River Yard': [row({ name: 'Station 7', mapped: true, distance_km: 190, fee: 9, lat: STATION7[0], lng: STATION7[1], pinned: true })],
  'Oasis Petroleum|East Gate': [
    row({ name: 'Port Tank', mapped: true, distance_km: 64.5, fee: null, lat: 30.1, lng: 32.5, pinned: true }),
    row({ name: 'Dune Camp', lat: 29.7, lng: 32.4, pinned: true }),
  ],
  'شركة الواحة|مستودع الشمال': [row({ name: '١٥ مايو', mapped: true, distance_km: 42.5, fee: 0, lat: 29.85, lng: 31.37, pinned: true })],
};

/** Companies whose fees the server withholds in these fixtures. */
export const WITHHELD = new Set(['Oasis Petroleum']);

export function quote(company: string, terminal: string, dropOff: string): Quote {
  const list = dropOffs[`${company}|${terminal}`] ?? [];
  const d = list.find((x) => x.name === dropOff);
  const tm = (terminals[company] ?? []).find((x) => x.name === terminal);
  const common = { company, terminal, drop_off: dropOff, ...(WITHHELD.has(company) ? { fees_withheld: true } : {}) };
  const tCoords = tm && tm.pinned && tm.lat !== null && tm.lng !== null ? { lat: tm.lat, lng: tm.lng } : null;
  const dCoords = d && d.lat !== null && d.lng !== null ? { lat: d.lat, lng: d.lng } : null;
  if (d?.mapped) {
    return {
      result: 'exact',
      ...common,
      distance_km: d.distance_km,
      fee: d.fee,
      osrm_distance_km: d.osrm_distance_km,
      osrm_duration_min: d.osrm_duration_min,
      straight_line_km: tCoords && dCoords ? 77.7 : null,
      terminal_coords: tCoords,
      drop_off_coords: dCoords,
    };
  }
  if (dropOff === 'Hill Stop' || dropOff === 'Dune Camp') {
    const hide = WITHHELD.has(company);
    return {
      result: 'estimated',
      ...common,
      estimate: {
        distance_km: 125.5,
        fee: hide ? null : 6,
        confidence: 'high',
        method: 'nearby_drop_off',
        explanation: 'Station 7 is 4.2 km away and is mapped from North Depot at 118.0 km.',
        fee_from_distance_band: hide ? null : 7,
      },
      basis: [
        {
          method: 'nearby_drop_off',
          confidence: 'high',
          distance_km: 125.5,
          fee: hide ? null : 6,
          detail: 'Station 7 is 4.2 km from this drop-off and is mapped from this terminal.',
          reference: { company, terminal, drop_off: 'Station 7', distance_km: 118, fee: hide ? null : 6, lat: STATION7[0], lng: STATION7[1] },
        },
        {
          method: 'company_distance_ratio',
          confidence: 'low',
          distance_km: 131.2,
          fee: hide ? null : 7,
          detail: 'Straight line 119.3 km × median road ratio 1.10.',
          reference: null,
        },
      ],
      straight_line_km: 119.3,
      terminal_coords: tCoords,
      drop_off_coords: dCoords,
    };
  }
  return {
    result: 'unknown',
    ...common,
    reason: 'This drop-off is not pinned and no mapped drop-off from this terminal has a similar name.',
    basis: [],
    straight_line_km: null,
    terminal_coords: null,
    drop_off_coords: null,
  };
}

const drivenNone: Driven = {
  status: 'no_trips',
  trips: 0,
  typical_km: null,
  low_km: null,
  high_km: null,
  road_matched: null,
  first_day: null,
  latest_day: null,
  recorded_km: null,
  difference_km: null,
  difference_pct: null,
  verdict: null,
};

export function driven(company: string, terminal: string, dropOff: string): Driven {
  if (company === 'Nile Fuels' && terminal === 'North Depot' && dropOff === 'Station 7') {
    return {
      status: 'ok',
      trips: 18,
      typical_km: 132.2,
      low_km: 124.8,
      high_km: 139.4,
      road_matched: 15,
      first_day: '2026-08-20',
      latest_day: '2026-11-25',
      recorded_km: 118,
      difference_km: 14.2,
      difference_pct: 12,
      verdict: 'longer',
    };
  }
  return drivenNone;
}

/* Road geometry: a few waypoints, densified and encoded as polyline5. */

export function encodePolyline(points: [number, number][]): string {
  let out = '';
  let pLat = 0;
  let pLng = 0;
  const enc = (v: number) => {
    let x = v < 0 ? ~(v << 1) : v << 1;
    while (x >= 0x20) {
      out += String.fromCharCode((0x20 | (x & 0x1f)) + 63);
      x >>= 5;
    }
    out += String.fromCharCode(x + 63);
  };
  for (const [lat, lng] of points) {
    const a = Math.round(lat * 1e5);
    const b = Math.round(lng * 1e5);
    enc(a - pLat);
    enc(b - pLng);
    pLat = a;
    pLng = b;
  }
  return out;
}

export function densify(waypoints: [number, number][], perLeg = 40): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1]!;
    const b = waypoints[i]!;
    for (let k = 0; k < perLeg; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / perLeg, a[1] + ((b[1] - a[1]) * k) / perLeg]);
  }
  pts.push(waypoints[waypoints.length - 1]!);
  return pts;
}

const road = (name: string | null, ref: string | null, road_class: string, km: number, from_index: number, to_index: number, name_en: string | null = null): RoadStretch => ({
  name,
  name_en,
  ref,
  road_class,
  km,
  from_index,
  to_index,
});

// Both routes share the ends; our trucks' best trip bows north in the middle.
const truckPts = densify([NORTH, [30.6, 31.4], [30.75, 31.6], STATION7]);
const bestPts = densify([NORTH, [30.6, 31.4], [30.82, 31.55], STATION7]);

export function routes(company: string, terminal: string, dropOff: string): MapRoutes {
  if (company === 'Nile Fuels' && terminal === 'North Depot' && dropOff === 'Station 7') {
    return {
      status: 'ok',
      truck_route: {
        distance_km: 121.4,
        duration_min: 97,
        geometry: encodePolyline(truckPts),
        roads: [
          road('طريق الصحراء الشرقي', '99', 'trunk', 61.2, 0, 40, 'Eastern Desert Road'),
          road('طريق القناة, الميناء', null, 'primary', 48.8, 40, 80, 'Canal, Port Road'),
          road(null, null, 'residential', 11.4, 80, 120),
        ],
      },
      best_trip: {
        km: 118.6,
        drive_min: 131,
        day: '2026-10-12',
        geometry: encodePolyline(bestPts),
        roads: [
          road('طريق الصحراء الشرقي', '99', 'trunk', 61.2, 0, 40, 'Eastern Desert Road'),
          // No English name mapped: the English UI falls back to the Arabic one.
          road('طريق الحقول', null, 'secondary', 45.1, 40, 80),
          road(null, '7', 'primary', 12.3, 80, 120),
        ],
      },
      trips_considered: 15,
      set_aside: 2,
      difference_km: -2.8,
      difference_pct: -2.3,
      road_difference: {
        best_more: [{ name: 'طريق الحقول', name_en: null, ref: null, best_km: 45.1, truck_km: 0 }],
        truck_more: [{ name: 'طريق القناة, الميناء', name_en: 'Canal, Port Road', ref: null, best_km: 0, truck_km: 48.8 }],
      },
    };
  }
  return {
    status: 'ok',
    truck_route: null,
    best_trip: null,
    trips_considered: 0,
    set_aside: 0,
    difference_km: null,
    difference_pct: null,
    road_difference: null,
  };
}

export interface FakeCall {
  url: string;
  init: RequestInit;
}

export interface FakeApiOptions {
  base?: string;
  /** Answer these endpoints (path after the base, e.g. "quote") with this HTTP status. */
  status?: Record<string, number>;
  /** Hold these endpoints until the returned release function is called. */
  hold?: Set<string>;
  /** Delay every answer by this many ms. */
  delayMs?: number;
  /** `fees` on /auth/session (default true). */
  sessionFees?: boolean;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/**
 * A fetch that answers the falcon-fees endpoints from the fixtures above,
 * and records every call. Respects AbortSignal like a real fetch.
 */
export function fakeApi(opts: FakeApiOptions = {}) {
  const base = opts.base ?? API_BASE;
  const calls: FakeCall[] = [];
  const held: (() => void)[] = [];

  const answer = (path: string, p: URLSearchParams): Response => {
    const status = opts.status?.[path];
    if (status) return json(status, { error: status === 401 ? 'unauthorized' : 'simulated failure' });
    const need = (...k: string[]) => k.find((x) => !p.get(x));
    switch (path) {
      case 'health':
        return json(200, { status: 'ok', database: 'ok', mappings: 1234 });
      case 'auth/session':
        return json(200, { username: 'operator', fees: opts.sessionFees ?? true });
      case 'companies':
        return json(200, { data: companies });
      case 'terminals':
        if (need('company')) return json(400, { error: 'company is required' });
        return json(200, { data: terminals[p.get('company')!] ?? [] });
      case 'drop-offs': {
        if (need('company', 'terminal')) return json(400, { error: 'terminal is required' });
        const company = p.get('company')!;
        let list = dropOffs[`${company}|${p.get('terminal')}`] ?? [];
        if (p.get('include_unmapped') !== '1') list = list.filter((d) => d.mapped);
        return json(200, { data: list, ...(WITHHELD.has(company) ? { fees_withheld: true } : {}) });
      }
      case 'quote':
      case 'driven':
      case 'routes': {
        const missing = need('company', 'terminal', 'drop_off');
        if (missing) return json(400, { error: `${missing} is required` });
        const args = [p.get('company')!, p.get('terminal')!, p.get('drop_off')!] as const;
        return json(200, path === 'quote' ? quote(...args) : path === 'driven' ? driven(...args) : routes(...args));
      }
      default:
        return json(404, { error: 'not found' });
    }
  };

  const fetch = (url: string, init: RequestInit = {}): Promise<Response> => {
    calls.push({ url, init });
    const u = new URL(url, 'http://finder.test');
    const prefix = new URL(base, 'http://finder.test').pathname.replace(/\/+$/, '') + '/';
    const path = u.pathname.startsWith(prefix) ? u.pathname.slice(prefix.length) : u.pathname;
    return new Promise<Response>((resolve, reject) => {
      const signal = init.signal;
      const abort = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
      if (signal?.aborted) return abort();
      signal?.addEventListener('abort', abort, { once: true });
      const go = () => resolve(answer(path, u.searchParams));
      const later = () => (opts.delayMs ? setTimeout(go, opts.delayMs) : queueMicrotask(go));
      if (opts.hold?.has(path)) held.push(later);
      else later();
    });
  };

  return {
    fetch,
    calls,
    /** Paths called, in order (e.g. "quote?company=…"). */
    paths: () => calls.map((c) => new URL(c.url, 'http://finder.test').pathname.split('/').slice(-1)[0]),
    release: () => held.splice(0).forEach((f) => f()),
  };
}
