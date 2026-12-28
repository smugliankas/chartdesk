import { describe, expect, it } from 'vitest';
// @ts-expect-error: Node's own module; the app's type check leaves out Node's types
import { existsSync, readFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as {
  display: string;
  orientation?: string;
  icons: { src: string; sizes: string; purpose: string }[];
};

describe('Add to Home Screen', () => {
  it('asks iOS for its default status bar: with black-translucent iOS 26 lays the app out a status bar short, an empty strip under it', () => {
    expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="default" />');
    expect(html).not.toContain('black-translucent');
    expect(html).toContain('viewport-fit=cover');
  });

  it('opens as an app, turns with the phone or tablet, and has its icons', () => {
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBeUndefined();
    expect(manifest.icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
    for (const icon of manifest.icons) expect(existsSync(`public/${icon.src}`)).toBe(true);
    expect(html).toContain('<link rel="apple-touch-icon" href="./apple-touch-icon.png" />');
  });
});
