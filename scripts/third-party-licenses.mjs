#!/usr/bin/env node
// Writes public/THIRD_PARTY_LICENSES.txt: every package that goes into ChartDesk (the JavaScript
// in the interface and the Rust crates in the desktop app for macOS and Windows), each with its
// version, license and the license text it came with. MIT, Apache and BSD ask for that text to go
// along with the program; the app shows this file in About.
//
//   node scripts/third-party-licenses.mjs           write the file
//   node scripts/third-party-licenses.mjs --check   fail if the file is out of date, or a package's
//                                                   license is not on the list of allowed ones
//
// Needs `npm install` done and `cargo` (it reads `cargo metadata`, which may download crates).

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'THIRD_PARTY_LICENSES.txt');
const TEXTS = join(ROOT, 'scripts', 'license-texts');
/** The desktop app is built for these (the same as .github/workflows/desktop.yml). */
const TARGETS = ['aarch64-apple-darwin', 'x86_64-apple-darwin', 'x86_64-pc-windows-msvc'];

/**
 * Licenses that may be part of an AGPL-3.0 program. A package passes when its license
 * expression can be met with these (for "A OR B", one of them is enough).
 */
export const ALLOWED = new Set([
  'MIT',
  'MIT-0',
  'Apache-2.0',
  'Apache-2.0 WITH LLVM-exception',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  'Zlib',
  '0BSD',
  'CC0-1.0',
  'Unlicense',
  'BSL-1.0',
  'Unicode-3.0',
  'Unicode-DFS-2016',
  'MPL-2.0',
  'OFL-1.1',
  'CDLA-Permissive-2.0',
]);

const LICENSE_FILE = /^(licen[cs]e|copying|notice|copyright|unlicense)([-._].*)?$/i;

// --- license expressions ------------------------------------------------------------------

/** Whether an SPDX expression ("MIT OR Apache-2.0", "(A OR B) AND C", old "MIT/Apache-2.0") is allowed. */
export function allowed(expr) {
  if (!expr) return false;
  const tokens = expr
    .replace(/\//g, ' OR ')
    .replace(/\(/g, ' ( ')
    .replace(/\)/g, ' ) ')
    .split(/\s+/)
    .filter(Boolean);
  let i = 0;
  const term = () => {
    if (tokens[i] === '(') {
      i++;
      const v = or();
      i++; // ')'
      return v;
    }
    let id = tokens[i++];
    if (tokens[i] === 'WITH') {
      id = `${id} WITH ${tokens[i + 1]}`;
      i += 2;
    }
    return ALLOWED.has(id) || ALLOWED.has(id.replace(/\+$/, ''));
  };
  const and = () => {
    let v = term();
    while (tokens[i] === 'AND') {
      i++;
      v = term() && v;
    }
    return v;
  };
  const or = () => {
    let v = and();
    while (tokens[i] === 'OR') {
      i++;
      v = and() || v;
    }
    return v;
  };
  return or();
}

/** For a package without license files: the standard text of the first license it allows. */
function standardText(expr, holders) {
  for (const id of ['MIT', 'Apache-2.0', 'Zlib', 'BSD-3-Clause', 'MPL-2.0']) {
    if (new RegExp(`(^|[^\\w.-])${id.replace('.', '\\.')}($|[^\\w.-])`).test(expr ?? '')) {
      return readFileSync(join(TEXTS, `${id}.txt`), 'utf8')
        .replace(/<year> <copyright holders>|<year> <owner>/g, holders)
        .trim();
    }
  }
  return null;
}

// --- packages -------------------------------------------------------------------------------

function licenseFiles(dir) {
  return readdirSync(dir)
    .filter((f) => LICENSE_FILE.test(f))
    .sort()
    .map((f) => readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n').trim());
}

function jsPackages() {
  const out = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: ROOT, encoding: 'utf8' });
  const dirs = [...new Set(out.split('\n').map((l) => l.trim()).filter((l) => l && l !== ROOT))];
  return dirs.map((dir) => {
    const p = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const repo = typeof p.repository === 'string' ? p.repository : p.repository?.url;
    const author = typeof p.author === 'string' ? p.author : p.author?.name;
    return { name: p.name, version: p.version, license: p.license, url: repo ?? p.homepage ?? '', holders: author ?? `the ${p.name} authors`, texts: licenseFiles(dir) };
  });
}

