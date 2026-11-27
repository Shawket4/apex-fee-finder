# apex-fee-finder

The Apex route fee lookup: pick **company → terminal → drop-off** and see the
route and its fee. One framework-free TypeScript package, shared by:

- **the fee-finder page** (falcon-fees `web/`, a plain Astro page with its own login);
- **apex-react** (the office dashboard), as a page;
- **apex-maintenance-tauri** (the garage app), as an online-only module.

It is the whole lookup, not a widget: the three searchable pickers, **the route
section** (a large map, our trucks' best trip vs the Valhalla truck route as
toggle cards, where the two differ road by road, and the numbered major-road
list linked to the map), and **the result card** (recorded km, fee / band, or
the estimate with its confidence and evidence, and the "driven by our trucks"
row).

It only **renders the falcon-fees API's answers**. The estimate engine, the fee
rules and who may see a fee all stay in the private falcon-fees service; nothing
here computes a fee.

## Install

```jsonc
// package.json
"apex-fee-finder": "github:Shawket4/apex-fee-finder#v0.1.0",
"leaflet": "^1.9.4"
```

Leaflet is a **peer dependency**: install it next to this package. It is
imported lazily, the first time an answer has something to map. The built
`dist/` is committed (CI checks it matches the source), so installing from git
needs no build step.

```ts
import { mountFeeFinder } from 'apex-fee-finder';
import 'apex-fee-finder/style.css';
```

`apex-fee-finder/style.css` includes Leaflet's own CSS; do not import
`leaflet/dist/leaflet.css` for the finder (it does no harm if the app already
does for another map).

## API

```ts
function mountFeeFinder(el: HTMLElement, options: FeeFinderOptions): FeeFinder;

interface FeeFinder {
  destroy(): void;                      // abort requests, remove the map and listeners, empty `el`
  setLang(lang: 'ar' | 'en'): void;     // re-render, same route, no refetch
  setTheme(theme: 'light' | 'dark'): void;
}

interface FeeFinderOptions {
  apiBase: string;                      // "/public/distance-fetcher/api", or an absolute URL
  fetch?: (url: string, init: RequestInit) => Promise<Response>; // custom transport
  token?: () => string | null | undefined; // → Authorization: Bearer <token> (FalconGo JWT)
  credentials?: RequestCredentials;     // default 'same-origin'
  lang?: 'ar' | 'en';                   // default 'ar'
  theme?: 'light' | 'dark';             // default 'light'
  tileUrl?: string;                     // default OpenStreetMap standard tiles
  tileAttribution?: string;             // default the OSM credit
  onUnauthorized?: () => void;          // a data call got 401
  syncUrl?: boolean;                    // keep ?company=&terminal=&drop_off= in the URL (default false)
  initial?: { company?: string; terminal?: string; dropOff?: string };
  onChange?: (sel: { company: string; terminal: string; dropOff: string }) => void;
  feesWithheld?: boolean;               // render every fee as withheld (else /auth/session decides)
  healthCheck?: boolean;                // footer service-health line (default false)
  session?: boolean;                    // footer "Signed in as … · Sign out" (default false)
  documentTitle?: boolean;              // set document.title (default false)
  feeNote?: boolean;                    // "Fee / band is not a price" note (default true)
  layout?: 'fill' | 'page';             // default 'fill'
  idPrefix?: string;                    // default a unique "aff<n>"
  strings?: { ar?: Record<string, string>; en?: Record<string, string> }; // wording overrides
}
```

`mountFeeFinder` replaces `el`'s content with one root element,
`<div class="apex-fee-finder" lang dir data-theme>`. Everything the finder
draws, every id it uses (prefixed with `idPrefix`) and every style it applies
stays inside that root, so two finders can share a page. It never reads or
writes `<html>`, `document.title` (unless `documentTitle`), the URL (unless
`syncUrl`) or `localStorage`.

Also exported: the API types (`Quote`, `DropOff`, `MapRoutes`, …), `createApi`
/ `buildUrl` / `ApiError`, `messages` / `translator` (the string tables), and
`normalize` / `matches` (the Arabic-aware search folding).

