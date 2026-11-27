import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountFeeFinder, type FeeFinder, type FeeFinderOptions } from './finder.js';
import { API_BASE, fakeApi } from './test/fixtures.js';
import { pick, text, tick, until } from './test/dom.js';

let host: HTMLElement;
const mounted: FeeFinder[] = [];

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  history.replaceState(null, '', '/');
});

afterEach(() => {
  for (const f of mounted.splice(0)) f.destroy();
  document.body.replaceChildren();
});

function mount(opts: Partial<FeeFinderOptions> & { fetch: FeeFinderOptions['fetch'] }, el: HTMLElement = host): FeeFinder {
  const f = mountFeeFinder(el, { apiBase: API_BASE, idPrefix: 'ff', ...opts });
  mounted.push(f);
  return f;
}

const card = (el: ParentNode = host) => el.querySelector<HTMLElement>('.result .card');
const state = (el: ParentNode = host) => card(el)?.dataset.state;

async function walk(el: ParentNode, prefix: string, company: string, terminal: string, dropOff: string) {
  await pick(el, `${prefix}-company`, company);
  await pick(el, `${prefix}-terminal`, terminal);
  await pick(el, `${prefix}-dropoff`, dropOff);
}

describe('mountFeeFinder', () => {
  it('walks company → terminal → drop-off and renders the recorded card', async () => {
    const api = fakeApi();
    mount({ fetch: api.fetch, lang: 'en' });

    const root = host.querySelector<HTMLElement>('.apex-fee-finder')!;
    expect(root.lang).toBe('en');
    expect(root.dir).toBe('ltr');
    expect(root.dataset.theme).toBe('light');
    expect(state()).toBe('idle');

    await walk(host, 'ff', 'Nile Fuels', 'North Depot', 'Station 7');
    await until(() => state() === 'exact');

    const c = card()!;
    expect(text(c.querySelector('.badge'))).toBe('Recorded mapping');
    expect(text(c.querySelector('.route'))).toContain('Nile Fuels');
    const figures = [...c.querySelectorAll('.figure')].map((f) => text(f));
    expect(figures[0]).toBe('Distance118.0km');
    expect(figures[1]).toBe('Fee / band6');

    // The driven row fills in after the card.
    await until(() => c.querySelector('section.driven[data-state="ok"]'));
    const drivenRow = c.querySelector('section.driven')!;
    expect(text(drivenRow)).toContain('Typical trip 132.2 km');
    expect(drivenRow.getAttribute('data-verdict')).toBe('longer');
    expect(text(drivenRow)).toContain('Trucks drive 12% more than the recorded 118.0 km');

    // The route section: both routes as a toggle, the road list, the differences.
    const rv = host.querySelector<HTMLElement>('.route-view')!;
    expect(rv.hidden).toBe(false);
    await until(() => rv.querySelector('.rv-choices'));
    const choices = [...rv.querySelectorAll<HTMLButtonElement>('.rv-choice')];
    expect(choices.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(text(choices[0])).toContain("Our trucks' best trip");
    expect(text(choices[0])).toContain('118.6 km');
    expect(text(choices[1])).toContain('Valhalla truck route');
    expect(text(rv.querySelector('.rv-diff'))).toContain('Where the routes differ');
    const steps = [...rv.querySelectorAll('.road-step')].map((s) => text(s));
    expect(steps[0]).toContain('Eastern Desert Road');
    expect(steps[0]).toContain('99');
    // No English name mapped: the Arabic one stands in, isolated.
    expect(rv.querySelector('.road-step bdi[lang="ar"]')?.textContent).toBe('طريق الحقول');
    expect(text(rv.querySelector('.rv-roads'))).toContain('Road names are from OpenStreetMap');

    // Switching routes redraws the list for the other one.
    choices[1]!.click();
    expect(choices.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(text(rv.querySelector('.road-steps'))).toContain('Canal – Port Road');
    expect(text(rv.querySelector('.route-notes'))).toContain('legal at any hour');

    // The calls, in cascade order, all under apiBase.
    expect(api.paths()).toEqual(['companies', 'terminals', 'drop-offs', 'quote', 'driven', 'routes']);
    for (const call of api.calls) expect(call.url.startsWith(`${API_BASE}/`)).toBe(true);
    const dropOffsUrl = new URL(api.calls[2]!.url, 'http://x');
    expect(Object.fromEntries(dropOffsUrl.searchParams)).toEqual({ company: 'Nile Fuels', terminal: 'North Depot', include_unmapped: '1' });
  });

  it('the road list halos a road on hover/focus and zooms on select', async () => {
    const api = fakeApi();
    mount({ fetch: api.fetch, lang: 'en' });
    await walk(host, 'ff', 'Nile Fuels', 'North Depot', 'Station 7');
    const steps = await until(() => {
      const s = [...host.querySelectorAll<HTMLButtonElement>('.road-step')];
      return s.length ? s : null;
    });
    // One tab stop; arrows walk it.
    expect(steps.map((b) => b.tabIndex)).toEqual([0, -1, -1]);
    steps[0]!.focus();
    expect(steps[0]!.classList.contains('is-active')).toBe(true);
    steps[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(steps[1]);
    expect(steps.map((b) => b.tabIndex)).toEqual([-1, 0, -1]);
    expect(host.querySelector('path.road-focus--best')).not.toBeNull();

    const whole = host.querySelector<HTMLButtonElement>('.rv-whole')!;
    expect(whole.hidden).toBe(true);
    steps[1]!.click();
    expect(steps[1]!.getAttribute('aria-current')).toBe('location');
    expect(whole.hidden).toBe(false);
    whole.click();
    expect(whole.hidden).toBe(true);
    expect(steps.every((b) => b.getAttribute('aria-current') === 'false')).toBe(true);
    // Each step is described by this finder's own hint.
    expect(steps[0]!.getAttribute('aria-describedby')).toBe('ff-road-steps-hint');
    expect(host.querySelector('#ff-road-steps-hint')).not.toBeNull();
    // Numbered markers where the route joins roads 2 and 3, lettered halo where the routes part.
    expect([...host.querySelectorAll('.road-badge')].map((b) => b.textContent)).toEqual(['2', '3']);
    expect([...host.querySelectorAll('.diff-badge')].map((b) => b.textContent)).toEqual(['A']);
  });

  it('renders Arabic by default, with Western digits', async () => {
    const api = fakeApi();
    mount({ fetch: api.fetch });
    const root = host.querySelector<HTMLElement>('.apex-fee-finder')!;
    expect(root.lang).toBe('ar');
    expect(root.dir).toBe('rtl');
    expect(text(host.querySelector('label[for="ff-company"]'))).toContain('الشركة');

    await walk(host, 'ff', 'Nile Fuels', 'North Depot', 'Station 7');
    await until(() => state() === 'exact');
    expect(text(card()!.querySelector('.badge'))).toBe('ربط مسجّل');
    expect(text(card()!.querySelector('.figure'))).toBe('المسافة118.0كم');
  });

  it('shows the drop-offs grouped, recorded ones with their figures', async () => {
    const api = fakeApi();
    mount({ fetch: api.fetch, lang: 'en' });
    await pick(host, 'ff-company', 'Nile Fuels');
    await pick(host, 'ff-terminal', 'North Depot');
    await until(() => !host.querySelector<HTMLInputElement>('#ff-dropoff')!.disabled);
    const groups = [...host.querySelectorAll('#ff-dropoff-list .cb-group-label')].map((g) => text(g));
    expect(groups).toEqual(['Recorded from North Depot (2)', 'Not recorded from North Depot — estimate only (2)']);
    const meta = [...host.querySelectorAll('#ff-dropoff-list .cb-opt-meta')].map((m) => text(m));
    expect(meta).toEqual(['70.3 km · fee / band 4', '118.0 km · fee / band 6']);
    expect(text(host.querySelector('#ff-dropoff')!.closest('.field')!.querySelector('.hint'))).toBe('2 recorded · 2 estimate only');
  });

  it('renders an estimate with its evidence, cross-check and map note', async () => {
    const api = fakeApi();
    mount({ fetch: api.fetch, lang: 'en' });
    await walk(host, 'ff', 'Nile Fuels', 'North Depot', 'Hill Stop');
    await until(() => state() === 'estimated');
    const c = card()!;
    expect(text(c.querySelector('.badge'))).toBe('Estimate — no recorded mapping');
    expect(text(c.querySelectorAll('.figure')[0])).toContain('125.5');
    expect(text(c.querySelector('.crosscheck'))).toContain('Disagreement.');
    expect(c.querySelectorAll('.basis li')).toHaveLength(2);
    expect(text(c.querySelector('.basis .ref'))).toContain('fee / band 6');
    expect(text(host.querySelector('.map-note'))).toContain('Numbered amber pins');
  });

  it('renders an unknown route without inventing figures', async () => {
    const api = fakeApi();
    mount({ fetch: api.fetch, lang: 'en' });
    await walk(host, 'ff', 'Nile Fuels', 'North Depot', 'Far Away');
    await until(() => state() === 'unknown');
    expect(text(card()!.querySelector('.badge'))).toBe('No data');
    expect(host.querySelector('.route-view .rv--empty')).not.toBeNull();
    expect(text(host)).not.toMatch(/\b(null|NaN|undefined)\b/);
  });

  describe('withheld fees', () => {
    it('shows the answer’s withheld fee as withheld, and no fee anywhere', async () => {
      const api = fakeApi();
      mount({ fetch: api.fetch, lang: 'en' });
      await pick(host, 'ff-company', 'Oasis Petroleum');
      await pick(host, 'ff-terminal', 'East Gate');
      await until(() => !host.querySelector<HTMLInputElement>('#ff-dropoff')!.disabled);
      // The drop-off row keeps its distance and drops the fee.
      expect([...host.querySelectorAll('#ff-dropoff-list .cb-opt-meta')].map((m) => text(m))).toEqual(['64.5 km']);

      await pick(host, 'ff-dropoff', 'Port Tank');
      await until(() => state() === 'exact');
      const fee = card()!.querySelectorAll('.figure')[1]!;
      expect(fee.getAttribute('data-withheld')).toBe('true');
      expect(text(fee)).toBe('Fee / band—withheld');
      expect(text(fee)).not.toContain('not recorded');
    });

    it('drops the cross-check and every fee from an estimate', async () => {
      const api = fakeApi();
      mount({ fetch: api.fetch, lang: 'en' });
      await walk(host, 'ff', 'Oasis Petroleum', 'East Gate', 'Dune Camp');
      await until(() => state() === 'estimated');
      const c = card()!;
      expect(c.querySelector('.crosscheck')).toBeNull();
      expect(c.querySelector('.figure[data-withheld="true"]')).not.toBeNull();
      expect(text(c)).not.toMatch(/fee \/ band \d/);
    });

    it('withholds every fee when the host says so, even ones an answer carries', async () => {
      const api = fakeApi();
      mount({ fetch: api.fetch, lang: 'ar', feesWithheld: true });
      await pick(host, 'ff-company', 'Nile Fuels');
      await pick(host, 'ff-terminal', 'North Depot');
      await until(() => !host.querySelector<HTMLInputElement>('#ff-dropoff')!.disabled);
      expect([...host.querySelectorAll('#ff-dropoff-list .cb-opt-meta')].map((m) => text(m))).toEqual(['70.3 كم', '118.0 كم']);
      await pick(host, 'ff-dropoff', 'Station 7');
      await until(() => state() === 'exact');
      expect(text(card()!.querySelectorAll('.figure')[1])).toBe('الأجرة / الفئة—محجوبة');
      expect(text(card())).not.toMatch(/الأجرة \/ الفئة\s*\d/);
      expect(card()!.querySelectorAll('.figure .num:not(.is-empty)')).toHaveLength(1); // the distance only
    });

    it('a token user the service gives no fees (fees: false on /auth/session) sees them as withheld', async () => {
      const api = fakeApi({ sessionFees: false });
      mount({ fetch: api.fetch, lang: 'en', token: () => 'jwt' });
      await pick(host, 'ff-company', 'Nile Fuels');
      await pick(host, 'ff-terminal', 'North Depot');
      await until(() => !host.querySelector<HTMLInputElement>('#ff-dropoff')!.disabled);
      expect([...host.querySelectorAll('#ff-dropoff-list .cb-opt-meta')].map((m) => text(m))).toEqual(['70.3 km', '118.0 km']);
      await pick(host, 'ff-dropoff', 'Station 7');
      await until(() => state() === 'exact');
      expect(text(card()!.querySelectorAll('.figure')[1])).toBe('Fee / band—withheld');
      expect(api.paths().filter((p) => p === 'session')).toHaveLength(1);
    });

    it('waits for the fee answer before drawing a fee, even when it comes last', async () => {
      const hold = new Set(['auth/session']);
      const api = fakeApi({ sessionFees: false, hold });
      mount({ fetch: api.fetch, lang: 'en', token: () => 'jwt', initial: { company: 'Nile Fuels', terminal: 'North Depot', dropOff: 'Station 7' } });
      // The drop-off list (fees in each row) holds until the fee answer is in.
      await until(() => api.paths().includes('drop-offs'));
      await tick(20);
      expect(host.querySelector<HTMLInputElement>('#ff-dropoff')!.disabled).toBe(true);
      expect(api.paths()).not.toContain('quote');
      api.release();
      await until(() => state() === 'exact');
      expect(card()!.querySelector('.figure[data-withheld="true"]')).not.toBeNull();
    });

    it('still says "not recorded" for a plain missing fee', async () => {
      const api = fakeApi();
      mount({ fetch: api.fetch, lang: 'en' });
      await walk(host, 'ff', 'Nile Fuels', 'North Depot', 'Far Away');
      await until(() => state() === 'unknown');
      // (unknown cards carry no fee figure; check an exact one with fee null via a custom answer)
      const api2 = fakeApi();
      const orig = api2.fetch;
      const patched: typeof orig = async (url, init) => {
        const res = await orig(url, init);
        if (!url.includes('/quote?')) return res;
        const body = (await res.json()) as Record<string, unknown>;
        return new Response(JSON.stringify({ ...body, fee: null }), { status: 200 });
      };
      const el2 = document.createElement('div');
      document.body.append(el2);
      mount({ fetch: patched, lang: 'en', idPrefix: 'g2' }, el2);
      await walk(el2, 'g2', 'Nile Fuels', 'North Depot', 'Station 7');
      await until(() => state(el2) === 'exact');
      const fee = card(el2)!.querySelectorAll('.figure')[1]!;
      expect(fee.hasAttribute('data-withheld')).toBe(false);
      expect(text(fee)).toBe('Fee / band—not recorded');
    });
  });

  describe('transport', () => {
    it('sends the token as a Bearer header, read per request', async () => {
      const api = fakeApi({ base: 'https://fees.example.test/api/' });
      let token: string | null = 'jwt-one';
      mount({ fetch: api.fetch, apiBase: 'https://fees.example.test/api/', token: () => token });
      await until(() => api.calls.length >= 2);
      // With a token, the finder asks once whether this user may see fees.
      expect(api.calls.map((c) => c.url)).toEqual(['https://fees.example.test/api/auth/session', 'https://fees.example.test/api/companies']);
      for (const c of api.calls) {
        expect((c.init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-one');
        expect(c.init.credentials).toBe('same-origin');
      }

      token = null;
      await pick(host, 'ff-company', 'Nile Fuels');
      await until(() => api.calls.length >= 3);
      expect(api.calls[2]!.url).toBe('https://fees.example.test/api/terminals?company=Nile+Fuels');
      expect((api.calls[2]!.init.headers as Record<string, string>).Authorization).toBeUndefined();
    });

    it('uses the global fetch when no transport is given', async () => {
      const api = fakeApi();
      const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((u, init) => api.fetch(String(u), init ?? {}));
      try {
        mountFeeFinder(host, { apiBase: API_BASE, idPrefix: 'gf' });
        await until(() => spy.mock.calls.length >= 1);
        expect(String(spy.mock.calls[0]![0])).toBe(`${API_BASE}/companies`);
      } finally {
        spy.mockRestore();
      }
    });

    it('calls onUnauthorized on a 401 and shows the expired line', async () => {
      const api = fakeApi({ status: { companies: 401 } });
      const onUnauthorized = vi.fn();
      mount({ fetch: api.fetch, lang: 'en', onUnauthorized });
      await until(() => state() === 'error');
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
      expect(text(card())).toContain('Your session has expired.');
    });

    it('without onUnauthorized, a 401 reads as signed out, with no redirect promise', async () => {
      const api = fakeApi({ status: { companies: 401 } });
      mount({ fetch: api.fetch, lang: 'en' });
      await until(() => state() === 'error');
      expect(text(card())).toContain('You are not signed in, or your session has expired.');
    });

    it('turns a failed stage into a retry', async () => {
      const status: Record<string, number> = { terminals: 500 };
      const api = fakeApi({ status });
      mount({ fetch: api.fetch, lang: 'en' });
      await pick(host, 'ff-company', 'Nile Fuels');
      const hint = await until(() => host.querySelector('#ff-terminal')!.closest('.field')!.querySelector('.hint--error'));
      expect(text(hint)).toContain('The service failed (simulated failure).');
      delete status.terminals;
      hint.querySelector<HTMLButtonElement>('.retry')!.click();
      await until(() => !host.querySelector<HTMLInputElement>('#ff-terminal')!.disabled);
    });
  });

  describe('races', () => {
    it('a newer choice wins over a slower answer to an older one', async () => {
      const hold = new Set<string>();
      const api = fakeApi({ hold });
      mount({ fetch: api.fetch, lang: 'en' });
      await pick(host, 'ff-company', 'Nile Fuels');
      await pick(host, 'ff-terminal', 'North Depot');
      hold.add('quote');
      await pick(host, 'ff-dropoff', 'Station 7');
      await tick();
      // Hold the first quote, then choose another drop-off: its answer comes first.
      hold.delete('quote');
      await pick(host, 'ff-dropoff', 'Hill Stop');
      await until(() => state() === 'estimated');
      api.release(); // the stale Station 7 answer arrives late (its request was aborted)
      await tick(20);
      expect(state()).toBe('estimated');
      expect(text(card()!.querySelector('.route'))).toContain('Hill Stop');
    });
  });

  describe('lifecycle', () => {
    it('destroy() aborts, removes the map and leaves the element empty', async () => {
      const hold = new Set<string>(['companies']);
      const api = fakeApi({ hold });
      const f = mountFeeFinder(host, { apiBase: API_BASE, fetch: api.fetch });
      await until(() => api.calls.length === 1);
      expect(api.calls[0]!.init.signal?.aborted).toBe(false);
      f.destroy();
      expect(host.childNodes).toHaveLength(0);
      expect(host.innerHTML).toBe('');
      expect(api.calls[0]!.init.signal?.aborted).toBe(true);
      api.release();
      await tick(10);
      expect(host.innerHTML).toBe('');
      // Calls after destroy are no-ops.
      f.setLang('en');
      f.setTheme('dark');
      f.destroy();
      expect(host.innerHTML).toBe('');
    });

    it('destroy() after a full lookup removes everything, map included', async () => {
      const api = fakeApi();
      const f = mountFeeFinder(host, { apiBase: API_BASE, fetch: api.fetch, idPrefix: 'dz' });
      await walk(host, 'dz', 'Nile Fuels', 'North Depot', 'Station 7');
      await until(() => host.querySelector('.leaflet-container'));
      f.destroy();
      expect(host.innerHTML).toBe('');
      // A click anywhere no longer reaches a combobox listener.
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });

    it('setTheme only flips the root’s attribute', async () => {
      const api = fakeApi();
      const f = mount({ fetch: api.fetch });
      const root = host.querySelector<HTMLElement>('.apex-fee-finder')!;
      f.setTheme('dark');
      expect(root.dataset.theme).toBe('dark');
      expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
      f.setTheme('light');
      expect(root.dataset.theme).toBe('light');
    });

    it('setLang re-renders the same route in the other language without refetching', async () => {
      const api = fakeApi();
      const f = mount({ fetch: api.fetch, lang: 'ar' });
      await walk(host, 'ff', 'Nile Fuels', 'North Depot', 'Station 7');
      await until(() => state() === 'exact' && host.querySelector('section.driven[data-state="ok"]') && host.querySelector('.rv-choices'));
      host.querySelectorAll<HTMLButtonElement>('.rv-choice')[1]!.click(); // the truck route
      const before = api.calls.length;

      f.setLang('en');
      const root = host.querySelector<HTMLElement>('.apex-fee-finder')!;
      expect(root.lang).toBe('en');
      expect(root.dir).toBe('ltr');
      await until(() => state() === 'exact' && host.querySelector('section.driven[data-state="ok"]') && host.querySelector('.rv-choices'));
      expect(text(card()!.querySelector('.badge'))).toBe('Recorded mapping');
      expect(host.querySelector<HTMLInputElement>('#ff-company')!.value).toBe('Nile Fuels');
      expect(host.querySelector<HTMLInputElement>('#ff-dropoff')!.value).toBe('Station 7');
      expect(text(host.querySelector('label[for="ff-terminal"]'))).toContain('Terminal');
      // The route toggle kept its choice.
      expect([...host.querySelectorAll('.rv-choice')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
      expect(api.calls.length).toBe(before);

      // The next real choice goes to the network again.
      await pick(host, 'ff-dropoff', 'Canal Point');
      await until(() => api.calls.length > before);
    });

    it('two finders on one page do not collide', async () => {
      const a = document.createElement('div');
      const b = document.createElement('div');
      document.body.append(a, b);
      const apiA = fakeApi();
      const apiB = fakeApi();
      mounted.push(mountFeeFinder(a, { apiBase: API_BASE, fetch: apiA.fetch, lang: 'en' }));
      mounted.push(mountFeeFinder(b, { apiBase: API_BASE, fetch: apiB.fetch, lang: 'ar' }));
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
      const ia = a.querySelector<HTMLInputElement>('input[role=combobox]')!.id;
      const ib = b.querySelector<HTMLInputElement>('input[role=combobox]')!.id;
      expect(ia).not.toBe(ib);
      // Each label points at its own input.
      expect(a.querySelector(`label[for="${ia}"]`)).not.toBeNull();
      expect(b.querySelector(`label[for="${ib}"]`)).not.toBeNull();

      await walk(a, ia.replace(/-company$/, ''), 'Nile Fuels', 'North Depot', 'Station 7');
      await until(() => state(a) === 'exact');
      expect(state(b)).toBe('idle');
      expect(b.querySelector('.apex-fee-finder')!.getAttribute('lang')).toBe('ar');
    });
  });

  describe('selection in and out', () => {
    it('syncUrl restores the route from the query and mirrors changes into it', async () => {
      history.replaceState(null, '', '/page/?company=Nile+Fuels&terminal=North+Depot&drop_off=Station+7&x=1');
      const api = fakeApi();
      mount({ fetch: api.fetch, lang: 'en', syncUrl: true });
      await until(() => state() === 'exact');
      expect(host.querySelector<HTMLInputElement>('#ff-terminal')!.value).toBe('North Depot');

      await pick(host, 'ff-dropoff', 'Canal Point');
      await until(() => location.search.includes('Canal'));
      expect(new URLSearchParams(location.search).get('drop_off')).toBe('Canal Point');
      expect(new URLSearchParams(location.search).get('x')).toBe('1');
      expect(location.pathname).toBe('/page/');
    });

    it('leaves the URL alone without syncUrl', async () => {
      history.replaceState(null, '', '/app?company=Nile+Fuels');
      const api = fakeApi();
      mount({ fetch: api.fetch, lang: 'en' });
      await pick(host, 'ff-company', 'Oasis Petroleum');
      await until(() => api.calls.length >= 2);
      expect(location.search).toBe('?company=Nile+Fuels');
      expect(host.querySelector<HTMLInputElement>('#ff-company')!.value).toBe('Oasis Petroleum');
    });

    it('initial restores a route; onChange reports user changes, not the restore steps', async () => {
      const api = fakeApi();
      const onChange = vi.fn();
      mount({
        fetch: api.fetch,
        lang: 'en',
        initial: { company: 'Nile Fuels', terminal: 'North Depot', dropOff: 'Station 7' },
        onChange,
      });
      await until(() => state() === 'exact');
      await tick(10);
      expect(onChange).not.toHaveBeenCalled();
      await pick(host, 'ff-terminal', 'River Yard');
      expect(onChange).toHaveBeenLastCalledWith({ company: 'Nile Fuels', terminal: 'River Yard', dropOff: '' });
    });

    it('onChange reports where a restore settled when it could not go all the way', async () => {
      const api = fakeApi();
      const onChange = vi.fn();
      mount({ fetch: api.fetch, initial: { company: 'Nile Fuels', terminal: 'No Such Terminal' }, onChange });
      await until(() => !host.querySelector<HTMLInputElement>('#ff-terminal')!.disabled);
      await tick(10);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith({ company: 'Nile Fuels', terminal: '', dropOff: '' });
    });
  });

  describe('optional chrome', () => {
    it('is off by default: no footer, no health or session call, title untouched', async () => {
      document.title = 'Host app';
      const api = fakeApi();
      mount({ fetch: api.fetch });
      await until(() => api.calls.length >= 1);
      await tick(10);
      expect(host.querySelector('.foot')).toBeNull();
      expect(api.paths()).toEqual(['companies']);
      expect(document.title).toBe('Host app');
      expect(host.querySelector('.note')).not.toBeNull();
    });

    it('the standalone page turns on health, session and the title', async () => {
      const api = fakeApi();
      const f = mount({ fetch: api.fetch, healthCheck: true, session: true, documentTitle: true, feeNote: false, lang: 'en' });
      await until(() => host.querySelector('.health[data-state="ok"]') && !host.querySelector<HTMLElement>('.session')!.hidden);
      expect(text(host.querySelector('.health'))).toBe('Service connected · 1,234 recorded mappings');
      expect(text(host.querySelector('.session bdi'))).toBe('operator');
      expect(host.querySelector('.session form')!.getAttribute('action')).toBe(`${API_BASE}/auth/logout`);
      expect(document.title).toBe('Route fee lookup · Apex Transport');
      expect(host.querySelector('.note')).toBeNull();
      f.setLang('ar');
      expect(document.title).toBe('الاستعلام عن أجرة المسار · أبيكس للنقل');
    });

    it('string overrides replace the built-in wording', async () => {
      const api = fakeApi();
      mount({ fetch: api.fetch, lang: 'en', strings: { en: { 'note.fee.body': 'Custom note.' } } });
      expect(text(host.querySelector('.note'))).toContain('Custom note.');
    });

    it("layout 'page' marks the root for the standalone breakout", () => {
      const api = fakeApi();
      mount({ fetch: api.fetch, layout: 'page' });
      expect(host.querySelector('.apex-fee-finder')!.classList.contains('aff--page')).toBe(true);
    });
  });
});
