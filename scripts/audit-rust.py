"""Checks src-tauri/Cargo.lock against the RustSec advisory database, like `cargo audit`, by reading
the database (a git repository of advisories) and comparing versions; nothing else is run.
The GitHub check (security.yml) uses cargo-deny for the same; this is for a quick look locally.

Usage: python3 scripts/audit-rust.py [path to a copy of https://github.com/rustsec/advisory-db]
Without a path, it clones the database (depth 1) into .cache/advisory-db, or updates that copy.
Needs Python 3.11 or newer (tomllib). Exits 1 when a crate has a known vulnerability.
"""
import concurrent.futures
import glob
import json
import os
import re
import subprocess
import sys
import tomllib
import urllib.request


def parse_version(v):
    v = v.strip().split('+')[0]
    pre = ''
    if '-' in v:
        v, pre = v.split('-', 1)
    parts = [int(x) for x in v.split('.') if x != '']
    return parts, pre


def key(parts, pre):
    p = (parts + [0, 0, 0])[:3]
    # A pre-release sorts before its release.
    return (p[0], p[1], p[2], 0 if pre else 1, pre)


def comparator_ok(ver, comp):
    comp = comp.strip()
    m = re.match(r'^(>=|<=|>|<|=|\^|~)?\s*(.+)$', comp)
    op, rest = m.group(1) or '^', m.group(2)
    parts, pre = parse_version(rest)
    v = key(*ver)
    lo = key(parts, pre)
    if op == '>=':
        return v >= lo
    if op == '>':
        return v > lo
    if op == '<=':
        return v <= lo
    if op == '<':
        return v < lo
    if op == '=':
        return v[:3] == lo[:3] and v[4] == lo[4] if len(parts) == 3 else all(a == b for a, b in zip(ver[0], parts))
    if op == '~':
        if len(parts) >= 2:
            hi = (parts[0], parts[1] + 1, 0)
        else:
            hi = (parts[0] + 1, 0, 0)
        return lo <= v and v[:3] < hi
    # caret
    p = (parts + [0, 0, 0])[:3]
    if p[0] > 0 or len(parts) == 1:
        hi = (p[0] + 1, 0, 0)
    elif p[1] > 0 or len(parts) == 2:
        hi = (0, p[1] + 1, 0)
    else:
        hi = (0, 0, p[2] + 1)
    return lo <= v and v[:3] < hi


def req_ok(ver, req):
    return all(comparator_ok(ver, c) for c in req.split(','))


def main(lock_path, db):
    lock = tomllib.load(open(lock_path, 'rb'))
    pkgs = {}
    for p in lock['package']:
        # Only crates from crates.io (advisories are about those).
        if 'registry+' not in p.get('source', ''):
            continue
        pkgs.setdefault(p['name'], set()).add(p['version'])

    vulns, warnings = [], []
    for name, versions in sorted(pkgs.items()):
        for f in glob.glob(os.path.join(db, 'crates', name, '*.md')):
            text = open(f, encoding='utf-8').read()
            m = re.search(r'```toml\n(.*?)\n```', text, re.S)
            if not m:
                continue
            adv = tomllib.loads(m.group(1))
            a = adv['advisory']
            if a.get('withdrawn'):
                continue
            vs = adv.get('versions', {})
            patched = vs.get('patched', [])
            unaffected = vs.get('unaffected', [])
            title = re.search(r'^# (.+)$', text, re.M)
            for v in versions:
                ver = parse_version(v)
                if any(req_ok(ver, r) for r in patched + unaffected):
                    continue
                entry = (a['id'], name, v, a.get('informational', 'vulnerability'), title.group(1) if title else '', patched)
                (warnings if a.get('informational') else vulns).append(entry)

    print(f'{sum(len(v) for v in pkgs.values())} crate versions checked against {len(glob.glob(os.path.join(db, "crates", "*")))} crates in the database')
    print(f'\nVULNERABILITIES: {len(vulns)}')
    for e in vulns:
        print(' ', e)
    print(f'\nWARNINGS (unmaintained / unsound / notice): {len(warnings)}')
    for e in warnings:
        print(' ', e)
    yanked = yanked_versions(pkgs)
    print(f'\nYANKED (pulled from crates.io; run `cargo update -p <name>`): {len(yanked)}')
    for e in yanked:
        print(' ', e)
    return 1 if vulns or yanked else 0


def index_path(name):
    n = name.lower()
    if len(n) <= 2:
        return f'{len(n)}/{n}'
    if len(n) == 3:
        return f'3/{n[0]}/{n}'
    return f'{n[:2]}/{n[2:4]}/{n}'


def yanked_versions(pkgs):
    """Locked versions that crates.io has yanked (its sparse index says so per version)."""
    def check(item):
        name, versions = item
        try:
            data = urllib.request.urlopen(f'https://index.crates.io/{index_path(name)}', timeout=30).read().decode()
        except Exception as e:  # noqa: BLE001 - a lookup that fails is reported, not fatal
            return [(name, '?', f'lookup failed: {e}')]
        found = {}
        for line in data.splitlines():
            entry = json.loads(line)
            found[entry['vers']] = entry['yanked']
        return [(name, v, 'yanked') for v in versions if found.get(v)]

    with concurrent.futures.ThreadPoolExecutor(16) as pool:
        return [e for result in pool.map(check, sorted(pkgs.items())) for e in result]


if __name__ == '__main__':
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    db = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, '.cache', 'advisory-db')
    if len(sys.argv) <= 1:
        if os.path.isdir(os.path.join(db, '.git')):
            subprocess.run(['git', '-C', db, 'pull', '-q', '--ff-only'], check=True)
        else:
            os.makedirs(os.path.dirname(db), exist_ok=True)
            subprocess.run(['git', 'clone', '-q', '--depth', '1', 'https://github.com/rustsec/advisory-db.git', db], check=True)
    sys.exit(main(os.path.join(root, 'src-tauri', 'Cargo.lock'), db))
