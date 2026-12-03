import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain Node script, no type declarations
import { allowed } from '../scripts/third-party-licenses.mjs';

describe('allowed licenses', () => {
  it('takes simple and dual licenses that fit the AGPL', () => {
    expect(allowed('MIT')).toBe(true);
    expect(allowed('MIT OR Apache-2.0')).toBe(true);
    expect(allowed('MIT/Apache-2.0')).toBe(true);
    expect(allowed('Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT')).toBe(true);
    expect(allowed('(MIT OR Apache-2.0) AND Unicode-3.0')).toBe(true);
  });

  it('needs one allowed choice in an OR, and all parts of an AND', () => {
    expect(allowed('MIT OR Apache-2.0 OR LGPL-2.1-or-later')).toBe(true);
    expect(allowed('SSPL-1.0')).toBe(false);
    expect(allowed('MIT AND SSPL-1.0')).toBe(false);
    expect(allowed('BUSL-1.1 OR SSPL-1.0')).toBe(false);
    expect(allowed(undefined)).toBe(false);
  });
});
