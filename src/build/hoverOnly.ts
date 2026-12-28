/**
 * Hover looks only for a pointer that hovers (maintainer, 2026-12-28: after a tap that closed
 * something, the button kept its hover look, as if a mouse rested on it).
 *
 * iOS and Android keep `:hover` on the last element a finger tapped until another is tapped, so
 * every `:hover` rule would leave a tapped button lit. This PostCSS step (vite.config.ts, for
 * every stylesheet the app imports) puts each rule with a `:hover` in its selector inside
 * `@media (any-hover: hover)`: a mouse or trackpad keeps the look it had, a finger alone never
 * gets it. A device with both (an iPad with a trackpad or Magic Keyboard, which reports hover; the
 * iOS Simulator too) would still light what a finger tapped: so each `:hover` also asks that the
 * last press was not a finger's (`html.by-finger`, ui/byFinger.ts), in a `:where()` that adds
 * nothing to the selector's weight. A selector list is split: only the selectors that hover go
 * into the media rule, the others (`:focus-visible`, a plain class) stay where they were. A
 * `:hover` inside `:not(…)` ("while not hovered") is left alone: with no hover it is simply true.
 *
 * Written as a build step so a new rule cannot forget it (tests/hoverOnly.test.ts).
 */

/** The media query hover looks are kept for. */
export const HOVER_MEDIA = '(any-hover: hover)';

/** The class on <html> while the last press was a finger's (ui/byFinger.ts). */
export const BY_FINGER = 'by-finger';

/** What each `:hover` becomes: hovered, and not by a finger's leftover hover. */
export const MOUSE_HOVER = `:hover:where(:not(html.${BY_FINGER} *))`;

/** Splits a selector list at its top-level commas (not inside `:is(a, b)`). */
export function splitSelectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) {
      out.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(list.slice(start).trim());
  return out.filter(Boolean);
}

/** Whether a selector needs the hover (a `:hover` that is not inside `:not(…)`). */
export function hovers(selector: string): boolean {
  let s = selector;
  // Drop every :not(…) with its contents (they may nest).
  for (let i = s.indexOf(':not('); i >= 0; i = s.indexOf(':not(')) {
    let depth = 0;
    let j = i + 4;
    for (; j < s.length; j++) {
      if (s[j] === '(') depth++;
      else if (s[j] === ')' && --depth === 0) break;
    }
    s = s.slice(0, i) + s.slice(j + 1);
  }
  return /:hover\b/.test(s);
}

/** A selector with each `:hover` outside `:not(…)` made a mouse's ({@link MOUSE_HOVER}). */
export function mouseHover(selector: string): string {
  let out = '';
  const nots: number[] = []; // the depth each open :not( started at
  let depth = 0;
  for (let i = 0; i < selector.length; i++) {
    if (selector.startsWith(':not(', i)) {
      nots.push(depth);
      depth++;
      out += ':not(';
      i += 4;
    } else if (selector[i] === '(') {
      depth++;
      out += '(';
    } else if (selector[i] === ')') {
      depth--;
      if (nots.length && nots[nots.length - 1] === depth) nots.pop();
      out += ')';
    } else if (!nots.length && /^:hover(?![\w-])/.test(selector.slice(i))) {
      out += MOUSE_HOVER;
      i += 5;
    } else out += selector[i];
  }
  return out;
}

/** The parts of PostCSS's nodes used here (PostCSS is Vite's own; no types imported). */
interface CssNode {
  type: string;
  parent?: CssNode;
  name?: string;
  params?: string;
  selector?: string;
  nodes?: CssNode[];
  clone(overrides?: Record<string, unknown>): CssNode;
  before(node: CssNode): void;
  remove(): void;
  append(node: CssNode): void;
}

interface CssHelpers {
  AtRule: new (props: { name: string; params: string }) => CssNode;
}

/** Whether the rule already sits in a media rule asking for hover. */
function insideHoverMedia(node: CssNode): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === 'atrule' && p.name === 'media' && /hover\s*:\s*hover/.test(p.params ?? '')) return true;
  }
  return false;
}

/** The PostCSS plugin (Vite's `css.postcss.plugins`). */
export function hoverOnly() {
  return {
    postcssPlugin: 'chartdesk-hover-only',
    Once(root: { walkRules(fn: (rule: CssNode) => void): void }, helpers: CssHelpers) {
      const rules: CssNode[] = [];
      root.walkRules((rule) => {
        // Keyframe steps are rules too; they have no :hover.
        if (rule.selector && hovers(rule.selector) && !insideHoverMedia(rule)) rules.push(rule);
      });
      for (const rule of rules) {
        const all = splitSelectors(rule.selector ?? '');
        const hovering = all.filter(hovers).map(mouseHover);
        const rest = all.filter((s) => !hovers(s));
        const media = new helpers.AtRule({ name: 'media', params: HOVER_MEDIA });
        media.append(rule.clone({ selector: hovering.join(',\n') }));
        rule.before(media);
        if (rest.length) rule.selector = rest.join(',\n');
        else rule.remove();
      }
      // Rules written inside a hover media rule already: only the finger's leftover hover.
      root.walkRules((rule) => {
        if (rule.selector && hovers(rule.selector) && insideHoverMedia(rule) && !rule.selector.includes(BY_FINGER)) {
          rule.selector = splitSelectors(rule.selector)
            .map((sel) => (hovers(sel) ? mouseHover(sel) : sel))
            .join(',\n');
        }
      });
    },
  };
}
hoverOnly.postcss = true;