function rustPackages() {
  const byId = new Map();
  for (const target of TARGETS) {
    const meta = JSON.parse(
      execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--filter-platform', target], {
        cwd: join(ROOT, 'src-tauri'),
        encoding: 'utf8',
        maxBuffer: 256 * 1024 * 1024,
      }),
    );
    const packages = new Map(meta.packages.map((p) => [p.id, p]));
    const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
    const members = new Set(meta.workspace_members);
    // Everything the app is built from on this target (dev-only dependencies are left out).
    const stack = [...members];
    const seen = new Set();
    while (stack.length) {
      const id = stack.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      for (const dep of nodes.get(id)?.deps ?? []) {
        if (dep.dep_kinds.every((k) => k.kind === 'dev')) continue;
        stack.push(dep.pkg);
      }
    }
    for (const id of seen) if (!members.has(id)) byId.set(id, packages.get(id));
  }
  return [...byId.values()].map((p) => ({
    name: p.name,
    version: p.version,
    license: p.license ?? (p.license_file ? `see ${p.license_file}` : undefined),
    url: p.repository ?? p.homepage ?? `https://crates.io/crates/${p.name}`,
    holders: p.authors?.length ? p.authors.join(', ') : `the ${p.name} developers`,
    texts: licenseFiles(dirname(p.manifest_path)),
  }));
}

/** Material the app carries that is not a package (the icons are copied in as paths). */
function otherWorks() {
  const remix = readFileSync(join(ROOT, 'LICENSES', 'RemixIcon.txt'), 'utf8');
  return [{ name: 'Remix Icon', version: '4.6.0', license: 'Apache-2.0', url: 'https://github.com/Remix-Design/RemixIcon', holders: 'Remix Design', texts: [remix.trim()] }];
}

// --- the file -----------------------------------------------------------------------------

function render(groups) {
  const lines = [
    'ChartDesk: third-party software',
    '================================',
    '',
    'ChartDesk (GNU AGPL v3) is built with the software below. Each entry gives the version, the',
    'license and the license text that came with it. Generated by scripts/third-party-licenses.mjs;',
    'do not edit by hand.',
  ];
  const seenText = new Map();
  for (const [title, list] of groups) {
    lines.push('', '', `${'#'.repeat(72)}`, `# ${title}`, `${'#'.repeat(72)}`);
    for (const p of list.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))) {
      lines.push('', '-'.repeat(72), `${p.name} ${p.version}`, `License: ${p.license ?? 'unknown'}`);
      if (p.url) lines.push(p.url.replace(/^git\+/, '').replace(/\.git$/, ''));
      let texts = p.texts;
      if (texts.length === 0) {
        const std = standardText(p.license, p.holders);
        texts = std ? [`(No license file in the package: the standard text of its license.)\n\n${std}`] : [];
      }
      for (const text of texts) {
        const first = seenText.get(text);
        if (first) lines.push('', `Same license text as ${first}, above.`);
        else {
          seenText.set(text, `${p.name} ${p.version}`);
          lines.push('', text);
        }
      }
    }
  }
  return lines.join('\n') + '\n';
}

function main() {
  const check = process.argv.includes('--check');
  const groups = [
    ['JavaScript packages (the interface, in the browser and the desktop app)', jsPackages()],
    ['Rust crates (the desktop app, macOS and Windows)', rustPackages()],
    ['Other material', otherWorks()],
  ];
  const bad = groups.flatMap(([, list]) => list).filter((p) => !allowed(p.license));
  const missing = groups.flatMap(([, list]) => list).filter((p) => p.texts.length === 0 && !standardText(p.license, ''));
  const text = render(groups);
  let ok = true;
  for (const p of bad) {
    ok = false;
    console.error(`License not on the allowed list: ${p.name} ${p.version} (${p.license ?? 'none given'})`);
  }
  for (const p of missing) {
    ok = false;
    console.error(`No license text found: ${p.name} ${p.version} (${p.license ?? 'none given'})`);
  }
  const count = groups.reduce((n, [, list]) => n + list.length, 0);
  if (check) {
    const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
    if (current !== text) {
      ok = false;
      console.error('public/THIRD_PARTY_LICENSES.txt is out of date: run `npm run licenses` and commit it.');
    }
    console.log(`${count} packages checked.`);
  } else {
    writeFileSync(OUT, text);
    console.log(`Wrote public/THIRD_PARTY_LICENSES.txt: ${count} packages.`);
  }
  if (!ok) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
