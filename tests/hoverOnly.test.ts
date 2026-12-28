import { describe, expect, it } from 'vitest';
// @ts-expect-error: Node's own module; the app's type check leaves out Node's types
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { MOUSE_HOVER, hoverOnly, hovers, mouseHover, splitSelectors } from '../src/build/hoverOnly';

const run = (css: string): string => postcss([hoverOnly() as postcss.AcceptedPlugin]).process(css, { from: undefined }).css;

/** The selectors a finger's tap could light: outside a hover media rule, or not asking for a mouse. */
function unguardedHovers(css: string): string[] {
  const out: string[] = [];
  postcss.parse(css).walkRules((rule) => {
    const hovering = splitSelectors(rule.selector).filter(hovers);
    let guarded = false;
    for (let p: postcss.Node | undefined = rule.parent; p; p = p.parent) if (p.type === 'atrule' && /any-hover: hover/.test((p as postcss.AtRule).params)) guarded = true;
    out.push(...(guarded ? hovering.filter((sel) => !sel.includes(MOUSE_HOVER)) : hovering));
  });
  return out;
}

describe('hover looks only for a hovering pointer', () => {
  it('moves a hover rule into (any-hover: hover)', () => {
    const out = run('button:hover { background: red; }');
    expect(out).toContain('@media (any-hover: hover)');
    expect(unguardedHovers(out)).toEqual([]);
  });

  it('splits a selector list, leaving the others where they were', () => {
    const out = run('.a:hover, .a:focus-visible, .b:is(.c, .d) { color: red; }');
    const root = postcss.parse(out);
    const media = root.nodes[0] as postcss.AtRule;
    expect(media.params).toBe('(any-hover: hover)');
    expect((media.nodes![0] as postcss.Rule).selector).toBe('.a' + MOUSE_HOVER);
    expect((root.nodes[1] as postcss.Rule).selector).toBe('.a:focus-visible,\n.b:is(.c, .d)');
  });

  it('leaves "while not hovered" alone', () => {
    expect(hovers('.tab:not(.active):not(:hover) .tab-close')).toBe(false);
    expect(hovers('.x:hover:not(:disabled)')).toBe(true);
    expect(run('.t:not(:hover) .c { opacity: 0; }')).not.toContain('@media');
  });

  it('asks that the last press was not a finger (a trackpad iPad reports hover)', () => {
    expect(mouseHover('button:hover:not(:disabled)')).toBe(`button${MOUSE_HOVER}:not(:disabled)`);
    expect(mouseHover('.t:not(:hover) .c:is(.a:hover, .b)')).toBe(`.t:not(:hover) .c:is(.a${MOUSE_HOVER}, .b)`);
    expect(mouseHover('.x:not(.y:hover):hover')).toBe(`.x:not(.y:hover)${MOUSE_HOVER}`);
    expect(MOUSE_HOVER).toBe(':hover:where(:not(html.by-finger *))');
  });

  it('nests inside other media rules and skips rules already asking for hover', () => {
    const out = run('@media (max-width: 500px) { .a:hover { color: red; } } @media (any-hover: hover) { .b:hover { color: blue; } }');
    expect(unguardedHovers(out)).toEqual([]);
    expect(out.match(/any-hover/g)).toHaveLength(2);
  });

  it("leaves no hover look a tap could keep in the app's stylesheets", () => {
    for (const file of ['../src/style.css', '../src/mobile/mobile.css']) {
      const css = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(unguardedHovers(css).length, file).toBeGreaterThan(0);
      expect(unguardedHovers(run(css)), file).toEqual([]);
    }
  });
});
