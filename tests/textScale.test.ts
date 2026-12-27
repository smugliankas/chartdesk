import { describe, expect, it } from 'vitest';
// @ts-expect-error: Node's own module; the app's type check leaves out Node's types
import { readFileSync } from 'node:fs';

// Read as files: imported, the test runner would hand over the stylesheets empty. The phone
// shell's stylesheet (loaded with it) takes its sizes from the same scale.
const css: string = ['../src/style.css', '../src/mobile/mobile.css'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');

// Every text size in the app comes from the scale at the top of style.css (--text-…), so sizes
// stay few and the same kind of text looks the same everywhere.

describe('text sizes', () => {
  it('come only from the --text- scale', () => {
    const raw = [...css.matchAll(/font(?:-size)?:\s*([^;]+);/g)]
      .map((m) => m[1].trim())
      .filter((v) => /\d(px|rem|em|pt)/.test(v) && !/^var\(--text-/.test(v));
    expect(raw).toEqual([]);
  });

  it('use every step of the scale', () => {
    const steps = [...css.matchAll(/--(text-[\w]+):\s*\d+px/g)].map((m) => m[1]);
    expect(steps.length).toBeGreaterThan(5);
    for (const step of steps) expect(css, step).toContain(`var(--${step})`);
  });
});
