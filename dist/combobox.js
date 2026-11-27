/**
 * Searchable combobox (vanilla, no dependencies).
 *
 * Pattern follows apex-react's drop-off picker: type-to-filter through the
 * shared Arabic-aware `matches()` normaliser, each row carrying its figures
 * inline, grouped options with labelled groups, and an explicit empty state.
 *
 * ARIA: input[role=combobox] + aria-expanded/-controls/-activedescendant,
 * popup div[role=listbox] containing div[role=group] > div[role=option].
 * Keyboard: Up/Down, Home/End, Enter, Escape, Tab, printable characters.
 * Click outside / Escape close; on close the input returns to the selected
 * label. The <label for> of the host still binds to the input (same id).
 *
 * Everything is scoped to the host element: the label is passed in, ids are
 * the caller's (prefixed per finder), and the one document listener is
 * removed by destroy().
 */
import { matches } from './normalize.js';
function chevron(doc) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = doc.createElementNS(ns, 'path');
    path.setAttribute('d', 'M5 7.5l5 5 5-5');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    return svg;
}
export class Combobox {
    host;
    input;
    toggle;
    pop;
    list;
    empty;
    opts;
    groups = [];
    rows = [];
    groupEls = [];
    visible = [];
    active = -1;
    value = '';
    isOpen = false;
    doc;
    onDocPointerDown = (e) => {
        if (this.isOpen && !this.host.contains(e.target))
            this.close(true);
    };
    blurTimer = null;
    constructor(host, opts) {
        this.host = host;
        this.opts = opts;
        this.doc = host.ownerDocument;
        const document = this.doc;
        host.classList.add('cb');
        this.input = document.createElement('input');
        this.input.className = 'cb-input';
        this.input.id = opts.id;
        this.input.type = 'text';
        this.input.setAttribute('role', 'combobox');
        this.input.setAttribute('aria-autocomplete', 'list');
        this.input.setAttribute('aria-expanded', 'false');
        this.input.setAttribute('aria-haspopup', 'listbox');
        this.input.setAttribute('aria-controls', `${opts.id}-list`);
        this.input.autocomplete = 'off';
        this.input.spellcheck = false;
        this.input.setAttribute('autocapitalize', 'none');
        this.input.setAttribute('autocorrect', 'off');
        // No `dir="auto"` here. It resolves direction from the first strong
        // character of the *value*, so a Latin company name flipped the whole control to LTR
        // — left-aligned text, placeholder and caret — while "١٥ مايو" left it
        // RTL. Two fields in one row disagreed about which way they faced. The
        // control follows the page direction; the value's own runs are still
        // ordered correctly by the bidi algorithm.
        this.toggle = document.createElement('button');
        this.toggle.type = 'button';
        this.toggle.className = 'cb-toggle';
        this.toggle.tabIndex = -1;
        this.toggle.setAttribute('aria-label', opts.openLabel);
        this.toggle.append(chevron(document));
        this.pop = document.createElement('div');
        this.pop.className = 'cb-pop';
        this.pop.hidden = true;
        this.list = document.createElement('div');
        this.list.className = 'cb-list';
        this.list.id = `${opts.id}-list`;
        this.list.setAttribute('role', 'listbox');
        if (opts.labelId)
            this.list.setAttribute('aria-labelledby', opts.labelId);
        this.empty = document.createElement('div');
        this.empty.className = 'cb-empty';
        this.empty.setAttribute('role', 'presentation');
        this.empty.hidden = true;
        this.pop.append(this.list, this.empty);
        host.replaceChildren(this.input, this.toggle, this.pop);
        this.bind();
    }
    /* ---------------- public API ---------------- */
    /** Remove the document listener and empty the host. */
    destroy() {
        this.doc.removeEventListener('pointerdown', this.onDocPointerDown);
        if (this.blurTimer !== null)
            clearTimeout(this.blurTimer);
        this.isOpen = false;
        this.host.replaceChildren();
    }
    setPlaceholder(text) {
        this.input.placeholder = text;
    }
    setDisabled(disabled) {
        this.input.disabled = disabled;
        this.toggle.disabled = disabled;
        this.host.classList.toggle('is-disabled', disabled);
        if (disabled)
            this.close(false);
    }
    setBusy(busy) {
        if (busy)
            this.input.setAttribute('aria-busy', 'true');
        else
            this.input.removeAttribute('aria-busy');
        this.host.classList.toggle('is-busy', busy);
    }
    /** Replace the option set. Clears the selection and closes. */
    setOptions(groups) {
        this.groups = groups;
        this.value = '';
        this.rows = [];
        this.groupEls = [];
        this.list.replaceChildren();
        groups.forEach((g, gi) => {
            let container = this.list;
            if (g.label) {
                const wrap = this.doc.createElement('div');
                wrap.className = 'cb-group';
                wrap.setAttribute('role', 'group');
                const gl = this.doc.createElement('div');
                gl.className = 'cb-group-label';
                gl.id = `${this.opts.id}-g${gi}`;
                gl.textContent = g.label;
                gl.setAttribute('role', 'presentation');
                wrap.setAttribute('aria-labelledby', gl.id);
                wrap.append(gl);
                this.list.append(wrap);
                this.groupEls.push(wrap);
                container = wrap;
            }
            for (const item of g.items) {
                const el = this.doc.createElement('div');
                el.className = 'cb-opt';
                el.setAttribute('role', 'option');
                el.setAttribute('aria-selected', 'false');
                el.id = `${this.opts.id}-opt-${this.rows.length}`;
                el.dataset.value = item.value;
                const main = this.doc.createElement('span');
                main.className = 'cb-opt-main';
                // <bdi>, not dir="auto": the name is isolated so a Latin- or
                // digit-leading one ("North Depot", "15 مايو", "محطة الشرق2")
                // cannot reorder the row around it, while the row itself stays in the
                // page's direction.
                const label = this.doc.createElement('bdi');
                label.className = 'cb-opt-label';
                label.textContent = item.label;
                main.append(label);
                if (item.tag) {
                    const tag = this.doc.createElement('span');
                    tag.className = 'cb-opt-tag';
                    tag.textContent = item.tag;
                    main.append(tag);
                }
                el.append(main);
                if (item.meta) {
                    const meta = this.doc.createElement('span');
                    meta.className = 'cb-opt-meta';
                    meta.textContent = item.meta;
                    el.append(meta);
                }
                container.append(el);
                this.rows.push({ item, group: gi, el });
            }
        });
        this.close(false);
        this.input.value = '';
        this.filter('');
    }
    getValue() {
        return this.value;
    }
    /** Programmatic selection; does not fire onChange. */
    setValue(value) {
        const row = this.rows.find((r) => r.item.value === value);
        this.value = row ? value : '';
        this.input.value = row ? row.item.label : '';
        this.rows.forEach((r) => r.el.setAttribute('aria-selected', String(r === row)));
    }
    /* ---------------- internals ---------------- */
    selectedLabel() {
        return this.rows.find((r) => r.item.value === this.value)?.item.label ?? '';
    }
    filter(query) {
        const q = query.trim();
        this.visible = [];
        const groupHasVisible = this.groups.map(() => false);
        // The meta line is only searched for queries containing a digit.
        //
        // It is UI chrome, not data — "42.5 كم · الأجرة / الفئة 0" — and the same
        // translated words appear on every row. "الأجرة" normalises to "الاجره",
        // which contains "ا", so matching meta meant that typing alef, the most
        // common letter in Arabic, matched every single option. Searching by
        // distance ("118") is still worth keeping, and a digit cannot collide
        // with the Arabic labels the same way.
        const numeric = /[0-9]/.test(q);
        for (const r of this.rows) {
            const show = matches(r.item.label, q) || (numeric && r.item.meta ? matches(r.item.meta, q) : false);
            r.el.hidden = !show;
            if (show) {
                this.visible.push(r);
                groupHasVisible[r.group] = true;
            }
        }
        // Hide group wrappers with nothing visible.
        let gi = 0;
        this.groups.forEach((g, i) => {
            if (!g.label)
                return;
            const wrap = this.groupEls[gi++];
            if (wrap)
                wrap.hidden = !groupHasVisible[i];
        });
        this.empty.hidden = this.visible.length > 0 || this.rows.length === 0;
        this.empty.textContent = this.opts.noMatchesText();
        // Keep the active row pointing at something visible: the selected one when
        // unfiltered, otherwise the first match.
        const selIdx = q ? -1 : this.visible.findIndex((r) => r.item.value === this.value);
        this.setActive(selIdx >= 0 ? selIdx : this.visible.length ? 0 : -1, false);
    }
    setActive(idx, scroll) {
        if (this.active >= 0)
            this.visible[this.active]?.el.classList.remove('is-active');
        this.active = idx;
        const row = idx >= 0 ? this.visible[idx] : undefined;
        if (row) {
            row.el.classList.add('is-active');
            this.input.setAttribute('aria-activedescendant', row.el.id);
            if (scroll)
                row.el.scrollIntoView?.({ block: 'nearest' });
        }
        else {
            this.input.removeAttribute('aria-activedescendant');
        }
    }
    open() {
        if (this.isOpen || this.input.disabled)
            return;
        this.isOpen = true;
        this.pop.hidden = false;
        this.host.classList.add('is-open');
        this.input.setAttribute('aria-expanded', 'true');
        // Show everything; filter only once the user types.
        this.filter('');
        if (this.active >= 0)
            requestAnimationFrame(() => this.visible[this.active]?.el.scrollIntoView?.({ block: 'nearest' }));
    }
    close(restore) {
        if (restore)
            this.input.value = this.selectedLabel();
        if (!this.isOpen)
            return;
        this.isOpen = false;
        this.pop.hidden = true;
        this.host.classList.remove('is-open');
        this.input.setAttribute('aria-expanded', 'false');
        this.input.removeAttribute('aria-activedescendant');
    }
    commit(row) {
        const changed = row.item.value !== this.value;
        this.setValue(row.item.value);
        this.close(true);
        if (changed)
            this.opts.onChange(row.item.value);
    }
    bind() {
        const input = this.input;
        input.addEventListener('focus', () => {
            // Typing should replace the current label, not append to it.
            if (input.value)
                input.select();
        });
        input.addEventListener('click', () => {
            if (!this.isOpen)
                this.open();
        });
        this.toggle.addEventListener('mousedown', (e) => e.preventDefault());
        this.toggle.addEventListener('click', () => {
            if (this.isOpen)
                this.close(true);
            else {
                input.focus();
                this.open();
            }
        });
        input.addEventListener('input', () => {
            if (!this.isOpen) {
                this.open();
            }
            this.filter(input.value);
        });
        input.addEventListener('keydown', (e) => {
            switch (e.key) {
                case 'ArrowDown':
                    e.preventDefault();
                    if (!this.isOpen)
                        this.open();
                    else if (this.visible.length)
                        this.setActive(Math.min(this.active + 1, this.visible.length - 1), true);
                    break;
                case 'ArrowUp':
                    e.preventDefault();
                    if (!this.isOpen)
                        this.open();
                    else if (this.visible.length)
                        this.setActive(Math.max(this.active - 1, 0), true);
                    break;
                case 'Home':
                    if (this.isOpen && this.visible.length) {
                        e.preventDefault();
                        this.setActive(0, true);
                    }
                    break;
                case 'End':
                    if (this.isOpen && this.visible.length) {
                        e.preventDefault();
                        this.setActive(this.visible.length - 1, true);
                    }
                    break;
                case 'Enter': {
                    if (!this.isOpen) {
                        e.preventDefault();
                        this.open();
                        break;
                    }
                    const row = this.active >= 0 ? this.visible[this.active] : undefined;
                    if (row) {
                        e.preventDefault();
                        this.commit(row);
                    }
                    break;
                }
                case 'Escape':
                    if (this.isOpen) {
                        e.preventDefault();
                        this.close(true);
                    }
                    else if (input.value !== this.selectedLabel()) {
                        input.value = this.selectedLabel();
                    }
                    break;
                case 'Tab':
                    this.close(true);
                    break;
                default:
                    break;
            }
        });
        // Option activation. mousedown is prevented so the input keeps focus.
        this.list.addEventListener('mousedown', (e) => e.preventDefault());
        this.list.addEventListener('click', (e) => {
            const el = e.target.closest('.cb-opt');
            if (!el)
                return;
            const row = this.rows.find((r) => r.el === el);
            if (row)
                this.commit(row);
        });
        this.list.addEventListener('mousemove', (e) => {
            const el = e.target.closest('.cb-opt');
            if (!el)
                return;
            const idx = this.visible.findIndex((r) => r.el === el);
            if (idx >= 0 && idx !== this.active)
                this.setActive(idx, false);
        });
        this.doc.addEventListener('pointerdown', this.onDocPointerDown);
        input.addEventListener('blur', () => {
            // Deferred: a click on an option moves focus briefly in some browsers.
            this.blurTimer = setTimeout(() => {
                this.blurTimer = null;
                if (this.isOpen && !this.host.contains(this.doc.activeElement))
                    this.close(true);
            }, 0);
        });
    }
}
