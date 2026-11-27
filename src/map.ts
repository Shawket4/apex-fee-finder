/**
 * Supplementary route map (Leaflet, OpenStreetMap raster tiles by default).
 *
 * - Leaflet is imported lazily on the first mount, so a host that never gets
 *   a mappable result never loads it. It is a peer dependency.
 * - One map per finder, created on first use and reused; its container
 *   element is moved into the route section of whichever result is current.
 * - Markers are L.divIcon with inline markup — no image assets to mis-resolve
 *   under a non-root base. Their colours come from the finder's CSS tokens.
 * - Basemap: OSM standard tiles (keyless; labels Egypt in Arabic). Dark theme
 *   is a CSS filter on the tile pane only (see style.css), driven by the
 *   finder root's `data-theme`, so no JS is needed to follow the theme.
 * - The container is forced `dir="ltr"`: a map is geographic, not textual, and
 *   mirroring Leaflet's controls helps nobody.
 * - Tiles are the only external runtime dependency. Tile failures are
 *   reported inside the map frame and never throw.
 */

import type * as Leaflet from 'leaflet';
import type { Locale } from './locale.js';
import { decodePolyline, divergences, pathKm, type Divergence, type LatLng } from './route-diff.js';
import type { RoadStretch } from './types.js';

export interface MapPin {
  name: string;
  lat: number;
  lng: number;
}

export interface MapBasisPin extends MapPin {
  index: number; // 1-based, matches the "Supporting evidence" list
  method: string;
  /** What this pin is: the neighbouring drop-off, the other terminal, ... */
  role: string;
  distance_km: number | null;
  fee: number | null;
}

export interface MapSpec {
  kind: 'exact' | 'estimated' | 'unknown';
  terminal: MapPin | null;
  dropOff: MapPin | null;
  straightLineKm: number | null;
  basis: MapBasisPin[];
}

type L = typeof Leaflet;

// One host, no a/b/c subdomains: OSM retired those for HTTP/2.
export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
// OSM refuses browser tile requests that carry no Referer ("Access blocked",
// 403 on every tile). A page whose policy is same-origin strips it from
// cross-origin requests, so the tiles opt back in to sending the origin
// alone: OSM learns which site is asking, never the page's path or query
// (company, terminal, drop-off).
const TILE_REFERRER_POLICY = 'strict-origin-when-cross-origin';
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

interface Instance {
  L: L;
  map: Leaflet.Map;
  host: HTMLDivElement;
  frame: HTMLDivElement;
  tileNote: HTMLDivElement;
  layers: Leaflet.LayerGroup;
  /** The two road routes, redrawn on every toggle. */
  routes: Leaflet.LayerGroup;
  /** The halo under the road stretch the list is pointing at. */
  focus: Leaflet.LayerGroup;
  /** The selected route as drawn, for focusing and zooming to a stretch. */
  current: Drawn | null;
  /** The dashed pin-to-pin line, removed once a road route is drawn. */
  straight: Leaflet.Polyline | null;
  /** Pin positions of the current spec, for fitting routes and pins together. */
  pins: Leaflet.LatLngExpression[];
}

let leafletPromise: Promise<L> | null = null;

