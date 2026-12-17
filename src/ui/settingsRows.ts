/**
 * The building blocks of Settings (and the screens that look like it), as HTML strings:
 * - group(): a titled card of rows, with an optional note under it;
 * - row(): a label on the left (with an optional hint under it), its control on the right;
 * - toggle(): an on/off switch (a check box drawn as a switch, so .checked and change work as before).
 * A row holding only a switch is a <label>, so a click anywhere on it flips the switch.
 */

/** A titled card of rows; `note` goes under the card, for what the whole group means. */
export function group(title: string, rows: string, note = ''): string {
  return `<h3>${title}</h3><div class="settings-group">${rows}</div>${note ? `<p class="hint">${note}</p>` : ''}`;
}

export interface RowOptions {
  hint?: string;
  /** The row is a <label>: give it only when the control is a single switch or input. */
  label?: boolean;
  /** More classes for the row. */
  cls?: string;
}

/** A label (and hint) on the left, the control on the right. */
export function row(label: string, control: string, o: RowOptions = {}): string {
  const tag = o.label ? 'label' : 'div';
  const hint = o.hint ? `<span class="setting-hint">${o.hint}</span>` : '';
  return `<${tag} class="setting${o.cls ? ` ${o.cls}` : ''}"><span class="setting-text"><span class="setting-label">${label}</span>${hint}</span><span class="setting-control">${control}</span></${tag}>`;
}

/** A row whose text runs the whole width, with buttons or fields under it. */
export function stackRow(content: string): string {
  return `<div class="setting stack">${content}</div>`;
}

/** An on/off switch; `attrs` adds attributes (data-field, aria-label), `cls` more classes. */
export function toggle(attrs: string, cls = ''): string {
  return `<input type="checkbox" role="switch" class="switch${cls ? ` ${cls}` : ''}" ${attrs} />`;
}
