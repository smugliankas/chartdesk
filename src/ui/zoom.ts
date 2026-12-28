/**
 * The CSS zoom an element is drawn at: on touch screens the app's own UI is drawn a little larger
 * by size class (`--ui-s`, style.css and mobile.css), by `zoom` on its menus, sheets and bars. Inside
 * such an element every length is in its own pixels: one of them is `zoomOf(el)` page pixels. So a
 * place measured on the page (getBoundingClientRect, a pointer's clientX) is divided by it before
 * it goes into the element's left, top or transform. Only the element's own zoom counts: call it
 * on the zoomed element itself. 1 with a mouse and on phones.
 */
export function zoomOf(el: Element): number {
  const z = parseFloat(getComputedStyle(el).zoom);
  return Number.isFinite(z) && z > 0 ? z : 1;
}