/** Leaflet's own CSS is part of this package's style.css; only the script is loaded here. */
function loadLeaflet(): Promise<L> {
  if (!leafletPromise) {
    leafletPromise = import('leaflet')
      .then((mod) => ((mod as { default?: L }).default ?? mod) as L)
      .catch((e: unknown) => {
        leafletPromise = null; // allow a retry on the next lookup
        throw e;
      });
  }
  return leafletPromise;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function pinIcon(L: L, cls: string, label: string, title: string): Leaflet.DivIcon {
  return L.divIcon({
    className: 'pin-wrap',
    html: `<span class="pin ${cls}" title="${escapeHtml(title)}"><span class="pin-glyph" aria-hidden="true">${escapeHtml(label)}</span></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -14],
    tooltipAnchor: [14, 0],
  });
}

/**
 * The popup card, matching the tracking map's tooltip in apex-react
 * (`features/tracking/map/info-html.ts`): a compact card whose title row
 * carries a small bordered icon button opening that exact coordinate in
 * Google Maps, with the detail rows beneath. Reused rather than reinvented so
 * a pin behaves the same in both products.
 *
 * Two details are taken from there deliberately:
 *
 *   * `dir` follows the UI language, NOT `dir="auto"`. Their code carries a
 *     comment about exactly this: auto resolved off the first strong
 *     character — the Arabic letters of a plate — and flipped an English
 *     card's contents. The same bug was in this file.
 *   * `https://www.google.com/maps?q=lat,lng`, the short keyless form. The
 *     Maps JavaScript API that the dashboard's Google host uses does need a
 *     billable key; this does not.
 */
function mapsButton(loc: Locale, lat: number, lng: number, name: string): string {
  const { t } = loc;
  const href = `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
  const label = `${t('map.openInGoogle')} — ${name}`;

  return (
    `<a class="pop-gmaps" href="${href}" target="_blank" rel="noopener noreferrer"` +
    ` translate="no" title="${escapeHtml(t('map.openInGoogle'))}"` +
    ` aria-label="${escapeHtml(label)}">` +
    `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"` +
    ` stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
    `<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>` +
    `<polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>` +
    `</a>`
  );
}

/** The popup card follows the UI language, never `dir="auto"`. */
function popupHtml(
  loc: Locale,
  title: string,
  role: string,
  lines: string[],
  coords?: { lat: number; lng: number },
): string {
  const body = lines.filter(Boolean).map((l) => `<div class="pop-line">${l}</div>`).join('');
  const button = coords ? mapsButton(loc, coords.lat, coords.lng, title) : '';

  return (
    `<div class="pop" dir="${loc.dir}">` +
    `<div class="pop-head">` +
    `<bdi class="pop-title">${escapeHtml(title)}</bdi>` +
    button +
    `</div>` +
    `<div class="pop-role">${escapeHtml(role)}</div>${body}</div>`
  );
}

/* ------------------------------------------------------------ routes -- */

export type RouteKey = 'best' | 'truck';

export interface RouteLine {
  km: number;
  minutes: number;
  /** polyline5, on the road network. */
  geometry: string;
  /** Major roads in driving order, ranges into `geometry`; null when unknown. */
  roads: RoadStretch[] | null;
}

export interface RouteDraw {
  best: RouteLine | null;
  truck: RouteLine | null;
  selected: RouteKey;
  /** Fit the view to both routes and the pins (first draw only). */
  fit: boolean;
  /** A road marker was pointed at (its stretch index) or left (null). */
  onRoad?: (index: number | null) => void;
}

interface Drawn {
  key: RouteKey;
  pts: LatLng[];
  /** Stretches whose vertex range fits the drawn line. */
  roads: RoadStretch[];
  /** Marker k sits where stretch k begins; stretch 0 begins at the terminal. */
  markers: Map<number, Leaflet.Marker>;
  /** Both routes and the pins: the "whole route" view. */
  whole: Leaflet.LatLngBounds | null;
}

export interface RouteDrawn {
  /** Where the selected route leaves the other one, in driving order. */
  divergences: Divergence[];
}

const decoded = new Map<string, LatLng[]>();
function points(geometry: string): LatLng[] {
  let p = decoded.get(geometry);
  if (!p) {
    if (decoded.size > 8) decoded.clear();
    p = decodePolyline(geometry);
    decoded.set(geometry, p);
  }
  return p;
}

const diffCache = new Map<string, Divergence[]>();
function diffsOf(route: string, other: string): Divergence[] {
  const key = `${route.length}:${route.slice(0, 32)}|${other.length}:${other.slice(0, 32)}`;
  let d = diffCache.get(key);
  if (!d) {
    if (diffCache.size > 8) diffCache.clear();
    d = divergences(points(route), points(other));
    diffCache.set(key, d);
  }
  return d;
}

/** Of the points ¼, ½ and ¾ along the route, the one farthest from every badge. */
function labelPoint(pts: LatLng[], badges: LatLng[]): LatLng | null {
  if (pts.length === 0) return null;
  const total = pathKm(pts);
  const along = (f: number): LatLng => {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      const d = pathKm([a, b]);
      if (acc + d >= total * f) {
        const k = d === 0 ? 0 : (total * f - acc) / d;
        return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      }
      acc += d;
    }
    return pts[pts.length - 1]!;
  };
  const candidates = [0.5, 0.25, 0.75].map(along);
  if (badges.length === 0) return candidates[0]!;
  const clearance = (p: LatLng) => Math.min(...badges.map((b) => pathKm([p, b])));
  return candidates.reduce((best, p) => (clearance(p) > clearance(best) ? p : best));
}

export function routeName(key: RouteKey, loc: Locale): string {
  return key === 'best' ? loc.t('routes.best') : loc.t('routes.truck');
}

export interface RouteMapOptions {
  /** Raster tile URL template. Default: OpenStreetMap standard tiles. */
  tileUrl?: string;
  /** Attribution HTML for those tiles. Default: the OpenStreetMap credit. */
  tileAttribution?: string;
  /** The finder's current language (read on every draw, so setLang applies at the next one). */
  locale: () => Locale;
}

/**
 * One finder's map. Created lazily on the first mappable answer and reused;
 * destroy() removes the Leaflet map.
 */
export class RouteMap {
  private inst: Instance | null = null;
  private destroyed = false;
  private readonly opts: RouteMapOptions;

  constructor(opts: RouteMapOptions) {
    this.opts = opts;
  }

  private create(L: L, doc: Document): Instance {
    const loc = this.opts.locale();
    const frame = doc.createElement('div');
    frame.className = 'map-frame';
    frame.setAttribute('dir', 'ltr');

    const host = doc.createElement('div');
    host.className = 'map-host';
    host.setAttribute('dir', 'ltr');
    host.setAttribute('role', 'region');
    host.setAttribute('aria-label', loc.t('map.aria'));

    const tileNote = doc.createElement('div');
    tileNote.className = 'map-tilenote';
    tileNote.hidden = true;
    tileNote.textContent = loc.t('map.tiles');

    frame.append(host, tileNote);

    const map = L.map(host, {
      zoomControl: true,
      scrollWheelZoom: false, // never hijack page scroll
      attributionControl: true,
      keyboard: true, // Tab moves through the map and out again; no trap
    });
    map.attributionControl.setPrefix(false);

    const osm = L.tileLayer(this.opts.tileUrl || OSM_TILE_URL, {
      maxZoom: 19,
      attribution: this.opts.tileAttribution ?? OSM_ATTRIBUTION,
      referrerPolicy: TILE_REFERRER_POLICY,
    });

    // Tile failure accounting: shown only when a whole view loaded nothing.
    let ok = 0;
    let bad = 0;
    osm.on('loading', () => {
      ok = 0;
      bad = 0;
    });
    osm.on('tileload', () => {
      ok++;
      tileNote.hidden = true;
    });
    osm.on('tileerror', () => {
      bad++;
      if (ok === 0) tileNote.hidden = false;
    });
    osm.on('load', () => {
      tileNote.hidden = !(ok === 0 && bad > 0);
    });
    osm.addTo(map);

    const layers = L.layerGroup().addTo(map);
    const routes = L.layerGroup().addTo(map);
    const focus = L.layerGroup().addTo(map);
    return { L, map, host, frame, tileNote, layers, routes, focus, current: null, straight: null, pins: [] };
  }

  /**
   * Mount the map into `slot`, plotting `spec`. Resolves when drawn. Rejects only
   * if Leaflet itself cannot be loaded; the caller decides how to degrade.
   * If `slot` leaves the document while Leaflet loads (user changed selection),
   * nothing is drawn.
   */
  async mount(slot: HTMLElement, spec: MapSpec): Promise<void> {
    const L = await loadLeaflet();
    if (!slot.isConnected || this.destroyed) return;

    if (!this.inst) this.inst = this.create(L, slot.ownerDocument);
    const inst = this.inst;
    const loc = this.opts.locale();
    const { t } = loc;
    inst.host.setAttribute('aria-label', t('map.aria'));
    inst.tileNote.textContent = t('map.tiles');
    slot.replaceChildren(inst.frame);

    inst.layers.clearLayers();
    inst.routes.clearLayers();
    inst.focus.clearLayers();
    inst.current = null;
    inst.straight = null;
    const bounds: Leaflet.LatLngExpression[] = [];

    const estimated = spec.kind === 'estimated';
    const dropCls = estimated ? 'pin--dropoff-est' : 'pin--dropoff';

    if (spec.terminal) {
      const tm = spec.terminal;
      const title = t('map.pin.terminal', { name: tm.name });
      const m = L.marker([tm.lat, tm.lng], { icon: pinIcon(L, 'pin--terminal', 'T', title), title, alt: title });
      m.bindTooltip(escapeHtml(tm.name), { permanent: true, direction: 'right', className: 'pin-label' });
      m.bindPopup(
        popupHtml(loc, tm.name, t('map.role.terminal'), [
          spec.straightLineKm !== null && spec.dropOff
            ? escapeHtml(t('map.straightTo', { name: spec.dropOff.name, km: loc.km(spec.straightLineKm) }))
            : '',
        ], { lat: tm.lat, lng: tm.lng }),
      );
      inst.layers.addLayer(m);
      bounds.push([tm.lat, tm.lng]);
    }

    if (spec.dropOff) {
      const d = spec.dropOff;
      const title = t('map.pin.dropOff', { name: d.name });
      const m = L.marker([d.lat, d.lng], { icon: pinIcon(L, dropCls, 'D', title), title, alt: title });
      m.bindTooltip(escapeHtml(d.name), { permanent: true, direction: 'right', className: 'pin-label' });
      m.bindPopup(
        popupHtml(loc, d.name, estimated ? t('map.role.dropOffEst') : t('map.role.dropOff'), [
          spec.straightLineKm !== null ? escapeHtml(t('map.straightFrom', { km: loc.km(spec.straightLineKm) })) : '',
        ], { lat: d.lat, lng: d.lng }),
      );
      inst.layers.addLayer(m);
      bounds.push([d.lat, d.lng]);
    }

    if (spec.terminal && spec.dropOff) {
      const line = L.polyline(
        [
          [spec.terminal.lat, spec.terminal.lng],
          [spec.dropOff.lat, spec.dropOff.lng],
        ],
        {
          className: estimated ? 'route-line route-line--est' : 'route-line',
          dashArray: '6 8',
          weight: 2.5,
          opacity: 0.9,
          lineCap: 'round',
        },
      );
      line.bindPopup(
        popupHtml(loc, t('map.straightLine'), t('map.notRoad'), [
          spec.straightLineKm !== null
            ? escapeHtml(t('map.betweenPins', { km: loc.km(spec.straightLineKm) }))
            : escapeHtml(t('map.distanceNA')),
        ]),
      );
      inst.layers.addLayer(line);
      inst.straight = line;
    }

    for (const b of spec.basis) {
      const title = t('map.pin.evidence', { n: b.index, name: b.name });
      const m = L.marker([b.lat, b.lng], {
        icon: pinIcon(L, 'pin--basis', String(b.index), title),
        title,
        alt: title,
        zIndexOffset: -100,
      });
      m.bindTooltip(escapeHtml(b.name), { permanent: false, direction: 'right', className: 'pin-label pin-label--basis' });
      const nums: string[] = [];
      if (b.distance_km !== null) nums.push(`${loc.km(b.distance_km)} ${t('unit.km')}`);
      if (b.fee !== null) nums.push(t('basis.feeBand', { fee: loc.fee(b.fee) }));
      m.bindPopup(
        popupHtml(loc, b.name, `${t('map.evidence', { n: b.index })} · ${b.role}`, [
          escapeHtml(loc.method(b.method)),
          nums.length ? escapeHtml(t('map.recorded', { nums: nums.join(' · ') })) : '',
        ], { lat: b.lat, lng: b.lng }),
      );
      inst.layers.addLayer(m);
      bounds.push([b.lat, b.lng]);

      if (spec.dropOff) {
        inst.layers.addLayer(
          L.polyline(
            [
              [b.lat, b.lng],
              [spec.dropOff.lat, spec.dropOff.lng],
            ],
            { className: 'basis-line', dashArray: '2 6', weight: 1.5, opacity: 0.85 },
          ),
        );
      }
    }

    inst.pins = bounds.slice();

    // Let the frame take its layout size before measuring.
    await nextFrame();
    if (!slot.isConnected || this.destroyed) return;
    inst.map.invalidateSize({ animate: false });

    if (bounds.length >= 2) {
      inst.map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 13, animate: false });
    } else if (bounds.length === 1) {
      inst.map.setView(bounds[0] as Leaflet.LatLngExpression, 11, { animate: false });
    }
  }

  /**
   * Draw the selected road route bold with its label, the other one faint and
   * dashed beside it, letter the stretches where the selected one leaves the
   * other, and number the places where it joins each of its major roads (the
   * road list's numbers). Returns null when no map is mounted (the caller
   * shows the notes anyway).
   */
  drawRoutes(d: RouteDraw): RouteDrawn | null {
    const inst = this.inst;
    if (!inst || this.destroyed) return null;
    const { L } = inst;
    const loc = this.opts.locale();
    const { t } = loc;
    inst.routes.clearLayers();
    inst.focus.clearLayers();
    inst.current = null;

    const sel = d.selected === 'best' ? d.best : d.truck;
    const otherKey: RouteKey = d.selected === 'best' ? 'truck' : 'best';
    const other = d.selected === 'best' ? d.truck : d.best;
    if (!sel && !other) return { divergences: [] };

    // Road routes replace the pin-to-pin line.
    if (inst.straight) {
      inst.layers.removeLayer(inst.straight);
      inst.straight = null;
    }

    const label = (key: RouteKey, r: RouteLine) =>
      `${escapeHtml(routeName(key, loc))} · ${escapeHtml(loc.km(r.km))} ${escapeHtml(t('unit.km'))} · ${escapeHtml(loc.duration(r.minutes))}`;

    if (other) {
      const line = L.polyline(points(other.geometry), {
        className: `road-route road-route--${otherKey} road-route--faint`,
        weight: 3,
        opacity: 0.6,
        dashArray: '2 7',
        lineCap: 'round',
      });
      line.bindTooltip(label(otherKey, other), { sticky: true, className: 'route-label' });
      inst.routes.addLayer(line);
    }

    const diffs = sel && other ? diffsOf(sel.geometry, other.geometry) : [];
    for (const dv of diffs) {
      inst.routes.addLayer(
        L.polyline(dv.points, { className: 'road-route-diff', weight: 12, opacity: 0.45, lineCap: 'round', interactive: false }),
      );
    }

    if (sel) {
      const pts = points(sel.geometry);
      inst.routes.addLayer(
        L.polyline(pts, {
          className: `road-route road-route--${d.selected}`,
          weight: 5,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round',
        }),
      );
      // The label goes where it covers no lettered stretch and no road marker.
      const markerAt = selectedRoads(sel, pts).slice(1).map((r) => pts[r.from_index]!);
      const at = labelPoint(pts, [...diffs.map((dv) => dv.mid), ...markerAt]);
      if (at) {
        inst.routes.addLayer(
          L.tooltip({ permanent: true, direction: 'top', className: `route-label route-label--${d.selected}` })
            .setLatLng(at)
            .setContent(label(d.selected, sel)),
        );
      }
    }

    // Lettered, so they never read as the numbered road markers.
    diffs.forEach((dv, i) => {
      const n = diffLetter(i, loc);
      const title = t('map.diff', { km: loc.km(dv.km) });
      const m = L.marker(dv.mid, {
        icon: L.divIcon({
          className: 'pin-wrap',
          html: `<span class="diff-badge" title="${escapeHtml(title)}">${n}</span>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        }),
        title,
        alt: title,
        keyboard: true,
      });
      m.bindTooltip(escapeHtml(title), { direction: 'top', className: 'route-label' });
      inst.routes.addLayer(m);
    });

    const all: Leaflet.LatLngExpression[] = [...inst.pins];
    for (const r of [d.best, d.truck]) if (r) all.push(...points(r.geometry));
    const whole = all.length >= 2 ? L.latLngBounds(all) : null;
    if (d.fit && whole) inst.map.fitBounds(whole, { padding: [36, 36], maxZoom: 13, animate: false });

    if (sel) {
      const pts = points(sel.geometry);
      const roads = selectedRoads(sel, pts);
      const markers = new Map<number, Leaflet.Marker>();
      // Where the route joins each road after the first (which starts at the
      // terminal pin).
      roads.forEach((r, k) => {
        if (k === 0) return;
        const title = t('roads.marker', { n: k + 1, road: loc.roadLabel(r) });
        const m = L.marker(pts[r.from_index]!, {
          icon: L.divIcon({
            className: 'pin-wrap road-marker',
            html: `<span class="road-badge road-badge--${d.selected}" title="${escapeHtml(title)}">${k + 1}</span>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          }),
          title,
          alt: title,
          keyboard: true,
          riseOnHover: true,
        });
        m.bindTooltip(escapeHtml(title), { direction: 'top', className: 'route-label' });
        m.on('mouseover', () => d.onRoad?.(k));
        m.on('mouseout', () => d.onRoad?.(null));
        m.on('click', () => {
          this.zoomToStretch(k);
          d.onRoad?.(k);
        });
        inst.routes.addLayer(m);
        const el = m.getElement();
        el?.addEventListener('focus', () => d.onRoad?.(k));
        el?.addEventListener('blur', () => d.onRoad?.(null));
        markers.set(k, m);
      });
      inst.current = { key: d.selected, pts, roads, markers, whole };
    }
    return { divergences: diffs };
  }

  /**
   * Halo the selected route's stretch `index` (null clears it) and lift its
   * marker. The halo goes under the route line, so the line stays crisp.
   */
  focusStretch(index: number | null): void {
    const inst = this.inst;
    if (!inst || this.destroyed) return;
    inst.focus.clearLayers();
    const cur = inst.current;
    if (!cur) return;
    for (const [k, m] of cur.markers) m.getElement()?.classList.toggle('is-active', k === index);
    const r = index === null ? undefined : cur.roads[index];
    if (!r) return;
    const seg = cur.pts.slice(r.from_index, r.to_index + 1);
    if (seg.length < 2) return;
    const halo = inst.L.polyline(seg, {
      className: `road-focus road-focus--${cur.key}`,
      weight: 14,
      opacity: 0.45,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    });
    inst.focus.addLayer(halo);
    halo.bringToBack();
  }

  /** Zoom to the selected route's stretch `index`, or back to the whole route (null). */
  zoomToStretch(index: number | null): void {
    const inst = this.inst;
    const cur = inst?.current;
    if (!inst || !cur || this.destroyed) return;
    const animate = !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const r = index === null ? undefined : cur.roads[index];
    const seg = r ? cur.pts.slice(r.from_index, r.to_index + 1) : [];
    const target = seg.length >= 2 ? inst.L.latLngBounds(seg) : cur.whole;
    if (target) inst.map.fitBounds(target, { padding: [36, 36], maxZoom: 14, animate });
  }

  destroy(): void {
    this.destroyed = true;
    const inst = this.inst;
    this.inst = null;
    if (!inst) return;
    try {
      inst.map.remove();
    } catch {
      /* already gone with its container */
    }
    inst.frame.remove();
  }
}

function nextFrame(): Promise<void> {
  return new Promise<void>((r) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => r());
    else setTimeout(r, 16);
  });
}

/** A route's stretches whose vertex range fits its drawn line. */
function selectedRoads(line: RouteLine, pts: LatLng[]): RoadStretch[] {
  return (line.roads ?? []).filter(
    (r) =>
      Number.isInteger(r.from_index) &&
      Number.isInteger(r.to_index) &&
      r.from_index >= 0 &&
      r.from_index <= r.to_index &&
      r.to_index < pts.length,
  );
}

/** The letter on the i-th different-road badge: A, B, C (أ، ب، ج in Arabic). */
export function diffLetter(i: number, loc: Locale): string {
  return [...loc.t('routes.diffLetters')][i] ?? String(i + 1);
}
