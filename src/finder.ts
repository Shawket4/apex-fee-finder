/**
 * The route fee lookup, mountable anywhere.
 *
 * Display-only. Company → Terminal → Drop-off cascade (searchable comboboxes),
 * then one quote. All data is fetched at runtime from the falcon-fees API.
 *
 * A quote fills two places: the route section directly under the pickers
 * (the map, the two road routes, their major roads) and the fee card below
 * it. Once both are up, two more calls fill in the card's "Driven by our
 * trucks" row and the route section's two routes (Valhalla's truck route and
 * our trucks' best trip), so nothing waits on the trip audit.
 *
 * Concurrency: each stage owns an AbortController. Starting a stage aborts that
 * stage and everything downstream, so a stale response can never overwrite a
 * fresher selection. Every `await` is followed by a `signal.aborted` check too.
 *
 * Restoring a selection (the URL with `syncUrl`, `initial`, or a language
 * switch): the wanted values go into `pending`, are consumed stage by stage as
 * the cascade confirms each value exists, and are dropped the moment the user
 * touches a picker.
 *
 * Language: `setLang` rebuilds the markup in the other language and replays
 * the cascade from the API client's cache of the answers already shown, so
 * the same route comes back without going to the network.
 *
 * Everything lives inside one root element in the host: no global ids (each
 * finder prefixes its own), no reads from <html>, and the document title is
 * only touched when asked.
 */

import { ApiError, createApi, isAbort, type Api, type FetchLike } from './api.js';
import { Combobox, type CbGroup } from './combobox.js';
import { DASH, feesAgree, isLocalRoad } from './format.js';
import { isLang, type Lang, type MessageOverrides, type Translate } from './i18n.js';
import { createLocale, type Locale } from './locale.js';
import {
  RouteMap,
  diffLetter as diffLetterOf,
  routeName as routeNameOf,
  type MapBasisPin,
  type MapSpec,
  type RouteKey,
  type RouteLine,
} from './map.js';
import type {
  BasisEntry,
  Company,
  Coords,
  DropOff,
  Driven,
  MapRoutes,
  Quote,
  QuoteEstimated,
  QuoteExact,
  QuoteUnknown,
  RoadShare,
  RoadStretch,
  Terminal,
} from './types.js';

export type Theme = 'light' | 'dark';

export interface FeeFinderSelection {
  company: string;
  terminal: string;
  dropOff: string;
}

export interface FeeFinderOptions {
  /**
   * The falcon-fees API root, e.g. "/public/distance-fetcher/api" (same
   * origin) or "https://host/public/distance-fetcher/api". A trailing slash is
   * tolerated.
   */
  apiBase: string;
  /** Custom transport (e.g. the Tauri HTTP plugin). Default: the global fetch. */
  fetch?: FetchLike;
  /**
   * Sends `Authorization: Bearer <token>` (a FalconGo JWT) on every call.
   * Called per request, so a refreshed token is picked up. Return null or ''
   * to send none and rely on the session cookie.
   */
  token?: () => string | null | undefined;
  /** fetch `credentials`. Default 'same-origin'. */
  credentials?: RequestCredentials;
  /** Default 'ar'. */
  lang?: Lang;
  /** Default 'light'. */
  theme?: Theme;
  /** Raster tile URL template. Default: OpenStreetMap standard tiles. */
  tileUrl?: string;
  /** Attribution HTML for `tileUrl`. Default: the OpenStreetMap credit. */
  tileAttribution?: string;
  /**
   * A data call answered 401 (session or token expired). The standalone page
   * redirects to its login page; an embedded app decides. Called once, then
   * again only after a later call has succeeded.
   */
  onUnauthorized?: () => void;
  /** Mirror the choice in the page URL (?company=…&terminal=…&drop_off=…) and restore it on mount. Default false. */
  syncUrl?: boolean;
  /** A route to restore on mount (ignored for any field the URL sets when syncUrl is on). */
  initial?: Partial<FeeFinderSelection>;
  /**
   * The chosen company / terminal / drop-off changed: called on every user
   * change, and once when a restore (`initial`, the URL, a language switch)
   * settles somewhere other than what was asked. Not called for the steps of
   * a restore. Read `initial` once at mount; don't remount on every change.
   */
  onChange?: (selection: FeeFinderSelection) => void;
  /**
   * The signed-in user may not see fees: every fee renders as withheld, even
   * if an answer carries one. Usually not needed: with a `token` (or
   * `session`) the finder asks GET /auth/session, whose `fees: false` does
   * the same.
   */
  feesWithheld?: boolean;
  /** Footer line with the service's health (GET /health). Default false. */
  healthCheck?: boolean;
  /** Footer "Signed in as … · Sign out" line (GET /auth/session, POST /auth/logout). Default false. */
  session?: boolean;
  /** Set document.title to the lookup's title (and keep it in the current language). Default false. */
  documentTitle?: boolean;
  /** The "Fee / band is not a price" note under the card. Default true. */
  feeNote?: boolean;
  /**
   * 'fill' (default): the finder fills its container and lays itself out by
   * the container's width. 'page': the finder is the standalone page's
   * reading column, and the route section breaks out of it to the viewport
   * width on wide screens.
   */
  layout?: 'fill' | 'page';
  /** Prefix for the ids inside the finder (default: a unique "aff<n>"). The result section is `${idPrefix}-result`. */
  idPrefix?: string;
  /** Per-language string overrides, e.g. `{ ar: { 'note.fee.body': '…' } }`. */
  strings?: MessageOverrides;
}

export interface FeeFinder {
  /** Abort everything in flight, remove the map and listeners, and empty the element. */
  destroy(): void;
  /** Re-render in another language, keeping the chosen route. */
  setLang(lang: Lang): void;
  setTheme(theme: Theme): void;
}

/* ------------------------------------------------------------------ */
/* DOM helpers                                                         */
/* ------------------------------------------------------------------ */

type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined>;

let instances = 0;

type Stage = 'companies' | 'terminals' | 'dropoffs' | 'quote';
const STAGES: readonly Stage[] = ['companies', 'terminals', 'dropoffs', 'quote'];

interface Pending {
  company: string;
  terminal: string;
  dropOff: string;
  /** A language switch: answer from the cache, keep the shown route key. */
  replay?: boolean;
}

interface Refs {
  companyCb: Combobox;
  terminalCb: Combobox;
  dropoffCb: Combobox;
  companyHint: HTMLElement;
  terminalHint: HTMLElement;
  dropoffHint: HTMLElement;
  resultEl: HTMLElement;
  resultHeading: HTMLElement;
  routeViewEl: HTMLElement;
  healthEl: HTMLElement | null;
  sessionEl: HTMLElement | null;
  sessionUserEl: HTMLElement | null;
}

/**
 * Mount the lookup into `el` (its previous content is replaced). Returns
 * handles to change language or theme, and to tear it down.
 */
