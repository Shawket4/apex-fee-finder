/** Small helpers for driving a mounted finder in jsdom. */

export const tick = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));

/** Wait until `fn` returns something truthy (polls every 5 ms, up to `timeout`). */
export async function until<T>(fn: () => T | null | undefined | false, timeout = 2000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() - start > timeout) throw new Error('until: timed out');
    await tick(5);
  }
}

/** Open a combobox (by its input id) and click the option with this exact label. */
export async function pick(root: ParentNode, inputId: string, label: string): Promise<void> {
  const input = await until(() => {
    const el = root.querySelector<HTMLInputElement>(`#${inputId}`);
    return el && !el.disabled ? el : null;
  });
  input.click();
  const list = root.querySelector(`#${inputId}-list`)!;
  const opt = [...list.querySelectorAll<HTMLElement>('.cb-opt')].find((o) => o.querySelector('.cb-opt-label')?.textContent === label);
  if (!opt) throw new Error(`pick: no option "${label}" in ${inputId}`);
  opt.click();
}

export const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