### Auth and transport

Every call is a `GET` to `${apiBase}/<endpoint>` with `Accept: application/json`
and `cache: 'no-store'`.

- **Session cookie** (the fee-finder page): pass nothing. `credentials` is
  `'same-origin'`, so the page's cookie rides along.
- **Bearer token** (apps): pass `token: () => currentJwt`. It is read on every
  request, so a refreshed token is used from the next call on. Return `null`
  to send no header.
- **Custom transport** (the Tauri app): pass `fetch`, e.g. the HTTP plugin's
  fetch. It gets `(url, init)` with `init.signal` set; a transport that ignores
  the signal is fine (stale answers are dropped anyway).
- **401**: `onUnauthorized` is called once (again only after a later call has
  succeeded), the card shows "Your session has expired. Taking you to sign
  in…", and the host decides what to do. Without `onUnauthorized` the card says
  "You are not signed in, or your session has expired."

### Withheld fees

The server withholds fees from some callers and sends every `fee` as `null`
for them: a FalconGo user below permission 3, and any company whose fee column
is not a band. The finder renders a withheld fee as withheld when it knows:

- with a `token` (or `session`), it asks `GET /auth/session` once per mount;
  `fees: false` there means this user gets no fees. The drop-off list and the
  card wait for that answer, so they never draw a fee row first and relabel it;
- the host can say so itself with `feesWithheld: true`;
- an answer may say so with `fees_withheld: true` (`/drop-offs`, `/quote`;
  optional, not sent by the service today).

Then the finder:

- shows the fee figure as "— withheld" ("— محجوبة"), not "not recorded";
- lists drop-offs with their distance only;
- leaves the fee out of the evidence list, the map popups and the
  distance→fee cross-check (which it drops);
- never prints a fee from that answer, even if one slipped through.

A plain `fee: null` without the flag still reads "not recorded". The service
must also keep a withheld fee out of the English `detail` / `reason` prose it
composes; the finder shows that prose verbatim.

### Language and theme

Arabic (RTL) is the default; English is the other language. Digits are Western
in both. `setLang` rebuilds the markup in the other language and replays the
answers already on screen from memory, so the same route (and the route toggle's
choice) comes back without network calls. Names from the API and the service's
English `detail` strings are not translated.

`theme` is the root's `data-theme`; `setTheme` only flips it. Dark mode inverts
the map's tile pane only, so markers and lines keep their colours.

## Styling

`style.css` is built (see `scripts/build-css.mjs`) so that **every selector
starts with `.apex-fee-finder`**: it cannot restyle the host app, and the build
fails if a rule escapes the root. Its keyframes are prefixed (`aff-…`).

- **Font**: none. The finder inherits the host's font. (The fee-finder page
  sets IBM Plex Sans Arabic / IBM Plex Sans on its `body`.)
- **Colours**: apex-react's light and dark token sets, as custom properties
  on the root (`--background`, `--primary`, `--success`, `--warning`, …,
  `--route-best`, `--route-truck`, `--route-diff`). A host can override them on
  `.apex-fee-finder` / `.apex-fee-finder[data-theme='dark']`.
- **Direction**: logical properties throughout, driven by the root's `dir`.
  The map is always LTR.
- **Layout**: the root is a size container. Breakpoints follow the finder's own
  width, not the viewport's, so it lays out the same beside a sidebar:
  the pickers go to three columns from 38em, the map and road list go side by
  side once the route section is 60em wide.
  - `layout: 'fill'` (default): the finder fills its container.
  - `layout: 'page'`: for the standalone page, where the finder is the 44rem
    reading column; on screens 64em and wider the route section breaks out to
    `min(76rem, 100vw - 64px)`.
- It works under Tailwind's preflight (v3 and v4).

