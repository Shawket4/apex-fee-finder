/**
 * Where one road-snapped route leaves another.
 *
 * Both routes on the map are polylines on the road network (Valhalla's truck
 * route, and Valhalla's map match of our best trip). Walking one of them in
 * 200 m steps, a point farther than THRESHOLD_M from every segment of the
 * other route is "off" it. A run of off points longer than MIN_KM is one
 * stretch where the two take different roads. Those stretches are what the
 * map highlights and numbers.
 *
 * The ends are not special-cased. A trip starts at the terminal geofence
 * edge and the truck route at the pin, a few hundred metres apart. MIN_KM is
 * what keeps that from reading as a different road.
 */
const THRESHOLD_M = 300;
const MIN_KM = 1.5;
const MAX_SHOWN = 3;
const STEP_M = 200;
const CELL_M = 500; // >= THRESHOLD_M, so a 3×3 neighbourhood covers it
/** Google's encoded polyline, precision 5 by default (what both routes use). */
export function decodePolyline(encoded, precision = 5) {
    const factor = 10 ** precision;
    const out = [];
    let i = 0;
    let lat = 0;
    let lng = 0;
    while (i < encoded.length) {
        for (let k = 0; k < 2; k++) {
            let shift = 0;
            let result = 0;
            let b;
            do {
                if (i >= encoded.length)
                    return out; // truncated: keep what decoded
                b = encoded.charCodeAt(i++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
            } while (b >= 0x20);
            const d = result & 1 ? ~(result >> 1) : result >> 1;
            if (k === 0)
                lat += d;
            else
                lng += d;
        }
        out.push([lat / factor, lng / factor]);
    }
    return out;
}
function haversineKm(a, b) {
    const r = Math.PI / 180;
    const dLat = (b[0] - a[0]) * r;
    const dLng = (b[1] - a[1]) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
}
export function pathKm(p) {
    let km = 0;
    for (let i = 1; i < p.length; i++)
        km += haversineKm(p[i - 1], p[i]);
    return km;
}
/** The stretches of `route` that are off `other`, longest first up to MAX_SHOWN, returned in driving order. */
export function divergences(route, other) {
    if (route.length < 2 || other.length < 2)
        return [];
    // Local flat projection in metres: fine at route scale, and the threshold
    // is a few hundred metres.
    const lat0 = (route.reduce((s, p) => s + p[0], 0) / route.length) * (Math.PI / 180);
    const kx = 111320 * Math.cos(lat0);
    const ky = 110540;
    const xy = (p) => [p[1] * kx, p[0] * ky];
    const segs = [];
    const grid = new Map();
    for (let i = 1; i < other.length; i++) {
        const [ax, ay] = xy(other[i - 1]);
        const [bx, by] = xy(other[i]);
        const s = segs.push([ax, ay, bx, by]) - 1;
        const x0 = Math.floor(Math.min(ax, bx) / CELL_M);
        const x1 = Math.floor(Math.max(ax, bx) / CELL_M);
        const y0 = Math.floor(Math.min(ay, by) / CELL_M);
        const y1 = Math.floor(Math.max(ay, by) / CELL_M);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 40000)
            continue; // a wild jump: not a road
        for (let cx = x0; cx <= x1; cx++) {
            for (let cy = y0; cy <= y1; cy++) {
                const key = `${cx},${cy}`;
                const list = grid.get(key);
                if (list)
                    list.push(s);
                else
                    grid.set(key, [s]);
            }
        }
    }
    const near = (p) => {
        const [px, py] = xy(p);
        const cx = Math.floor(px / CELL_M);
        const cy = Math.floor(py / CELL_M);
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                for (const s of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
                    const [ax, ay, bx, by] = segs[s];
                    const vx = bx - ax;
                    const vy = by - ay;
                    const len2 = vx * vx + vy * vy;
                    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2));
                    const ex = ax + t * vx - px;
                    const ey = ay + t * vy - py;
                    if (ex * ex + ey * ey <= THRESHOLD_M * THRESHOLD_M)
                        return true;
                }
            }
        }
        return false;
    };
    // Densify, so a long straight segment that bows away from the other route
    // in its middle is still caught.
    const dense = [route[0]];
    for (let i = 1; i < route.length; i++) {
        const a = route[i - 1];
        const b = route[i];
        const steps = Math.floor((haversineKm(a, b) * 1000) / STEP_M);
        for (let k = 1; k <= steps; k++) {
            const f = k / (steps + 1);
            dense.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        }
        dense.push(b);
    }
    const runs = [];
    let start = -1;
    const close = (end) => {
        const pts = dense.slice(Math.max(0, start - 1), Math.min(dense.length, end + 2));
        const km = pathKm(pts);
        if (km >= MIN_KM)
            runs.push({ points: pts, km, mid: midpoint(pts, km) });
        start = -1;
    };
    for (let i = 0; i < dense.length; i++) {
        const off = !near(dense[i]);
        if (off && start < 0)
            start = i;
        else if (!off && start >= 0)
            close(i - 1);
    }
    if (start >= 0)
        close(dense.length - 1);
    const kept = new Set([...runs].sort((a, b) => b.km - a.km).slice(0, MAX_SHOWN));
    return runs.filter((r) => kept.has(r));
}
function midpoint(pts, km) {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const d = haversineKm(a, b);
        if (acc + d >= km / 2) {
            const f = d === 0 ? 0 : (km / 2 - acc) / d;
            return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        }
        acc += d;
    }
    return pts[Math.floor(pts.length / 2)];
}
