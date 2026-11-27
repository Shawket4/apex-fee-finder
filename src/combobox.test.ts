import { afterEach, describe, expect, it, vi } from 'vitest';
import { Combobox } from './combobox.js';

function setup() {
  const label = document.createElement('label');
  label.id = 'x-label';
  label.htmlFor = 'x';
  const host = document.createElement('div');
  document.body.append(label, host);
  const onChange = vi.fn();
  const cb = new Combobox(host, { id: 'x', labelId: 'x-label', onChange, openLabel: 'Open list', noMatchesText: () => 'Nothing matches' });
  cb.setOptions([
    { label: 'Recorded', items: [{ value: 'a', label: '١٥ مايو', meta: '42.5 km · fee / band 0' }, { value: 'b', label: 'الإسكندرية', meta: '118.0 km' }] },
    { label: 'Estimate only', items: [{ value: 'c', label: 'North Depot', tag: 'estimate only' }] },
  ]);
  cb.setPlaceholder('Choose');
  cb.setDisabled(false);
  return { cb, host, input: cb.input, onChange };
}

const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const visible = (host: Element) => [...host.querySelectorAll<HTMLElement>('.cb-opt')].filter((o) => !o.hidden).map((o) => o.dataset.value);
const typeIn = (input: HTMLInputElement, v: string) => {
  input.value = v;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

afterEach(() => document.body.replaceChildren());

describe('Combobox', () => {
  it('wires the ARIA combobox pattern to its own ids', () => {
    const { host, input } = setup();
    expect(input.id).toBe('x');
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-controls')).toBe('x-list');
    expect(host.querySelector('#x-list')!.getAttribute('aria-labelledby')).toBe('x-label');
    expect(host.querySelector('.cb-toggle')!.getAttribute('aria-label')).toBe('Open list');
    expect(host.querySelectorAll('[role=group]')).toHaveLength(2);
  });

  it('keyboard: Down opens, Down/End move, Enter selects, Escape restores', () => {
    const { input, onChange, host } = setup();
    key(input, 'ArrowDown');
    expect(input.getAttribute('aria-expanded')).toBe('true');
    key(input, 'ArrowDown');
    expect(input.getAttribute('aria-activedescendant')).toBe('x-opt-1');
    key(input, 'End');
    expect(input.getAttribute('aria-activedescendant')).toBe('x-opt-2');
    key(input, 'Enter');
    expect(onChange).toHaveBeenCalledWith('c');
    expect(input.value).toBe('North Depot');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('#x-opt-2')!.getAttribute('aria-selected')).toBe('true');

    typeIn(input, 'zzz');
    key(input, 'Escape');
    expect(input.value).toBe('North Depot');
  });

  it('filters through the Arabic-aware normaliser, with an empty state', () => {
    const { input, host } = setup();
    input.click();
    typeIn(input, 'مايو');
    expect(visible(host)).toEqual(['a']);
    typeIn(input, 'الاسكندريه');
    expect(visible(host)).toEqual(['b']);
    // The estimate-only group hides when nothing in it matches.
    expect(host.querySelectorAll<HTMLElement>('.cb-group')[1]!.hidden).toBe(true);
    typeIn(input, 'qqq');
    expect(visible(host)).toEqual([]);
    expect(host.querySelector<HTMLElement>('.cb-empty')!.hidden).toBe(false);
    expect(host.querySelector('.cb-empty')!.textContent).toBe('Nothing matches');
  });

  it('searches the figures only for a query with a digit', () => {
    const { input, host } = setup();
    input.click();
    typeIn(input, 'km');
    expect(visible(host)).toEqual([]);
    typeIn(input, '118');
    expect(visible(host)).toEqual(['b']);
  });

  it('a click outside closes and restores; setValue does not fire onChange', () => {
    const { cb, input, onChange } = setup();
    cb.setValue('b');
    expect(input.value).toBe('الإسكندرية');
    expect(onChange).not.toHaveBeenCalled();
    input.click();
    typeIn(input, 'nor');
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.value).toBe('الإسكندرية');
  });

  it('disabled does not open; destroy removes its document listener', () => {
    const { cb, input, host } = setup();
    cb.setDisabled(true);
    input.click();
    expect(input.getAttribute('aria-expanded')).toBe('false');
    const remove = vi.spyOn(document, 'removeEventListener');
    cb.destroy();
    expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    expect(host.childNodes).toHaveLength(0);
    remove.mockRestore();
  });
});
