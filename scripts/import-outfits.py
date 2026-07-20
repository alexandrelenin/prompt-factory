#!/usr/bin/env python3
"""
import-outfits.py — seed batch-authored outfits into PocketBase prod (Plan 003).

Sibling of scripts/import-scenarios.py — same prod reality (Cloudflare 1010 →
hit the container directly from contabo; reviewer creds read in-process; python
because contabo has no node). Keys beginning with "_" are review metadata and
are stripped before writing.

Source of truth: docs/plans/003-black-tie-outfits.draft.json (array of outfits).

Usage:
  # offline validation (no network, no creds):
  python3 scripts/import-outfits.py --dry-run --draft docs/plans/003-black-tie-outfits.draft.json

  # write to prod (run ON contabo):
  python3 scripts/import-outfits.py --commit \
      --draft /tmp/003-black-tie-outfits.draft.json \
      --pb-url http://10.0.1.8:8080 \
      --creds-from-container marv90lu59ix8894wbjzqaqe

Idempotent (skips outfit_code already present); aborts if the first create is
rejected (so a permission problem can't half-fill the collection).
"""
import argparse, json, subprocess, sys, urllib.request, urllib.parse, urllib.error

ARCHETYPES = ['rancheiro','magnata','capitao','medico','vinhateiro','escritor',
              'bombeiro','chef','musico','carpinteiro','arquiteto']
VALID_DRESS = ['casual', 'smart-casual', 'formal', 'black-tie']
REQUIRED = ['outfit_code', 'outfit_description', 'archetype', 'dress_code']
WRITE_FIELDS = ['outfit_code', 'outfit_description', 'dress_code', 'archetype',
                'style', 'color_palette', 'status']
UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')


def strip_meta(rec):
    return {k: v for k, v in rec.items() if not k.startswith('_')}


def validate(items):
    errs, seen = [], set()
    for i, raw in enumerate(items):
        s = strip_meta(raw)
        code = s.get('outfit_code', f'#{i}')
        for f in REQUIRED:
            if not str(s.get(f, '')).strip():
                errs.append(f'{code}: missing required field "{f}"')
        if s.get('archetype') not in ARCHETYPES:
            errs.append(f'{code}: invalid archetype "{s.get("archetype")}"')
        if s.get('dress_code') not in VALID_DRESS:
            errs.append(f'{code}: invalid dress_code "{s.get("dress_code")}"')
        if code in seen:
            errs.append(f'duplicate outfit_code in batch: {code}')
        seen.add(code)
    return errs


def breakdown(items):
    dc, arch = {}, {}
    for raw in items:
        dc[raw.get('dress_code', '?')] = dc.get(raw.get('dress_code', '?'), 0) + 1
        arch[raw.get('archetype', '?')] = arch.get(raw.get('archetype', '?'), 0) + 1
    print(f'  total: {len(items)} | by dress_code: {dc}')
    print(f'  by archetype: {arch}')


def creds_from_container(substr):
    cid = subprocess.check_output(
        f"docker ps --format '{{{{.Names}}}}' | grep {substr} | head -1",
        shell=True, text=True).strip()
    if not cid:
        sys.exit(f'container "{substr}" not found')
    env = {}
    for kv in json.loads(subprocess.check_output(
            f"docker inspect {cid} --format '{{{{json .Config.Env}}}}'",
            shell=True, text=True)):
        if '=' in kv:
            k, v = kv.split('=', 1); env[k] = v
    return env.get('PB_REVIEWER_EMAIL'), env.get('PB_REVIEWER_PASSWORD')


def http(pb_url, path, token=None, data=None, use_ua=False):
    headers = {}
    if use_ua:
        headers['User-Agent'] = UA
    if token:
        headers['Authorization'] = token
    body = None
    if data is not None:
        headers['Content-Type'] = 'application/json'
        body = json.dumps(data).encode()
    req = urllib.request.Request(pb_url.rstrip('/') + path, data=body,
                                 headers=headers, method='POST' if body else 'GET')
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--draft', required=True)
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--commit', action='store_true')
    ap.add_argument('--pb-url', default='https://prompt-factory-pb.readclarito.com')
    ap.add_argument('--creds-from-container', default=None)
    ap.add_argument('--identity', default=None)
    ap.add_argument('--password', default=None)
    ap.add_argument('--auth-collection', default='users')
    ap.add_argument('--ua', action='store_true')
    args = ap.parse_args()

    if not (args.dry_run or args.commit):
        args.dry_run = True

    items = json.load(open(args.draft))
    print(f'Loaded {len(items)} outfits from {args.draft}')
    errs = validate(items)
    if errs:
        print(f'\n{len(errs)} VALIDATION ERROR(S):')
        for e in errs:
            print('  ERR', e)
        sys.exit(1)
    print('All records valid.')
    breakdown(items)

    if args.dry_run and not args.commit:
        print('\n[DRY-RUN] no writes. Re-run with --commit to import.')
        return

    identity, password = args.identity, args.password
    if args.creds_from_container:
        identity, password = creds_from_container(args.creds_from_container)
    pb_url = args.pb_url
    use_ua = args.ua or ('readclarito.com' in pb_url)
    if not identity or not password:
        sys.exit('missing creds: pass --creds-from-container or --identity/--password')

    print(f'\nAuth ({args.auth_collection}) against {pb_url} ...')
    auth = http(pb_url, f'/api/collections/{args.auth_collection}/auth-with-password',
                data={'identity': identity, 'password': password}, use_ua=use_ua)
    token = auth['token']
    print(f'Auth OK (role={auth.get("record", {}).get("role")}).')

    existing = set()
    for pref in ('BT-', 'FM-'):
        q = urllib.parse.quote(f'outfit_code ~ "{pref}"')
        res = http(pb_url, f'/api/collections/outfits/records?perPage=200&filter={q}&fields=outfit_code',
                   token=token, use_ua=use_ua)
        for it in res.get('items', []):
            existing.add(it['outfit_code'])
    if existing:
        print(f'{len(existing)} codes already present — will skip: {sorted(existing)}')

    created, skipped, first = 0, 0, True
    for raw in items:
        s = strip_meta(raw)
        code = s['outfit_code']
        if code in existing:
            skipped += 1
            continue
        payload = {f: s[f] for f in WRITE_FIELDS if f in s}
        payload.setdefault('status', 'active')
        try:
            http(pb_url, '/api/collections/outfits/records', token=token,
                 data=payload, use_ua=use_ua)
            created += 1
            print(f'  + {code}')
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            print(f'  ! {code}: HTTP {e.code} {msg}')
            if first:
                sys.exit(f'\nFirst create rejected — aborting before partial import.\n{msg}')
        first = False

    print(f'\nCreated: {created} | Skipped (already present): {skipped}')
    q = urllib.parse.quote('dress_code = "black-tie"')
    v = http(pb_url, f'/api/collections/outfits/records?perPage=1&filter={q}&fields=id',
             token=token, use_ua=use_ua)
    print(f'black-tie outfits in prod now: {v["totalItems"]}')


if __name__ == '__main__':
    main()
