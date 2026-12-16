/*
 * The app's words in more than one language. `t('area.key', { name })` gives a text in the
 * chosen language; English (src/i18n/en/) is the source, every other language is typed
 * against it (src/i18n/tr/…), so a missing or extra key fails the type check.
 *
 * The language is read once at start: the UI is built once, so a change applies after a
 * reload. Unit tests always run in English.
 */

import { en } from './en';
import { tr } from './tr';

export type Language = 'en' | 'tr';

/** Languages in the Settings list, each named in its own language. */
export const LANGUAGES: readonly { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'tr', name: 'Türkçe' },
];

const DICTIONARIES: Record<Language, typeof en> = { en, tr };
/** Numbers and dates in each language. */
const LOCALES: Record<Language, string> = { en: 'en-US', tr: 'tr-TR' };

export const LANGUAGE_KEY = 'chartdesk:language';

type En = typeof en;
type Area = keyof En;
export type Key = { [A in Area]: `${A}.${keyof En[A] & string}` }[Area];
export type Params = Record<string, string | number>;

function isLanguage(v: unknown): v is Language {
  return typeof v === 'string' && v in DICTIONARIES;
}

/**
 * The language to start in: the saved choice, else the first of the system's languages that
 * the app has (by its first part: "tr-TR" → tr), else English.
 */
export function pickLanguage(saved: string | null, system: readonly string[]): Language {
  if (isLanguage(saved)) return saved;
  for (const tag of system) {
    const code = tag.toLowerCase().split('-')[0];
    if (isLanguage(code)) return code;
  }
  return 'en';
}

function startLanguage(): Language {
  if (import.meta.env?.MODE === 'test') return 'en';
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(LANGUAGE_KEY);
  } catch {
    /* no storage */
  }
  const system = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  return pickLanguage(saved, system);
}

let current: Language = startLanguage();
let dict: En = DICTIONARIES[current];

/** The language the UI is shown in (fixed until a reload). */
export function language(): Language {
  return current;
}

/** "en-US", "tr-TR": for toLocaleString and Intl. */
export function locale(): string {
  return LOCALES[current];
}

/**
 * Text folded for searching: lowercased in the UI's language, then with the dotted and dotless
 * i made one letter. In Turkish "RSI" lowercases to "rsı", which "rsi" typed on any keyboard
 * would never find; and "İ" lowercased elsewhere leaves a combining dot behind.
 */
export function searchFold(text: string, loc: string = locale()): string {
  return text.toLocaleLowerCase(loc).replace(/ı/g, 'i').replace(/\u0307/g, '');
}

/** Saves the choice; it applies after a reload. */
export function saveLanguage(code: Language): void {
  try {
    localStorage.setItem(LANGUAGE_KEY, code);
  } catch {
    /* ignore */
  }
}

/** For tests: show the UI in another language without a reload. */
export function useLanguage(code: Language): void {
  current = code;
  dict = DICTIONARIES[code];
}

/** Puts `{name}` placeholders in. */
export function fill(text: string, params?: Params): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

/** A text in the UI's language, e.g. t('alerts.deleted', { name: 'BTCUSDT' }). */
export function t(key: Key, params?: Params): string {
  const dot = key.indexOf('.');
  const area = dict[key.slice(0, dot) as Area] as Record<string, string>;
  const text = area?.[key.slice(dot + 1)] ?? (en[key.slice(0, dot) as Area] as Record<string, string>)[key.slice(dot + 1)] ?? key;
  return fill(text, params);
}

/** English "1 drawing" / "3 drawings": `one` for 1, else `other` (Turkish says both the same). */
export function plural(n: number, one: Key, other: Key, params?: Params): string {
  return t(n === 1 ? one : other, { n, ...params });
}

/**
 * Fills index.html's texts: `data-i18n` sets the text (child elements with `data-slot` go
 * where the text says `{slot}`, so links keep their place), `data-i18n-title`,
 * `data-i18n-placeholder` and `data-i18n-label` (aria-label) set those attributes.
 */
export function translatePage(root: ParentNode = document): void {
  if (root === document) document.documentElement.lang = current;
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const slots = new Map<string, Element>();
    for (const child of el.querySelectorAll<HTMLElement>(':scope > [data-slot]')) slots.set(child.dataset.slot!, child);
    const keep = [...el.children].filter((c) => (c as HTMLElement).dataset.keep !== undefined);
    const text = t(el.dataset.i18n as Key);
    const parts = text.split(/\{(\w+)\}/);
    const nodes: Node[] = parts.map((part, i) => (i % 2 === 1 && slots.has(part) ? slots.get(part)! : document.createTextNode(part)));
    el.replaceChildren(...nodes, ...keep);
  }
  for (const [attr, target] of [
    ['i18nTitle', 'title'],
    ['i18nPlaceholder', 'placeholder'],
    ['i18nLabel', 'aria-label'],
  ] as const) {
    const sel = `[data-${attr.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}]`;
    for (const el of root.querySelectorAll<HTMLElement>(sel)) el.setAttribute(target, t(el.dataset[attr] as Key));
  }
}