export function mountFeeFinder(el: HTMLElement, options: FeeFinderOptions): FeeFinder {
  if (!el || typeof el.ownerDocument === 'undefined') throw new TypeError('mountFeeFinder: an element is required');
  if (!options || typeof options.apiBase !== 'string') throw new TypeError('mountFeeFinder: options.apiBase is required');

  const doc = el.ownerDocument;
  const win = doc.defaultView;
  const P = options.idPrefix || `aff${++instances}`;
  const id = (s: string) => `${P}-${s}`;

  let lang: Lang = isLang(options.lang) ? options.lang : 'ar';
  let theme: Theme = options.theme === 'dark' ? 'dark' : 'light';
  let loc: Locale = createLocale(lang, options.strings);
  let destroyed = false;

  const api: Api = createApi({
    apiBase: options.apiBase,
    fetch: options.fetch,
    token: options.token,
    credentials: options.credentials,
    onUnauthorized: options.onUnauthorized,
  });
  const routeMap = new RouteMap({
    tileUrl: options.tileUrl,
    tileAttribution: options.tileAttribution,
    locale: () => loc,
  });

  /* The current language, read at call time (setLang swaps `loc`). */
  const t: Translate = (key, vars) => loc.t(key, vars);
  const fmtKm = (v: number | null | undefined) => loc.km(v);
  const fmtFee = (v: number | null | undefined) => loc.fee(v);
  const fmtCount = (v: number | null | undefined) => loc.count(v);
  const fmtPct = (v: number | null | undefined) => loc.pct(v);
  const fmtDuration = (v: number | null | undefined) => loc.duration(v);
  const fmtDayRange = (a: string | null | undefined, b: string | null | undefined) => loc.dayRange(a, b);
  const methodLabel = (m: string) => loc.method(m);
  const methodDescription = (m: string) => loc.methodDesc(m);
  const confidenceLabel = (c: string) => loc.confidence(c);
  const shownRoadName = (r: { name: string | null; name_en?: string | null }) => loc.roadName(r);
  const routeName = (k: RouteKey) => routeNameOf(k, loc);
  const diffLetter = (i: number) => diffLetterOf(i, loc);

  function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null, ...children: Child[]): HTMLElementTagNameMap[K] {
    const node = doc.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') node.className = String(v);
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      }
    }
    for (const c of children) {
      if (c === null || c === undefined || c === false) continue;
      node.append(typeof c === 'string' || typeof c === 'number' ? String(c) : c);
    }
    return node;
  }

  const root = h('div', { class: options.layout === 'page' ? 'apex-fee-finder aff--page' : 'apex-fee-finder' });
  const applyRootAttrs = () => {
    root.lang = lang;
    root.dir = loc.dir;
    root.dataset.theme = theme;
  };
  applyRootAttrs();
  el.replaceChildren(root);

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */

  const state = {
    company: '',
    terminal: '',
    dropOff: '',
    companies: [] as Company[],
    terminals: [] as Terminal[],
    dropOffs: [] as DropOff[],
    /** The drop-off list said fees are withheld. */
    dropOffsWithheld: false,
    /** The route toggle's choice, kept across a language switch. */
    routeKey: null as RouteKey | null,
  };

  const controllers = new Map<Stage, AbortController>();
  const meta = new AbortController(); // health + session probes

  /** Abort `stage` and every stage after it; return a fresh signal for `stage`. */
  function begin(stage: Stage): AbortSignal {
    for (const s of STAGES.slice(STAGES.indexOf(stage))) {
      controllers.get(s)?.abort();
      controllers.delete(s);
    }
    const c = new AbortController();
    if (destroyed) c.abort();
    controllers.set(stage, c);
    return c.signal;
  }

  function errorMessage(e: unknown): string {
    if (e instanceof ApiError) {
      if (e.status === 401) return t(options.onUnauthorized ? 'err.expired' : 'err.unauthorized');
      if (e.kind === 'network') return t('err.network');
      if (e.kind === 'parse') return t('err.parse');
      if (e.status >= 500) return t('err.server', { msg: e.message });
      return t('err.rejected', { msg: e.message });
    }
    return t('err.generic');
  }

  /*
   * May this caller see fees? The service says so on /auth/session (`fees`,
   * false for a FalconGo user below permission 3) and sends their fees as
   * null either way; this only decides whether a null reads "withheld" or
   * "not recorded". Probed once per mount, when there is a session line to
   * fill or a token (a cookie user of the page always sees fees).
   */
  type Who = { username: string | null; fees: boolean | null };
  const who: Promise<Who> =
    options.session || options.token
      ? api.getSession(meta.signal).then(
          (s): Who => ({
            username: s && typeof s.username === 'string' && s.username ? s.username : null,
            fees: typeof s?.fees === 'boolean' ? s.fees : null,
          }),
          (): Who => ({ username: null, fees: null }),
        )
      : Promise.resolve({ username: null, fees: null });
  let sessionFees: boolean | null = null;
  void who.then((w) => {
    sessionFees = w.fees;
  });

  const withheld = (answer?: { fees_withheld?: boolean } | null) =>
    options.feesWithheld === true || sessionFees === false || answer?.fees_withheld === true;

  /* ------------------------------------------------------------------ */
  /* URL / host ⇄ state                                                  */
  /* ------------------------------------------------------------------ */

  function readPending(): Pending | null {
    const want = {
      company: (options.initial?.company ?? '').trim(),
      terminal: (options.initial?.terminal ?? '').trim(),
      dropOff: (options.initial?.dropOff ?? '').trim(),
    };
    if (options.syncUrl && win) {
      const p = new URLSearchParams(win.location.search);
      const company = (p.get('company') ?? '').trim();
      if (company) {
        want.company = company;
        want.terminal = (p.get('terminal') ?? '').trim();
        want.dropOff = (p.get('drop_off') ?? '').trim();
      }
    }
    return want.company ? want : null;
  }

  let pending: Pending | null = readPending();
  const replaying = () => pending?.replay === true;

  const selectionKey = (s: Partial<FeeFinderSelection>) => [s.company ?? '', s.terminal ?? '', s.dropOff ?? ''].map((v) => v.trim()).join('\u0000');
  // What the host already knows: what it asked for.
  let reported = selectionKey(options.initial ?? {});

  function report(): void {
    if (!options.onChange) return;
    const key = selectionKey(state);
    if (key === reported) return;
    reported = key;
    try {
      options.onChange({ company: state.company, terminal: state.terminal, dropOff: state.dropOff });
    } catch {
      /* the host's handler must not break the finder */
    }
  }

  /**
   * A restore is over (it reached the drop-off, or a value was missing, or a
   * stage failed). The host hears where it settled, if not where it asked.
   */
  function endRestore(): void {
    pending = null;
    report();
  }

  /**
   * The selection changed: mirror it into the URL and tell the host. Steps of
   * a restore are not reported one by one; endRestore() reports the result.
   */
  function selectionChanged(): void {
    if (options.syncUrl && win) {
      const url = new URL(win.location.href);
      const put = (k: string, v: string) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k));
      put('company', state.company);
      put('terminal', state.terminal);
      put('drop_off', state.dropOff);
      const next = url.pathname + (url.search ? url.search : '') + url.hash;
      const cur = win.location.pathname + win.location.search + win.location.hash;
      if (next !== cur) win.history.replaceState(win.history.state, '', next);
    }
    if (!pending) report();
  }

  /* ------------------------------------------------------------------ */
  /* Markup                                                              */
  /* ------------------------------------------------------------------ */

  let refs: Refs;

  function field(key: 'company' | 'terminal' | 'dropoff', step: number, labelKey: string) {
    const label = h(
      'label',
      { for: id(key), id: id(`${key}-label`) },
      h('span', { class: 'step', 'aria-hidden': 'true' }, String(step)),
      h('span', null, t(labelKey)),
    );
    const host = h('div', { class: 'cb' });
    const hint = h('div', { class: 'hint' });
    return { el: h('div', { class: 'field' }, label, host, hint), host, hint };
  }

  function build(): Refs {
    const company = field('company', 1, 'field.company');
    const terminal = field('terminal', 2, 'field.terminal');
    const dropoff = field('dropoff', 3, 'field.dropOff');

    const picker = h(
      'section',
      { class: 'picker', 'aria-labelledby': id('picker-heading') },
      h('h2', { id: id('picker-heading'), class: 'visually-hidden' }, t('app.pickerHeading')),
      h('div', { class: 'fields' }, company.el, terminal.el, dropoff.el),
    );

    // The route, front and centre: the map, our trucks' best trip and
    // Valhalla's truck route, and the major roads of the selected one.
    // Filled once a drop-off is chosen; hidden until then.
    const routeViewEl = h('section', { class: 'route-view', 'aria-labelledby': id('route-view-heading'), hidden: true });

    const resultHeading = h('h2', { id: id('result-heading'), class: 'visually-hidden' }, t('app.resultHeading'));
    const resultEl = h(
      'section',
      {
        class: 'result',
        id: id('result'),
        'aria-labelledby': id('result-heading'),
        'aria-live': 'polite',
        'aria-atomic': 'true',
        tabindex: '-1',
      },
      resultHeading,
    );

    root.append(picker, routeViewEl, resultEl);

    if (options.feeNote !== false) {
      root.append(
        h(
          'aside',
          { class: 'note', 'aria-label': t('fig.fee') },
          h('p', null, h('strong', null, t('note.fee.lead')), ' ', h('span', null, t('note.fee.body'))),
        ),
      );
    }

    let healthEl: HTMLElement | null = null;
    let sessionEl: HTMLElement | null = null;
    let sessionUserEl: HTMLElement | null = null;
    if (options.healthCheck || options.session) {
      const foot = h('footer', { class: 'foot' });
      if (options.healthCheck) {
        healthEl = h('p', { class: 'health', 'data-state': 'pending' }, t('health.checking'));
        foot.append(healthEl, h('p', null, t('foot.live')));
      }
      if (options.session) {
        // <bdi>, not <strong dir="auto">: a username is foreign data dropped
        // into an Arabic sentence, and one leading with a symbol or digit
        // ("_shot") otherwise reorders around the surrounding RTL text.
        sessionUserEl = h('bdi', null);
        sessionEl = h(
          'div',
          { class: 'session', hidden: true },
          h('span', null, h('span', null, t('session.signedInAs')), ' ', h('strong', null, sessionUserEl)),
          h('span', { 'aria-hidden': 'true' }, '·'),
          h(
            'form',
            { method: 'POST', action: api.url('auth/logout'), class: 'inline-form' },
            h('button', { type: 'submit', class: 'linkish' }, t('session.signOut')),
          ),
        );
        foot.append(sessionEl);
      }
      root.append(foot);
    }

    const companyCb = new Combobox(company.host, {
      id: id('company'),
      labelId: id('company-label'),
      openLabel: t('cb.open'),
      noMatchesText: () => t('cb.noMatches'),
      onChange: (v) => void onCompanyChosen(v, false),
    });
    const terminalCb = new Combobox(terminal.host, {
      id: id('terminal'),
      labelId: id('terminal-label'),
      openLabel: t('cb.open'),
      noMatchesText: () => t('cb.noMatches'),
      onChange: (v) => void onTerminalChosen(v, false),
    });
    const dropoffCb = new Combobox(dropoff.host, {
      id: id('dropoff'),
      labelId: id('dropoff-label'),
      openLabel: t('cb.open'),
      noMatchesText: () => t('cb.noMatchesDropOff'),
      onChange: (v) => void onDropOffChosen(v, false),
    });

    return {
      companyCb,
      terminalCb,
      dropoffCb,
      companyHint: company.hint,
      terminalHint: terminal.hint,
      dropoffHint: dropoff.hint,
      resultEl,
      resultHeading,
      routeViewEl,
      healthEl,
      sessionEl,
      sessionUserEl,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Picker helpers                                                      */
  /* ------------------------------------------------------------------ */

  function resetPicker(cb: Combobox, placeholder: string): void {
    cb.setOptions([]);
    cb.setPlaceholder(placeholder);
    cb.setDisabled(true);
  }

  function setHint(hint: HTMLElement, text: string, retry?: () => void): void {
    hint.replaceChildren();
    hint.classList.toggle('hint--error', Boolean(retry));
    if (text) hint.append(h('span', null, text));
    if (retry) {
      const btn = h('button', { type: 'button', class: 'retry' }, t('btn.retry'));
      btn.addEventListener('click', retry);
      hint.append(btn);
    }
  }

  const km = (v: number | null) => `${fmtKm(v)} ${t('unit.km')}`;

  /** A retry is a fresh request, never a replay. */
  const fresh = (fn: () => Promise<void>) => () => {
    if (pending) pending.replay = false;
    void fn();
  };

  /* ------------------------------------------------------------------ */
  /* Cascade                                                             */
  /* ------------------------------------------------------------------ */

  async function loadCompanies(): Promise<void> {
    const signal = begin('companies');
    const { companyCb, terminalCb, dropoffCb, companyHint, terminalHint, dropoffHint } = refs;
    resetPicker(companyCb, t('ph.loadingCompanies'));
    companyCb.setBusy(true);
    resetPicker(terminalCb, t('ph.chooseCompanyFirst'));
    resetPicker(dropoffCb, t('ph.chooseTerminalFirst'));
    setHint(companyHint, '');
    setHint(terminalHint, '');
    setHint(dropoffHint, '');
    renderIdle();

    try {
      const list = await api.getCompanies(signal, { cached: replaying() });
      if (signal.aborted) return;
      companyCb.setBusy(false);
      state.companies = list;

      if (list.length === 0) {
        resetPicker(companyCb, t('ph.noCompanies'));
        setHint(companyHint, t('hint.noCompanies'), fresh(loadCompanies));
        endRestore();
        return;
      }

      companyCb.setOptions([
        {
          items: list.map((c) => ({
            value: c.company,
            label: c.company,
            meta: t('hint.companyMeta', { t: fmtCount(c.terminals), d: fmtCount(c.drop_offs), m: fmtCount(c.mappings) }),
          })),
        },
      ]);
      companyCb.setPlaceholder(t('ph.chooseCompany'));
      companyCb.setDisabled(false);
      setHint(companyHint, t('hint.companies', { n: fmtCount(list.length) }));

      const want = pending?.company;
      if (want && list.some((c) => c.company === want)) {
        companyCb.setValue(want);
        await onCompanyChosen(want, true);
      } else {
        endRestore();
      }
    } catch (e) {
      if (isAbort(e) || signal.aborted) return;
      companyCb.setBusy(false);
      resetPicker(companyCb, t('ph.failCompanies'));
      setHint(companyHint, errorMessage(e), fresh(loadCompanies));
      renderError(t('result.companiesFailed'), errorMessage(e), fresh(loadCompanies));
      endRestore();
    }
  }

  async function onCompanyChosen(name: string, restoring: boolean): Promise<void> {
    if (!restoring) pending = null;
    state.company = name;
    state.terminal = '';
    state.dropOff = '';
    state.terminals = [];
    state.dropOffs = [];
    selectionChanged();
    renderIdle();

    const { terminalCb, dropoffCb, companyHint, terminalHint, dropoffHint } = refs;
    const c = state.companies.find((x) => x.company === name);
    setHint(
      companyHint,
      c ? t('hint.companyMeta', { t: fmtCount(c.terminals), d: fmtCount(c.drop_offs), m: fmtCount(c.mappings) }) : '',
    );
    setHint(terminalHint, '');
    setHint(dropoffHint, '');

    if (!name) {
      begin('terminals'); // aborts anything downstream
      resetPicker(terminalCb, t('ph.chooseCompanyFirst'));
      resetPicker(dropoffCb, t('ph.chooseTerminalFirst'));
      return;
    }
    await loadTerminals();
  }

  function terminalMeta(tm: Terminal): string {
    return [t('hint.terminalMeta', { n: fmtCount(tm.mapped_drop_offs) }), tm.pinned ? '' : t('hint.notPinned')]
      .filter(Boolean)
      .join(' · ');
  }

  async function loadTerminals(): Promise<void> {
    const signal = begin('terminals');
    const company = state.company;
    const { terminalCb, dropoffCb, terminalHint, dropoffHint } = refs;
    resetPicker(terminalCb, t('ph.loadingTerminals'));
    terminalCb.setBusy(true);
    resetPicker(dropoffCb, t('ph.chooseTerminalFirst'));
    setHint(terminalHint, '');
    setHint(dropoffHint, '');

    try {
      const list = await api.getTerminals(company, signal, { cached: replaying() });
      if (signal.aborted) return;
      terminalCb.setBusy(false);
      state.terminals = list;

      if (list.length === 0) {
        resetPicker(terminalCb, t('ph.noTerminals'));
        setHint(terminalHint, t('hint.noTerminals', { company }));
        endRestore();
        return;
      }

      terminalCb.setOptions([{ items: list.map((tm) => ({ value: tm.name, label: tm.name, meta: terminalMeta(tm) })) }]);
      terminalCb.setPlaceholder(t('ph.chooseTerminal'));
      terminalCb.setDisabled(false);
      setHint(terminalHint, t('hint.terminals', { n: fmtCount(list.length) }));

      const want = pending?.terminal;
      if (want && list.some((tm) => tm.name === want)) {
        terminalCb.setValue(want);
        await onTerminalChosen(want, true);
      } else {
        endRestore();
      }
    } catch (e) {
      if (isAbort(e) || signal.aborted) return;
      terminalCb.setBusy(false);
      resetPicker(terminalCb, t('ph.failTerminals'));
      setHint(terminalHint, errorMessage(e), fresh(loadTerminals));
      endRestore();
    }
  }

  async function onTerminalChosen(name: string, restoring: boolean): Promise<void> {
    if (!restoring) pending = null;
    state.terminal = name;
    state.dropOff = '';
    state.dropOffs = [];
    selectionChanged();
    renderIdle();

    const { dropoffCb, terminalHint, dropoffHint } = refs;
    const tm = state.terminals.find((x) => x.name === name);
    setHint(terminalHint, tm ? terminalMeta(tm) : '');
    setHint(dropoffHint, '');

    if (!name) {
      begin('dropoffs');
      resetPicker(dropoffCb, t('ph.chooseTerminalFirst'));
      return;
    }
    await loadDropOffs();
  }

  async function loadDropOffs(): Promise<void> {
    const signal = begin('dropoffs');
    const { company, terminal } = state;
    const { dropoffCb, dropoffHint } = refs;
    resetPicker(dropoffCb, t('ph.loadingDropOffs'));
    dropoffCb.setBusy(true);
    setHint(dropoffHint, '');

    try {
      const [answer] = await Promise.all([api.getDropOffs(company, terminal, signal, { cached: replaying() }), who]);
      if (signal.aborted) return;
      const list = answer.data;
      dropoffCb.setBusy(false);
      state.dropOffs = list;
      state.dropOffsWithheld = withheld(answer);

      const mapped = list.filter((d) => d.mapped);
      const unmapped = list.filter((d) => !d.mapped);

      if (list.length === 0) {
        resetPicker(dropoffCb, t('ph.noDropOffs'));
        setHint(dropoffHint, t('hint.noDropOffs', { terminal, company }));
        endRestore();
        return;
      }

      const groups: CbGroup[] = [];
      if (mapped.length) {
        groups.push({
          label: t('group.recorded', { terminal, n: fmtCount(mapped.length) }),
          items: mapped.map((d) => ({
            value: d.name,
            label: d.name,
            // A withheld fee is left out, not shown as a dash: the row stays a distance.
            meta: state.dropOffsWithheld
              ? km(d.distance_km)
              : `${km(d.distance_km)} · ${t('basis.feeBand', { fee: fmtFee(d.fee) })}`,
          })),
        });
      }
      if (unmapped.length) {
        groups.push({
          label: t('group.estimateOnly', { terminal, n: fmtCount(unmapped.length) }),
          items: unmapped.map((d) => ({ value: d.name, label: d.name, tag: t('cb.estimateOnly') })),
        });
      }
      dropoffCb.setOptions(groups);
      dropoffCb.setPlaceholder(t('ph.chooseDropOff'));
      dropoffCb.setDisabled(false);

      const parts = [t('hint.dropOffs', { a: fmtCount(mapped.length) })];
      if (unmapped.length) parts.push(t('hint.dropOffsEst', { b: fmtCount(unmapped.length) }));
      setHint(dropoffHint, parts.join(' · '));

      const want = pending?.dropOff;
      if (want && list.some((d) => d.name === want)) {
        dropoffCb.setValue(want);
        await onDropOffChosen(want, true);
      } else {
        endRestore();
      }
    } catch (e) {
      if (isAbort(e) || signal.aborted) return;
      dropoffCb.setBusy(false);
      resetPicker(dropoffCb, t('ph.failDropOffs'));
      setHint(dropoffHint, errorMessage(e), fresh(loadDropOffs));
      endRestore();
    }
  }

  async function onDropOffChosen(name: string, restoring: boolean): Promise<void> {
    if (!restoring) pending = null;
    state.dropOff = name;
    selectionChanged();

    if (!name) {
      begin('quote');
      renderIdle();
      return;
    }
    await loadQuote();
    // Restored all the way down: nothing left to restore.
    if (restoring && pending && state.dropOff === name) endRestore();
  }

  async function loadQuote(): Promise<void> {
    const signal = begin('quote');
    const { company, terminal, dropOff } = state;
    const cached = replaying();
    if (!cached) state.routeKey = null;
    renderLoading();

    try {
      const [q] = await Promise.all([api.getQuote(company, terminal, dropOff, signal, { cached }), who]);
      if (signal.aborted) return;
      renderQuote(q);
    } catch (e) {
      if (isAbort(e) || signal.aborted) return;
      renderError(t('result.failed'), errorMessage(e), fresh(loadQuote));
      return;
    }
    await Promise.all([
      loadDriven(company, terminal, dropOff, signal, cached),
      loadRoutes(company, terminal, dropOff, signal, cached),
    ]);
  }

  /**
   * Fills the card's driven row. Shares the quote's signal, so picking another
   * route drops a late answer. Any failure reads as "unavailable": this row is
   * supplementary and must never turn the card into an error.
   */
  async function loadDriven(company: string, terminal: string, dropOff: string, signal: AbortSignal, cached: boolean): Promise<void> {
    let d: Driven | null = null;
    try {
      d = await api.getDriven(company, terminal, dropOff, signal, { cached });
    } catch (e) {
      if (isAbort(e) || signal.aborted) return;
      // A 401 is the host's to handle (onUnauthorized).
      if (e instanceof ApiError && e.status === 401) return;
    }
    if (signal.aborted) return;
    refs.resultEl.querySelector('section.driven')?.replaceWith(drivenSection(d));
  }

  /**
   * The route section's two road routes. Supplementary like the driven row:
   * any failure leaves the pins and says so in one line. Waits for the map to
   * be mounted so the first draw can fit the view.
   */
  async function loadRoutes(company: string, terminal: string, dropOff: string, signal: AbortSignal, cached: boolean): Promise<void> {
    const view = refs.routeViewEl.querySelector<HTMLElement>('.rv');
    const status = view?.querySelector<HTMLElement>('.route-status');
    const body = view?.querySelector<HTMLElement>('.rv-body');
    if (!view || !status || !body) return;

    let r: MapRoutes | null = null;
    try {
      r = await api.getRoutes(company, terminal, dropOff, signal, { cached });
    } catch (e) {
      if (isAbort(e) || signal.aborted) return;
      if (e instanceof ApiError && e.status === 401) return;
    }
    const mounted = await (mapReady ?? Promise.resolve(false));
    if (signal.aborted || !status.isConnected) return;

    const best: RouteLine | null = r?.best_trip
      ? { km: r.best_trip.km, minutes: r.best_trip.drive_min, geometry: r.best_trip.geometry, roads: r.best_trip.roads ?? null }
      : null;
    const truck: RouteLine | null = r?.truck_route
      ? {
          km: r.truck_route.distance_km,
          minutes: r.truck_route.duration_min,
          geometry: r.truck_route.geometry,
          roads: r.truck_route.roads ?? null,
        }
      : null;
    if (!r || r.status !== 'ok' || !mounted || (!best && !truck)) {
      const why = !r || r.status !== 'ok' ? 'routes.unavailable' : !mounted ? 'routes.noMap' : 'routes.none';
      status.textContent = t(why);
      return;
    }
    const answer = r;

    const live = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
    const roadsSlot = h('div', { class: 'rv-roads' });
    const notes = h('div', { class: 'route-notes' });
    const buttons = new Map<RouteKey, HTMLButtonElement>();
    let first = true;
    let list: RoadList | null = null;
    const select = (key: RouteKey) => {
      const line = key === 'best' ? best : truck;
      // Zoomed to a stretch of the other route: back to the whole route, since
      // the new list starts unzoomed (no "Whole route" button to get back).
      const wasZoomed = list?.zoomed() ?? false;
      const drawn = routeMap.drawRoutes({ best, truck, selected: key, fit: first, onRoad: (i) => list?.point(i) });
      if (wasZoomed) routeMap.zoomToStretch(null);
      for (const [k, b] of buttons) b.setAttribute('aria-pressed', String(k === key));
      list = line ? roadList(key, line, terminal, dropOff) : null;
      roadsSlot.replaceChildren(...(list ? [list.el] : []));
      body.classList.toggle('rv-body--no-roads', !list);
      notes.replaceChildren(
        ...routeNotes(answer, key, drawn?.divergences.map((d) => d.km) ?? [], Boolean(best && truck), Boolean(diff)),
      );
      notes.dataset.selected = key;
      view.dataset.selected = key;
      state.routeKey = key;
      // Announced on a switch, not on the first draw (the section itself is new).
      if (!first && line) live.textContent = t('rv.showing', { route: routeName(key), km: fmtKm(line.km) });
      first = false;
    };

    const choice = (key: RouteKey, line: RouteLine | null) => {
      const b = h(
        'button',
        {
          type: 'button',
          class: `rv-choice route-switch__btn route-switch__btn--${key}`,
          'aria-pressed': 'false',
          disabled: !line,
        },
        h(
          'span',
          { class: 'rv-choice__name' },
          h('span', { class: 'route-switch__swatch', 'aria-hidden': 'true' }),
          h('span', { class: 'route-switch__name' }, routeName(key)),
        ),
        line
          ? h(
              'span',
              { class: 'rv-choice__figs route-switch__km' },
              h('span', { class: 'rv-choice__km' }, h('b', null, fmtKm(line.km)), ' ', h('span', { class: 'unit' }, t('unit.km'))),
              h(
                'span',
                { class: 'rv-choice__time' },
                t(key === 'best' ? 'rv.timeStops' : 'rv.timeDrive', { time: fmtDuration(line.minutes) }),
              ),
            )
          : h('span', { class: 'rv-choice__missing route-switch__km' }, t(key === 'best' ? 'routes.bestMissing' : 'routes.truckMissing')),
        line
          ? h(
              'span',
              { class: 'rv-choice__sub' },
              key === 'best' && answer.best_trip
                ? t('rv.bestSub', { day: fmtDayRange(answer.best_trip.day, answer.best_trip.day) })
                : t('rv.truckSub'),
            )
          : null,
      );
      b.addEventListener('click', () => select(key));
      buttons.set(key, b);
      return b;
    };
    const toggle = h(
      'div',
      { class: 'rv-choices route-switch', role: 'group', 'aria-label': t('routes.aria') },
      choice('best', best),
      choice('truck', truck),
    );
    status.replaceWith(toggle, live);
    const diff = best && truck ? roadDifference(answer) : null;
    if (diff) toggle.after(diff);
    body.append(roadsSlot);
    body.after(notes);

    const mapNote = view.querySelector<HTMLElement>('.map-note');
    const straightKm = view.dataset.straightKm ? Number(view.dataset.straightKm) : NaN;
    if (mapNote) {
      mapNote.textContent = Number.isFinite(straightKm)
        ? `${t('routes.snapped')} ${t('map.note.routes', { km: fmtKm(straightKm) })}`
        : t('routes.snapped');
    }
    const kept = cached ? state.routeKey : null;
    select(kept === 'truck' && truck ? 'truck' : kept === 'best' && best ? 'best' : best ? 'best' : 'truck');
  }

  /* ------------------------------------------------------------------ */
  /* Major roads (the route section's list)                              */
  /* ------------------------------------------------------------------ */

  /** Splits a translated template on `{name}` and drops nodes in. */
  function fill(template: string, vars: Record<string, Child | Child[]>): Child[] {
    const out: Child[] = [];
    const re = /\{(\w+)\}/g;
    let last = 0;
    for (let m = re.exec(template); m; m = re.exec(template)) {
      out.push(template.slice(last, m.index));
      const v = vars[m[1]!];
      if (Array.isArray(v)) out.push(...v);
      else out.push(v === undefined ? m[0] : v);
      last = re.lastIndex;
    }
    out.push(template.slice(last));
    return out;
  }

  const ARABIC = /[؀-ۿ]/;

  /** An Arabic OSM name as the list shows it. */
  const fmtArabic = (name: string) => shownRoadName({ name, name_en: null });

  /** A road's name (an OSM proper noun, kept as mapped) and its number as a plate. */
  function roadName(r: { name: string | null; name_en?: string | null; ref: string | null; road_class?: string }): Child[] {
    // After a name, a screen reader hears "road number 244"; after "Road", just the number.
    const plate = (ref: string, spoken: boolean) =>
      h('span', { class: 'road-ref' }, spoken ? h('span', { class: 'visually-hidden' }, `${t('roads.refSr')} `) : null, ref);
    const name = shownRoadName(r);
    if (name) {
      return [
        h('bdi', { class: 'road-name', lang: ARABIC.test(name) ? 'ar' : null }, name),
        r.ref ? ' ' : null,
        r.ref ? plate(r.ref, true) : null,
      ];
    }
    if (r.ref) return [h('span', { class: 'road-name' }, t('roads.refName')), ' ', plate(r.ref, false)];
    return [
      h('span', { class: 'road-name road-name--none' }, r.road_class && isLocalRoad(r.road_class) ? t('roads.local') : t('roads.unnamed')),
    ];
  }

  interface RoadList {
    el: HTMLElement;
    /** The map pointed at stretch `i` (null: let go). */
    point: (i: number | null) => void;
    /** The map is zoomed to one of this list's stretches. */
    zoomed: () => boolean;
  }

  /**
   * The selected route's major roads in driving order, terminal to drop-off.
   * Pointing at a road (hover or keyboard focus) halos it on the map;
   * selecting it zooms there. Arrow keys move through the list.
   */
  function roadList(key: RouteKey, line: RouteLine, terminal: string, dropOff: string): RoadList | null {
    const roads: RoadStretch[] = Array.isArray(line.roads) ? line.roads : [];
    if (!roads.length) {
      return {
        el: h('p', { class: 'rv-roads__none' }, t('roads.unavailable')),
        point: () => {},
        zoomed: () => false,
      };
    }

    const steps: HTMLButtonElement[] = [];
    let zoomed: number | null = null;
    const whole = h('button', { type: 'button', class: 'rv-whole', hidden: true }, t('roads.whole'));
    const mark = (i: number | null) => {
      steps.forEach((b, k) => b.classList.toggle('is-active', k === i));
      routeMap.focusStretch(i);
    };
    const zoom = (i: number | null) => {
      zoomed = i;
      routeMap.zoomToStretch(i);
      whole.hidden = i === null;
      steps.forEach((b, k) => b.setAttribute('aria-current', k === i ? 'location' : 'false'));
    };
    whole.addEventListener('click', () => {
      zoom(null);
      steps[0]?.focus();
    });

    const end = (cls: string, glyph: string, name: string, role: string) =>
      h(
        'li',
        { class: `road-end road-end--${cls}` },
        h('span', { class: `pin pin--${cls === 'start' ? 'terminal' : 'dropoff'}`, 'aria-hidden': 'true' }, glyph),
        // The <bdi> inside a span stays inline: a name in the other script
        // isolates without turning into a block aligned the other way.
        h('span', { class: 'road-end__text' }, h('span', { class: 'road-end__name' }, h('bdi', null, name)), h('span', { class: 'road-end__role' }, role)),
      );

    const hintId = id('road-steps-hint');
    const items = roads.map((r, i) => {
      const b = h(
        'button',
        {
          type: 'button',
          class: 'road-step',
          'data-index': i,
          tabindex: i === 0 ? 0 : -1,
          'aria-current': 'false',
          'aria-describedby': hintId,
        },
        h('span', { class: 'road-step__n' }, fmtCount(i + 1), h('span', { class: 'visually-hidden' }, '. ')),
        h(
          'span',
          { class: 'road-step__main' },
          h('span', { class: 'road-step__name' }, ...roadName(r)),
          !r.name && !r.ref && !isLocalRoad(r.road_class) ? h('span', { class: 'road-step__kind' }, t(`class.${r.road_class}`)) : null,
        ),
        h('span', { class: 'road-step__km' }, km(r.km)),
      );
      b.addEventListener('mouseenter', () => mark(i));
      b.addEventListener('mouseleave', () => mark(null));
      b.addEventListener('focus', () => mark(i));
      b.addEventListener('blur', () => mark(null));
      b.addEventListener('click', () => zoom(zoomed === i ? null : i));
      b.addEventListener('keydown', (e) => {
        const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? steps.length - 1 : null;
        if (to === null || to < 0 || to >= steps.length) return;
        e.preventDefault();
        steps[i]!.tabIndex = -1;
        steps[to]!.tabIndex = 0;
        steps[to]!.focus();
      });
      steps.push(b);
      return h('li', null, b);
    });

    const listEl = h(
      'div',
      { class: `rv-roads__inner rv-roads--${key}` },
      h('div', { class: 'rv-roads__head' }, h('h3', null, t('roads.title')), whole),
      h(
        'ol',
        { class: `road-steps road-steps--${key}`, 'aria-label': t('roads.aria', { route: routeName(key) }) },
        end('start', 'T', terminal, t('roads.terminal')),
        ...items,
        end('end', 'D', dropOff, t('roads.dropOff')),
      ),
      h('p', { class: 'rv-roads__hint', id: hintId }, t('roads.hint')),
      // Only where an Arabic name stands in for a missing English one.
      roads.some((r) => r.name && shownRoadName(r) === fmtArabic(r.name)) && t('roads.source')
        ? h('p', { class: 'rv-roads__hint' }, t('roads.source'))
        : null,
    );
    return { el: listEl, point: mark, zoomed: () => zoomed !== null };
  }

  /** "Our trucks take road 11 and …; the truck route takes … instead." */
  function roadDifference(r: MapRoutes): HTMLElement | null {
    const d = r.road_difference;
    if (!d || !Array.isArray(d.best_more) || !Array.isArray(d.truck_more)) return null;
    if (!d.best_more.length && !d.truck_more.length) {
      return h('p', { class: 'rv-diff rv-diff--same' }, t('diff.same'));
    }
    const SHOWN = 3;
    const list = (shares: RoadShare[], side: 'best' | 'truck'): Child[] => {
      const shown = shares.slice(0, SHOWN).map((s) => [
        h('b', null, ...roadName(s)),
        ` (${t('diff.km', { km: fmtKm(side === 'best' ? s.best_km : s.truck_km) })})`,
      ]);
      const rest = shares.length - shown.length;
      const parts: Child[][] = rest > 0 ? [...shown, [t('diff.more', { n: fmtCount(rest) })]] : shown;
      const out: Child[] = [];
      parts.forEach((p, i) => {
        if (i > 0) out.push(i === parts.length - 1 ? t('list.and') : t('list.sep'));
        out.push(...p);
      });
      return out;
    };
    const lines: HTMLElement[] = [];
    if (d.best_more.length) lines.push(h('p', null, ...fill(t('diff.best'), { list: list(d.best_more, 'best') })));
    if (d.truck_more.length) {
      const k = d.best_more.length ? 'diff.truckInstead' : 'diff.truck';
      lines.push(h('p', null, ...fill(t(k), { list: list(d.truck_more, 'truck') })));
    }
    return h('div', { class: 'rv-diff', role: 'note' }, h('h3', null, t('diff.title')), ...lines);
  }

  /** The lines under the map for the selected route. */
  function routeNotes(r: MapRoutes, key: RouteKey, diffs: number[], both: boolean, roadsCompared: boolean): HTMLElement[] {
    const out: HTMLElement[] = [];
    // The km, day and time are on the toggle cards; what is left is how the
    // best trip was picked, and what the truck route obeys.
    if (key === 'best' && r.best_trip) {
      const n = fmtCount(r.trips_considered);
      out.push(
        h(
          'p',
          { class: 'route-notes__meta' },
          r.set_aside ? t('routes.bestBasisSetAside', { n, m: fmtCount(r.set_aside) }) : t('routes.bestBasis', { n }),
        ),
      );
    } else if (key === 'truck' && r.truck_route) {
      out.push(h('p', { class: 'route-notes__meta' }, t('routes.truckRules')));
    }

    // "Same roads all the way" only when the road comparison above can't say it.
    if (both && (diffs.length || !roadsCompared)) {
      const list = diffs.map((d, i) => t('routes.diffItem', { n: diffLetter(i), km: fmtKm(d) })).join(t('routes.listSep'));
      out.push(
        h(
          'p',
          { class: diffs.length ? 'route-notes__diff route-notes__diff--has' : 'route-notes__diff' },
          diffs.length ? t(key === 'best' ? 'routes.diffBest' : 'routes.diffTruck', { list }) : t('routes.noDiff'),
        ),
      );
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  function show(card: HTMLElement): void {
    refs.resultEl.replaceChildren(refs.resultHeading, card);
  }

  /** The route section above the card; hidden when there is no route to show. */
  function showRouteView(content: HTMLElement | null): void {
    refs.routeViewEl.replaceChildren(...(content ? [content] : []));
    refs.routeViewEl.hidden = !content;
  }

  /** The section's heading row: "The route", terminal → drop-off. */
  function routeViewHead(terminal: string, dropOff: string): HTMLElement {
    return h(
      'div',
      { class: 'rv-head' },
      h('h2', { id: id('route-view-heading'), class: 'rv-title' }, t('rv.title')),
      h(
        'p',
        { class: 'route rv-ends' },
        h('span', { class: 'place', dir: 'auto' }, terminal),
        h('span', { class: 'arrow', 'aria-hidden': 'true' }, t('route.arrow')),
        h('span', { class: 'visually-hidden' }, t('route.to')),
        h('span', { class: 'place', dir: 'auto' }, dropOff),
      ),
    );
  }

  function renderIdle(): void {
    showRouteView(null);
    show(
      h(
        'div',
        { class: 'card card--idle', 'data-state': 'idle' },
        h(
          'p',
          { class: 'idle-text' },
          state.company && state.terminal ? t('idle.dropOff') : state.company ? t('idle.terminal') : t('idle.all'),
        ),
      ),
    );
  }

  function renderLoading(): void {
    // Held open at its final size, so the card below does not jump.
    showRouteView(
      h(
        'div',
        { class: 'rv rv--loading', 'aria-busy': 'true' },
        routeViewHead(state.terminal, state.dropOff),
        h('div', { class: 'rv-body rv-body--no-roads' }, h('div', { class: 'rv-map' }, h('div', { class: 'map-placeholder', 'aria-hidden': 'true' }, t('map.loading')))),
      ),
    );
    show(
      h(
        'div',
        { class: 'card card--loading', 'data-state': 'loading', 'aria-busy': 'true' },
        h(
          'div',
          { class: 'skeleton', 'aria-hidden': 'true' },
          h('div', { class: 'bar w40' }),
          h('div', { class: 'bar big' }),
          h('div', { class: 'bar w70' }),
        ),
        h('p', { class: 'loading-text' }, t('loading.lookup', { terminal: state.terminal, dropOff: state.dropOff })),
      ),
    );
  }

  function renderError(title: string, detail: string, retry: () => void): void {
    showRouteView(null);
    const btn = h('button', { type: 'button', class: 'retry' }, t('btn.tryAgain'));
    btn.addEventListener('click', retry);
    show(
      h(
        'div',
        { class: 'card card--error', 'data-state': 'error', role: 'alert' },
        h('div', { class: 'card-head' }, h('span', { class: 'badge badge--error' }, t('badge.failed'))),
        h('p', { class: 'msg' }, title),
        h('p', { class: 'muted' }, detail),
        btn,
      ),
    );
  }

  function routeLine(company: string, terminal: string, dropOff: string): HTMLElement {
    return h(
      'p',
      { class: 'route' },
      h('span', { class: 'company', dir: 'auto' }, company),
      h('span', { class: 'place', dir: 'auto' }, terminal),
      h('span', { class: 'arrow', 'aria-hidden': 'true' }, t('route.arrow')),
      h('span', { class: 'visually-hidden' }, t('route.to')),
      h('span', { class: 'place', dir: 'auto' }, dropOff),
    );
  }

  function figure(label: string, value: string, unit: string | null, approx: boolean): HTMLElement {
    const empty = value === DASH;
    return h(
      'div',
      { class: 'figure' },
      h('dt', null, label),
      h(
        'dd',
        null,
        approx && !empty ? h('span', { class: 'approx', 'aria-hidden': 'true' }, '≈') : null,
        approx && !empty ? h('span', { class: 'visually-hidden' }, `${t('fig.approx')} `) : null,
        h('span', { class: `num${empty ? ' is-empty' : ''}` }, value),
        unit && !empty ? h('span', { class: 'unit' }, unit) : null,
        empty ? h('span', { class: 'visually-hidden' }, t('fig.notRecorded')) : null,
      ),
    );
  }

  /** A fee the server would not show this caller: a dash that says why. */
  function withheldFigure(label: string): HTMLElement {
    return h(
      'div',
      { class: 'figure figure--withheld', 'data-withheld': 'true' },
      h('dt', null, label),
      h('dd', null, h('span', { class: 'num is-empty', 'aria-hidden': 'true' }, DASH), h('span', { class: 'withheld' }, t('fig.withheld'))),
    );
  }

  function confidenceChip(c: string): HTMLElement {
    const level = c === 'high' ? 3 : c === 'medium' ? 2 : c === 'low' ? 1 : 0;
    const dots = h('span', { class: 'conf-dots', 'aria-hidden': 'true' });
    for (let i = 1; i <= 3; i++) dots.append(h('i', { class: i <= level ? 'on' : '' }));
    return h('span', { class: `conf conf--${c}` }, dots, confidenceLabel(c));
  }

  /* ------------------------------------------------------------------ */
  /* Driven by our trucks (supplementary, filled after the card)         */
  /* ------------------------------------------------------------------ */

  /** Placeholder the card is built with; `loadDriven` swaps it for the answer. */
  function drivenSlot(): HTMLElement {
    return h(
      'section',
      { class: 'driven', 'data-state': 'loading', 'aria-busy': 'true', 'aria-label': t('driven.title') },
      h('h3', null, t('driven.title')),
      h('p', { class: 'driven-note' }, t('driven.loading')),
    );
  }

  function drivenVerdict(d: Driven): string | null {
    const vars = {
      km: fmtKm(d.recorded_km),
      diffKm: fmtKm(d.difference_km === null ? null : Math.abs(d.difference_km)),
      pct: fmtPct(d.difference_pct === null ? null : Math.abs(d.difference_pct)),
    };
    switch (d.verdict) {
      case 'agrees':
        return t('driven.agrees', vars);
      case 'longer':
        return t('driven.longer', vars);
      case 'shorter':
        return t('driven.shorter', vars);
      case 'too_few':
        return t('driven.tooFew');
      case 'no_recorded':
        return t('driven.noRecorded');
      default:
        return null;
    }
  }

  function drivenSection(d: Driven | null): HTMLElement {
    const status = d?.status === 'ok' || d?.status === 'no_trips' ? d.status : 'unavailable';
    const verdict = status === 'ok' && d ? d.verdict : null;
    let cls = 'driven';
    if (verdict === 'longer' || verdict === 'shorter') cls += ' driven--conflict';
    else if (verdict === 'agrees') cls += ' driven--agree';

    const body: Child[] = [];
    if (status === 'ok' && d) {
      const showRange = d.low_km !== null && d.high_km !== null && d.low_km !== d.high_km;
      body.push(
        h(
          'p',
          { class: 'driven-figure' },
          h('span', { class: 'driven-label' }, t('driven.typical')),
          ' ',
          h('b', null, km(d.typical_km)),
          showRange ? h('span', { class: 'driven-range' }, ` · ${t('driven.range', { low: fmtKm(d.low_km), high: fmtKm(d.high_km) })}`) : null,
        ),
        h('p', { class: 'driven-meta' }, t('driven.count', { n: fmtCount(d.trips), days: fmtDayRange(d.first_day, d.latest_day) })),
      );
      const v = drivenVerdict(d);
      if (v) body.push(h('p', { class: 'driven-verdict' }, v));
      body.push(h('p', { class: 'driven-how' }, t('driven.how')));
    } else {
      body.push(h('p', { class: 'driven-note' }, t(status === 'no_trips' ? 'driven.noTrips' : 'driven.unavailable')));
    }

    return h(
      'section',
      { class: cls, 'data-state': status, 'data-verdict': verdict, 'aria-label': t('driven.title') },
      h('h3', null, t('driven.title')),
      ...body,
    );
  }

  function renderQuote(q: Quote): void {
    switch (q.result) {
      case 'exact':
        return renderExact(q);
      case 'estimated':
        return renderEstimated(q);
      case 'unknown':
        return renderUnknown(q);
      default:
        renderError(
          t('err.unexpectedResult'),
          t('err.unknownResultType', { type: String((q as { result?: unknown }).result) }),
          fresh(loadQuote),
        );
    }
  }

  /* ------------------------------------------------------------------ */
  /* Map (supplementary)                                                 */
  /* ------------------------------------------------------------------ */

  /** A usable pin. (0, 0) is how unpinned terminals are stored in the DB; treat it as unpinned. */
  function coordsOk(c: Coords | null | undefined): c is Coords {
    return (
      !!c &&
      typeof c.lat === 'number' &&
      typeof c.lng === 'number' &&
      Number.isFinite(c.lat) &&
      Number.isFinite(c.lng) &&
      !(c.lat === 0 && c.lng === 0)
    );
  }

  function buildMapSpec(q: Quote): MapSpec {
    const hideFees = withheld(q);
    const terminal = coordsOk(q.terminal_coords)
      ? { name: q.terminal, lat: q.terminal_coords.lat, lng: q.terminal_coords.lng }
      : null;
    const dropOff = coordsOk(q.drop_off_coords)
      ? { name: q.drop_off, lat: q.drop_off_coords.lat, lng: q.drop_off_coords.lng }
      : null;

    const basis: MapBasisPin[] = [];
    if (q.result === 'estimated' && Array.isArray(q.basis)) {
      q.basis.forEach((b, i) => {
        const r = b.reference;
        if (!r || !coordsOk({ lat: r.lat as number, lng: r.lng as number })) return;
        const otherTerminal = b.method === 'same_drop_off_other_terminal';
        basis.push({
          index: i + 1,
          name: otherTerminal ? r.terminal : r.drop_off,
          lat: r.lat as number,
          lng: r.lng as number,
          method: b.method,
          role: otherTerminal
            ? t('map.role.otherTerminal', { dropOff: r.drop_off })
            : t('map.role.neighbour', { terminal: r.terminal }),
          distance_km: r.distance_km,
          fee: hideFees ? null : r.fee,
        });
      });
    }
    return { kind: q.result, terminal, dropOff, straightLineKm: q.straight_line_km, basis };
  }

  interface MapSection {
    el: HTMLElement;
    spec: MapSpec | null;
  }

  /**
   * The route section for a quote: heading, the routes' toggle (filled by
   * loadRoutes), the map, and the road list beside it. Without any pin there
   * is nothing to map, and the section says so in one line.
   */
  function routeView(q: Quote): MapSection {
    const spec = buildMapSpec(q);
    const plottable = Boolean(spec.terminal || spec.dropOff || spec.basis.length);

    let note: string;
    if (spec.terminal && spec.dropOff) {
      note = spec.straightLineKm !== null ? t('map.note.both', { km: fmtKm(spec.straightLineKm) }) : t('map.note.bothNoKm');
      if (spec.basis.length) note += ` ${t('map.note.basis')}`;
    } else if (spec.terminal) {
      note = t('map.note.terminalOnly', { dropOff: q.drop_off });
    } else if (spec.dropOff) {
      note = t('map.note.dropOffOnly', { terminal: q.terminal });
    } else if (spec.basis.length) {
      note = t('map.note.basisOnly');
    } else {
      note = t('map.note.none');
    }

    const node = h(
      'div',
      { class: plottable ? 'rv' : 'rv rv--empty', 'data-straight-km': spec.straightLineKm ?? null },
      routeViewHead(q.terminal, q.drop_off),
      plottable ? h('p', { class: 'route-status', 'aria-live': 'polite' }, t('routes.loading')) : null,
      plottable
        ? h(
            'div',
            { class: 'rv-body rv-body--no-roads' },
            h(
              'div',
              { class: 'rv-map' },
              h('div', { class: 'map-slot' }, h('div', { class: 'map-placeholder', 'aria-hidden': 'true' }, t('map.loading'))),
            ),
          )
        : null,
      h('p', { class: 'map-note' }, note),
    );
    return { el: node, spec: plottable ? spec : null };
  }

  /** Resolves true once the route section's map is drawn, false if it failed or has none. */
  let mapReady: Promise<boolean> | null = null;

  /** Mount after the card is in the document. Never throws; failure degrades to a note. */
  function attachMap(section: MapSection): void {
    mapReady = null;
    if (!section.spec) return;
    const slot = section.el.querySelector<HTMLElement>('.map-slot');
    if (!slot) return;
    mapReady = routeMap.mount(slot, section.spec).then(
      () => slot.isConnected,
      () => {
        if (slot.isConnected) slot.replaceChildren(h('p', { class: 'map-failed' }, t('map.failed')));
        return false;
      },
    );
  }

  /* ------------------------------------------------------------------ */
  /* Cards                                                               */
  /* ------------------------------------------------------------------ */

  // The route section above carries the live truck route and the straight
  // line, so the card keeps the recorded figures and the driven km only.
  function renderExact(q: QuoteExact): void {
    const map = routeView(q);

    show(
      h(
        'article',
        { class: 'card card--exact', 'data-state': 'exact' },
        h(
          'div',
          { class: 'card-head' },
          h('span', { class: 'badge badge--exact' }, t('badge.exact')),
          routeLine(q.company, q.terminal, q.drop_off),
        ),
        h(
          'dl',
          { class: 'figures' },
          figure(t('fig.distance'), fmtKm(q.distance_km), t('unit.km'), false),
          withheld(q) ? withheldFigure(t('fig.fee')) : figure(t('fig.fee'), fmtFee(q.fee), null, false),
        ),
        drivenSlot(),
      ),
    );
    showRouteView(map.el);
    attachMap(map);
  }

  function basisItem(b: BasisEntry, index: number, hideFees: boolean): HTMLElement {
    const nums: string[] = [];
    if (b.distance_km !== null) nums.push(km(b.distance_km));
    if (b.fee !== null && !hideFees) nums.push(t('basis.feeBand', { fee: fmtFee(b.fee) }));

    const ref = b.reference;
    return h(
      'li',
      null,
      h(
        'div',
        { class: 'basis-head' },
        h('span', { class: 'what' }, `${fmtCount(index + 1)}. ${methodLabel(b.method)}`),
        h('span', { class: 'conf-text' }, confidenceLabel(b.confidence)),
        nums.length ? h('span', { class: 'nums' }, `${t('route.arrow')} ${nums.join(' · ')}`) : null,
      ),
      b.detail
        ? h(
            'p',
            { class: 'detail source-detail', lang: 'en', dir: 'ltr' },
            h('span', { class: 'source-label' }, t('est.sourceDetail')),
            b.detail,
          )
        : null,
      ref
        ? h(
            'p',
            { class: 'ref' },
            h('span', { class: 'tag' }, t('basis.recorded')),
            h('span', { class: 'place', dir: 'auto' }, ref.terminal),
            h('span', { 'aria-hidden': 'true' }, t('route.arrow')),
            h('span', { class: 'visually-hidden' }, t('route.to')),
            h('span', { class: 'place', dir: 'auto' }, ref.drop_off),
            h(
              'span',
              null,
              hideFees ? `· ${km(ref.distance_km)}` : `· ${km(ref.distance_km)} · ${t('basis.feeBand', { fee: fmtFee(ref.fee) })}`,
            ),
            ref.company && ref.company !== state.company ? h('span', { dir: 'auto' }, `(${ref.company})`) : null,
          )
        : null,
    );
  }

  function renderEstimated(q: QuoteEstimated): void {
    const est = q.estimate;
    const hideFees = withheld(q);
    const band = est.fee_from_distance_band;
    const hasBand = band !== null && Number.isFinite(band);
    const hasFee = est.fee !== null && Number.isFinite(est.fee);

    // Cross-check block: the company's own distance→fee curve, independent of
    // the method. It is a fee too, so it goes when fees are withheld.
    let crosscheck: HTMLElement | null = null;
    if ((hasBand || hasFee) && !hideFees) {
      let cls = 'crosscheck';
      const parts: Child[] = [];
      const curve = `${t('cross.curvePuts', { company: q.company, km: fmtKm(est.distance_km) })} `;
      if (!hasBand) {
        parts.push(t('cross.none'));
      } else if (!hasFee) {
        parts.push(curve, h('b', null, fmtFee(band)), t('cross.noFee'));
      } else if (feesAgree(band, est.fee)) {
        cls += ' crosscheck--agree';
        parts.push(curve, h('b', null, fmtFee(band)), ' — ', h('span', { class: 'verdict' }, t('cross.agree')));
      } else {
        cls += ' crosscheck--conflict';
        parts.push(
          h('span', { class: 'verdict' }, `${t('cross.disagree')} `),
          curve,
          h('b', null, fmtFee(band)),
          `${t('cross.butEstimate')} `,
          h('b', null, fmtFee(est.fee)),
          t('cross.treat'),
        );
      }
      crosscheck = h('section', { class: cls, 'aria-label': t('cross.title') }, h('h3', null, t('cross.title')), h('p', null, ...parts));
    }

    const basis = Array.isArray(q.basis) ? q.basis : [];
    const desc = methodDescription(est.method);
    const map = routeView(q);

    show(
      h(
        'article',
        { class: 'card card--estimate', 'data-state': 'estimated' },
        h(
          'div',
          { class: 'card-head' },
          h('span', { class: 'badge badge--estimate' }, t('badge.estimate')),
          routeLine(q.company, q.terminal, q.drop_off),
        ),
        h('p', { class: 'estimate-lede' }, t('est.lede', { terminal: q.terminal, dropOff: q.drop_off })),
        h(
          'dl',
          { class: 'figures' },
          figure(t('fig.estDistance'), fmtKm(est.distance_km), t('unit.km'), true),
          hideFees ? withheldFigure(t('fig.estFee')) : figure(t('fig.estFee'), fmtFee(est.fee), null, true),
        ),
        h(
          'div',
          { class: 'signal' },
          confidenceChip(est.confidence),
          h('span', { class: 'method' }, `${t('est.method')} `, h('b', null, methodLabel(est.method))),
        ),
        // The service's English explanation is not shown: the translated
        // method description says what was done, and the evidence list below
        // carries the names and figures it would repeat.
        desc ? h('p', { class: 'method-desc' }, desc) : null,
        crosscheck,
        drivenSlot(),
        basis.length
          ? h(
              'section',
              { class: 'basis', 'aria-label': t('basis.title', { n: fmtCount(basis.length) }) },
              h('h3', null, t('basis.title', { n: fmtCount(basis.length) })),
              h('ol', null, ...basis.map((b, i) => basisItem(b, i, hideFees))),
            )
          : null,
        h('p', { class: 'card-foot' }, t('est.foot')),
      ),
    );
    showRouteView(map.el);
    attachMap(map);
  }

  function renderUnknown(q: QuoteUnknown): void {
    const map = routeView(q);
    show(
      h(
        'article',
        { class: 'card card--unknown', 'data-state': 'unknown' },
        h(
          'div',
          { class: 'card-head' },
          h('span', { class: 'badge badge--unknown' }, t('badge.unknown')),
          routeLine(q.company, q.terminal, q.drop_off),
        ),
        q.reason
          ? h(
              'p',
              { class: 'reason source-detail', lang: 'en', dir: 'ltr' },
              h('span', { class: 'source-label' }, t('est.sourceDetail')),
              q.reason,
            )
          : h('p', { class: 'reason' }, t('unknown.fallback')),
        h('p', { class: 'muted' }, t('unknown.muted')),
        drivenSlot(),
      ),
    );
    showRouteView(map.el);
    attachMap(map);
  }

  /* ------------------------------------------------------------------ */
  /* Health + session (footer, optional, non-blocking)                   */
  /* ------------------------------------------------------------------ */

  function checkHealth(): void {
    const el = refs.healthEl;
    if (!el) return;
    api
      .getHealth(meta.signal, { cached: replaying() })
      .then((hl) => {
        if (destroyed || !el.isConnected) return;
        if (hl.database === 'ok') {
          el.dataset.state = 'ok';
          el.textContent = typeof hl.mappings === 'number' ? t('health.ok', { n: fmtCount(hl.mappings) }) : t('health.okNoCount');
        } else {
          el.dataset.state = 'bad';
          el.textContent = t('health.degraded', { db: hl.database });
        }
      })
      .catch((e: unknown) => {
        if (destroyed || isAbort(e) || !el.isConnected) return;
        el.dataset.state = 'bad';
        el.textContent = e instanceof ApiError && e.status === 503 ? t('health.unreachable') : t('health.unavailable');
      });
  }

  /** Footer "signed in as" affordance. Non-blocking; any failure just leaves it hidden. */
  function checkSession(): void {
    const box = refs.sessionEl;
    const user = refs.sessionUserEl;
    if (!box || !user) return;
    // Not signed in or the probe failed: no affordance.
    void who.then((w) => {
      if (destroyed || !box.isConnected || !w.username) return;
      user.textContent = w.username;
      box.hidden = false;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */

  function start(): void {
    refs = build();
    if (options.documentTitle) doc.title = t('app.titleTab');
    checkHealth();
    checkSession();
    void loadCompanies();
  }

  function teardownMarkup(): void {
    for (const c of controllers.values()) c.abort();
    controllers.clear();
    mapReady = null;
    if (refs) {
      refs.companyCb.destroy();
      refs.terminalCb.destroy();
      refs.dropoffCb.destroy();
    }
    root.replaceChildren();
  }

  start();

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      meta.abort();
      teardownMarkup();
      routeMap.destroy();
      root.remove();
      pending = null;
    },
    setLang(next: Lang) {
      if (destroyed || !isLang(next) || next === lang) return;
      lang = next;
      loc = createLocale(lang, options.strings);
      applyRootAttrs();
      const { company, terminal, dropOff } = state;
      // A restore already under way keeps its target; otherwise the shown route.
      const target = pending ?? { company, terminal, dropOff };
      teardownMarkup();
      pending = target.company ? { ...target, replay: true } : null;
      start();
    },
    setTheme(next: Theme) {
      if (destroyed || (next !== 'light' && next !== 'dark')) return;
      theme = next;
      applyRootAttrs();
    },
  };
}
