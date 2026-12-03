/**
 * The watchlist as one ordered list, the way TradingView keeps it: a section header owns the
 * symbols below it, up to the next header. Symbols above the first header belong to no section.
 */

export interface WatchItem {
  providerId: string;
  symbol: string;
}

export interface WatchSection {
  section: string;
  id: string;
  collapsed?: boolean;
}

export type WatchEntry = WatchItem | WatchSection;

export function isSection(e: WatchEntry): e is WatchSection {
  return typeof (e as WatchSection).section === 'string';
}

/** Keeps only well-formed entries (the list comes from storage or a backup). */
export function cleanEntries(raw: unknown): WatchEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const out: WatchEntry[] = [];
  for (const e of raw as Record<string, unknown>[]) {
    if (!e || typeof e !== 'object') continue;
    if (typeof e.section === 'string') {
      out.push({ section: e.section, id: typeof e.id === 'string' ? e.id : newSectionId(), collapsed: e.collapsed === true });
    } else if (typeof e.providerId === 'string' && typeof e.symbol === 'string') {
      out.push({ providerId: e.providerId, symbol: e.symbol });
    }
  }
  return out;
}

let idCounter = 0;
export function newSectionId(): string {
  idCounter += 1;
  return `s${Date.now().toString(36)}${idCounter}`;
}

/** Index after the last entry of the block starting at `start` (a section with its symbols, or one symbol). */
export function blockEnd(entries: readonly WatchEntry[], start: number): number {
  if (!isSection(entries[start])) return start + 1;
  let i = start + 1;
  while (i < entries.length && !isSection(entries[i])) i++;
  return i;
}

/**
 * Where a dragged section may land: only where a section starts or at the end, so it never
 * cuts another section in two. `slot` is an index in the list before the move.
 */
export function sectionSlot(entries: readonly WatchEntry[], from: number, slot: number): number {
  const end = blockEnd(entries, from);
  const at = Math.min(Math.max(0, slot), entries.length);
  // Inside its own block: stays where it is.
  if (at >= from && at <= end) return from;
  let i = at;
  if (at > end) {
    // Moving down: lands after the section the mouse is in.
    while (i < entries.length && !isSection(entries[i])) i++;
  } else {
    // Moving up: lands before the section the mouse is in; never above the first section,
    // which would take in the symbols that belong to no section.
    while (i > 0 && !isSection(entries[i])) i--;
    if (!isSection(entries[i])) i = entries.findIndex(isSection);
  }
  return i >= from && i <= end ? from : i;
}

/** Moves the block starting at `from` so it lands before what is now at `slot`. Returns a new list. */
export function moveBlock(entries: readonly WatchEntry[], from: number, slot: number): WatchEntry[] {
  const end = blockEnd(entries, from);
  if (slot >= from && slot <= end) return [...entries];
  const list = [...entries];
  const block = list.splice(from, end - from);
  const at = slot > from ? slot - block.length : slot;
  list.splice(at, 0, ...block);
  return list;
}

/** Removes a section's header; its symbols join the section above (or no section). */
export function removeSection(entries: readonly WatchEntry[], id: string): WatchEntry[] {
  return entries.filter((e) => !(isSection(e) && e.id === id));
}

/** The section a symbol is in, if any. */
export function sectionOf(entries: readonly WatchEntry[], index: number): WatchSection | null {
  for (let i = index; i >= 0; i--) {
    const e = entries[i];
    if (isSection(e)) return e;
  }
  return null;
}

/** Adds a symbol at the end of a section, or of the symbols in no section ("Default") when `sectionId` is null. */
export function addTo(entries: readonly WatchEntry[], item: WatchItem, sectionId: string | null): WatchEntry[] {
  const list = [...entries];
  const first = list.findIndex(isSection);
  if (sectionId === null) {
    list.splice(first === -1 ? list.length : first, 0, item);
    return list;
  }
  const at = list.findIndex((e) => isSection(e) && e.id === sectionId);
  list.splice(at === -1 ? list.length : blockEnd(list, at), 0, item);
  return list;
}

export function itemsOf(entries: readonly WatchEntry[]): WatchItem[] {
  return entries.filter((e): e is WatchItem => !isSection(e));
}
