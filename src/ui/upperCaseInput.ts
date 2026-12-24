/**
 * Symbol text in capitals: "xauusd" → "XAUUSD". Locale-free on purpose: in Turkish
 * toLocaleUpperCase would turn "i" into "İ" and no symbol would match, so a dotted capital
 * İ (a Turkish keyboard's i with Caps Lock) becomes a plain I too. "ı" already becomes "I".
 */
export function symbolCase(text: string): string {
  return text.toUpperCase().replace(/İ/g, 'I');
}

/**
 * Makes a symbol box show and hand on what is typed in capitals, whatever Caps Lock or Shift
 * is doing (every market's name is written in capitals). The caret stays where it was; the
 * placeholder is left as written. Typing in an input method (composition) is changed once it
 * is done.
 */
export function upperCaseTyping(input: HTMLInputElement): void {
  const apply = () => {
    const { value, selectionStart, selectionEnd } = input;
    const upper = symbolCase(value);
    if (upper === value) return;
    // A letter can grow ("ß" → "SS"): the caret goes by the capitals of the text before it.
    const at = (i: number | null) => (i === null ? upper.length : symbolCase(value.slice(0, i)).length);
    input.value = upper;
    if (document.activeElement === input) input.setSelectionRange(at(selectionStart), at(selectionEnd));
  };
  // Registered first, so the box's own input listeners already read the capitals.
  input.addEventListener('input', (e) => {
    if (!(e as InputEvent).isComposing) apply();
  });
  input.addEventListener('compositionend', () => {
    apply();
    input.dispatchEvent(new Event('input'));
  });
}