Map tiles come from `https://tile.openstreetmap.org` and are requested with
`referrerPolicy: 'strict-origin-when-cross-origin'` (OSM refuses tile requests
without a Referer; this sends the origin only, never the route in the query).
A webview or page CSP must allow `img-src` for that host (or your `tileUrl`).

## Examples

### A plain page (the fee-finder page)

```html
<main id="finder"></main>
<script type="module">
  import { mountFeeFinder } from 'apex-fee-finder';
  import 'apex-fee-finder/style.css';

  const BASE = '/public/distance-fetcher';
  const finder = mountFeeFinder(document.getElementById('finder'), {
    apiBase: `${BASE}/api`,
    lang: document.documentElement.lang === 'en' ? 'en' : 'ar',
    theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    layout: 'page',
    syncUrl: true,
    healthCheck: true,
    session: true,
    documentTitle: true,
    idPrefix: 'ff', // the skip link can point at #ff-result
    onUnauthorized: () => {
      const next = location.pathname + location.search;
      location.replace(`${BASE}/login/?expired=1&next=${encodeURIComponent(next)}`);
    },
  });
  // The page's own language / theme controls call finder.setLang(…) / finder.setTheme(…).
</script>
```

### React (apex-react, the Tauri app)

```tsx
import { useEffect, useRef } from 'react';
import { mountFeeFinder, type FeeFinder } from 'apex-fee-finder';
import 'apex-fee-finder/style.css';

export function FeeFinderPage({ lang, theme, token }: { lang: 'ar' | 'en'; theme: 'light' | 'dark'; token: () => string | null }) {
  const el = useRef<HTMLDivElement>(null);
  const finder = useRef<FeeFinder | null>(null);

  // Mount once; language and theme are pushed in, not remounted.
  useEffect(() => {
    finder.current = mountFeeFinder(el.current!, {
      apiBase: 'https://<falcon-fees host>/public/distance-fetcher/api',
      token,                       // FalconGo JWT
      lang,
      theme,
      onUnauthorized: () => {/* refresh the token, or send the user to sign in */},
      // fetch: tauriFetch,         // the garage app's transport
    });
    return () => finder.current?.destroy();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => finder.current?.setLang(lang), [lang]);
  useEffect(() => finder.current?.setTheme(theme), [theme]);

  return <div ref={el} />;
}
```

React StrictMode mounts, destroys and mounts again in development; that is
fine (`destroy()` aborts everything and empties the element).

## The API it calls

All under `apiBase`; the contract is falcon-fees' `API.md`.

| Call | When |
| --- | --- |
| `GET /companies` | on mount |
| `GET /terminals?company=` | a company is chosen |
| `GET /drop-offs?company=&terminal=&include_unmapped=1` | a terminal is chosen |
| `GET /quote?company=&terminal=&drop_off=` | a drop-off is chosen: the card (`result` is `exact`, `estimated` or `unknown`) |
| `GET /driven?company=&terminal=&drop_off=` | after the quote: the "driven by our trucks" row |
| `GET /routes?company=&terminal=&drop_off=` | after the quote: the two road routes, their `roads` (with `name_en`) and `road_difference` |
| `GET /health` | only with `healthCheck` |
| `GET /auth/session` | once per mount, with `token` or `session`: `fees` (may this user see fees?) and the footer's username. A 401 here is not "unauthorized" |
| `POST /auth/logout` | the sign-out form, only with `session` |

Each stage aborts the stages after it, so a slow answer to an older choice can
never overwrite a newer one. `/driven` and `/routes` are supplementary: if they
fail, the card and the map stay, and say so in one line.

## Develop

```sh
npm ci
npm run typecheck
npm test            # vitest + jsdom, with made-up fixtures (src/test/fixtures.ts)
npm run build       # rewrites dist/ — commit it with the source change
npm run check:dist  # what CI runs: dist/ must be exactly what the source builds to
```

The fixtures are invented (companies, places, roads, figures): this repository
is public. Keep it that way — no real customer names, routes or fees here.

Release: bump `version`, `npm run build`, commit, `git tag vX.Y.Z`, push the
tag, then bump the tag in the consumers.
