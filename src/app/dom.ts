/** An element of index.html by its id. */
export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Whether a key press goes to a text box (then the app's shortcuts stay out of the way). */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}
