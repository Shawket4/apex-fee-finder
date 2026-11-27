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
export interface CbItem {
    value: string;
    label: string;
    /** Secondary line: figures, counts. Plain text. */
    meta?: string;
    /** Short tag rendered after the label (e.g. "estimate only"). */
    tag?: string;
}
export interface CbGroup {
    label?: string;
    items: CbItem[];
}
export interface ComboboxOptions {
    /** id for the input; a <label for=id> should exist. Unique per page. */
    id: string;
    /** id of that label, for the listbox's aria-labelledby. */
    labelId?: string;
    /** Called after the user picks a value (not on programmatic setValue). */
    onChange: (value: string) => void;
    /** The toggle button's accessible name ("Open list"). */
    openLabel: string;
    noMatchesText: () => string;
}
export declare class Combobox {
    readonly host: HTMLElement;
    readonly input: HTMLInputElement;
    private readonly toggle;
    private readonly pop;
    private readonly list;
    private readonly empty;
    private readonly opts;
    private groups;
    private rows;
    private groupEls;
    private visible;
    private active;
    private value;
    private isOpen;
    private readonly doc;
    private readonly onDocPointerDown;
    private blurTimer;
    constructor(host: HTMLElement, opts: ComboboxOptions);
    /** Remove the document listener and empty the host. */
    destroy(): void;
    setPlaceholder(text: string): void;
    setDisabled(disabled: boolean): void;
    setBusy(busy: boolean): void;
    /** Replace the option set. Clears the selection and closes. */
    setOptions(groups: CbGroup[]): void;
    getValue(): string;
    /** Programmatic selection; does not fire onChange. */
    setValue(value: string): void;
    private selectedLabel;
    private filter;
    private setActive;
    private open;
    private close;
    private commit;
    private bind;
}
