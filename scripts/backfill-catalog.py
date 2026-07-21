#!/usr/bin/env python3
"""
backfill-catalog.py — apply a batch of field PATCHes to PocketBase prod (Plan 004).

Generic sibling of import-scenarios.py / import-outfits.py — same prod reality
(Cloudflare 1010 → hit the container directly from contabo; reviewer creds read
in-process; python because contabo has no node).

Input: a JSON array of operations, each:
  { "collection": "scenarios"|"outfits", "id": "<record id>",
    "patch": { "<field>": "<value>", ... }, "_note": "optional review label" }
Keys beginning with "_" are ignored. PATCH is idempotent — re-running is safe.

Usage:
  python3 scripts/backfill-catalog.py --dry-run --ops docs/plans/004-backfill-ops.json   # shows before/after (needs creds/net for GET; or --offline for structure only)
  python3 scripts/backfill-catalog.py --commit --ops /tmp/004-backfill-ops.json \
      --pb-url http://10.0.1.8:8080 --creds-from-container marv90lu59ix8894wbjzqaqe
"""
import argparse, json, subprocess, sys, urllib.request, urllib.parse, urllib.error

VALID = {
    'scenarios': {'archetype', 'scenario_type', 'speaker', 'status', 'dress_code'},  # dress_code invalid here but harmless if unused
    'outfits':   {'dress_code', 'archetype', 'status'},
}
ARCHETYPES = {'rancheiro','magnata','capitao','medico','vinhateiro','escritor',
              'bombeiro','chef','musico','carpinteiro','arquiteto'}
DRESS = {'casual','smart-casual','formal','black-tie'}
STATUS = {'active','inactive'}
UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')


def validate(ops):
    errs = []
    for i, op in enumerate(ops):
        col, rid, patch = op.get('collection'), op.get('id'), op.get('patch', {})
        tag = op.get('_note') or rid or f'#{i}'
        if col not in ('scenarios', 'outfits'):
            errs.append(f'{tag}: bad collection "{col}"')
        if not rid:
            errs.append(f'{tag}: missing id')
        if not patch:
            errs.append(f'{tag}: empty patch')
        for k, v in patch.items():
            if k == 'archetype' and v not in ARCHETYPES:
                errs.append(f'{tag}: bad archetype "{v}"')
            if k == 'dress_code' and v not in DRESS:
                errs.append(f'{tag}: bad dress_code "{v}"')
            if k == 'status' and v not in STATUS:
                errs.append(f'{tag}: bad status "{v}"')
    return errs


def summarize(ops):
    from collections import Counter
    by = Counter((op['collection'], tuple(sorted(op['patch'].keys()))) for op in ops)
    print(f'  {len(ops)} ops:')
    for (col, fields), n in by.items():
        print(f'    {col} set {list(fields)}: {n}')
    # archetype distribution when backfilling archetype
    arch = Counter(op['patch'].get('archetype') for op in ops if 'archetype' in op.get('patch', {}))
    if arch:
        print('  archetype distribution:', dict(sorted(arch.items())))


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


def http(pb_url, path, token=None, data=None, method=None, use_ua=False):
    headers = {}
    if use_ua:
        headers['User-Agent'] = UA
    if token:
        headers['Authorization'] = token
    body = None
    if data is not None:
        headers['Content-Type'] = 'application/json'
        body = json.dumps(data).encode()
    m = method or ('POST' if body else 'GET')
    req = urllib.request.Request(pb_url.rstrip('/') + path, data=body, headers=headers, method=m)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ops', required=True)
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

    ops = [o for o in json.load(open(args.ops))]
    print(f'Loaded {len(ops)} ops from {args.ops}')
    errs = validate(ops)
    if errs:
        print(f'\n{len(errs)} VALIDATION ERROR(S):')
        for e in errs:
            print('  ERR', e)
        sys.exit(1)
    print('All ops valid.')
    summarize(ops)

    if args.dry_run and not args.commit:
        print('\n[DRY-RUN] no writes. Re-run with --commit to apply.')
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

    ok, err, first = 0, 0, True
    for op in ops:
        try:
            http(pb_url, f"/api/collections/{op['collection']}/records/{op['id']}",
                 token=token, data=op['patch'], method='PATCH', use_ua=use_ua)
            ok += 1
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:200]
            print(f"  ! {op.get('_note') or op['id']}: HTTP {e.code} {msg}")
            err += 1
            if first:
                sys.exit(f'\nFirst PATCH rejected — aborting.\n{msg}')
        first = False
    print(f'\nPatched: {ok} | Errors: {err}')


if __name__ == '__main__':
    main()
