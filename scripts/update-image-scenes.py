#!/usr/bin/env python3
"""
update-image-scenes.py — UPDATE existing image_scenes in place (PATCH by name).

Sibling of scripts/import-image-scenes.py, which is INSERT-ONLY (it skips any
scenario_name already present and never edits). This script is the opposite:
it finds existing scenes by their current name and PATCHes new content into
them — used to REWRITE weak/ambiguous scenes (e.g. plan 008: strengthen the
medico/bombeiro pools + de-artsy a few scenes) without changing the record id
or the total count.

Source of truth: a rewrite draft (array). Each entry:
  {
    "match_name": "<current scenario_name to find>",   # required
    "scenario_name": "<new name (may equal match_name)>",  # required
    "scenario_description": "<new description>",        # required
    "time_of_day": "<one of VALID_TOD>",               # required
    "archetype": "<optional: extra disambiguation on match>"
  }
The record is located by scenario_name == match_name among status=active
(and archetype, if given). Aborts if a match is not exactly one record.

Creds/flags mirror import-image-scenes.py (--identity/--password, env
PB_SUPERUSER_*, or --creds-from-container <uuid>).

Usage:
  # offline validation:
  python3 scripts/update-image-scenes.py --draft docs/plans/008-image-scenes-rewrite.draft.json --dry-run

  # staging (superuser via public URL):
  source ~/.secrets/pb-superuser-staging.env
  python3 scripts/update-image-scenes.py --commit \
      --draft docs/plans/008-image-scenes-rewrite.draft.json \
      --pb-url https://staging-prompt-factory-pb.readclarito.com \
      --auth-collection _superusers

  # prod on-host:
  source ~/.secrets/pb-superuser-prod.env   # run ON the host (10.0.1.8 is internal)
  python3 scripts/update-image-scenes.py --commit \
      --draft docs/plans/008-image-scenes-rewrite.draft.json \
      --pb-url http://10.0.1.8:8080 --auth-collection _superusers
"""
import argparse, json, os, subprocess, sys, urllib.request, urllib.error

REQUIRED = ['match_name', 'scenario_name', 'scenario_description', 'time_of_day']
PATCH_FIELDS = ['scenario_name', 'scenario_description', 'time_of_day']
# Values sceneBucket() recognizes (src/lib/promptEngine.js TIME_OF_DAY_TO_BUCKET).
VALID_TOD = ['', 'sunrise', 'morning', 'midday', 'afternoon', 'sunset', 'dusk',
             'golden hour', 'twilight', 'early evening', 'evening', 'night']
UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')


def validate(items):
    errs, seen = [], set()
    for i, s in enumerate(items):
        who = s.get('match_name', f'#{i}')
        for f in REQUIRED:
            if not str(s.get(f, '')).strip() and not (f == 'time_of_day' and s.get(f) == ''):
                if f == 'time_of_day':
                    continue  # '' is a legal time_of_day
                errs.append(f'{who}: missing required field "{f}"')
        if s.get('time_of_day', '') not in VALID_TOD:
            errs.append(f'{who}: time_of_day "{s.get("time_of_day")}" not in TIME_OF_DAY_TO_BUCKET')
        if who in seen:
            errs.append(f'duplicate match_name in draft: {who}')
        seen.add(who)
    return errs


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
    if method is None:
        method = 'POST' if body else 'GET'
    req = urllib.request.Request(pb_url.rstrip('/') + path, data=body,
                                 headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--draft', required=True)
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--commit', action='store_true')
    ap.add_argument('--pb-url', default='https://staging-prompt-factory-pb.readclarito.com')
    ap.add_argument('--creds-from-container', default=None)
    ap.add_argument('--identity', default=None)
    ap.add_argument('--password', default=None)
    ap.add_argument('--auth-collection', default='users')
    ap.add_argument('--ua', action='store_true')
    args = ap.parse_args()

    if not (args.dry_run or args.commit):
        args.dry_run = True

    items = json.load(open(args.draft))
    print(f'Loaded {len(items)} rewrite entries from {args.draft}')
    errs = validate(items)
    if errs:
        print(f'\n{len(errs)} VALIDATION ERROR(S):')
        for e in errs:
            print('  ERR', e)
        sys.exit(1)
    print('All entries valid (offline).')

    identity = args.identity or os.environ.get('PB_SUPERUSER_EMAIL') or os.environ.get('PB_IDENTITY')
    password = args.password or os.environ.get('PB_SUPERUSER_PASSWORD') or os.environ.get('PB_PASSWORD')
    if args.creds_from_container:
        identity, password = creds_from_container(args.creds_from_container)
    pb_url = args.pb_url
    use_ua = args.ua or ('readclarito.com' in pb_url)

    if args.dry_run and not args.commit and not (identity and password):
        print('\n[DRY-RUN offline] entries valid; no creds given so no live match check.')
        for s in items:
            print(f'  {s["match_name"]}  ->  {s["scenario_name"]}')
        print('Re-run with creds (and --dry-run) to verify matches, or --commit to apply.')
        return

    if not identity or not password:
        sys.exit('missing creds: pass --identity/--password, set PB_SUPERUSER_* env, or --creds-from-container')

    print(f'\nAuth ({args.auth_collection}) against {pb_url} ...')
    auth = http(pb_url, f'/api/collections/{args.auth_collection}/auth-with-password',
                data={'identity': identity, 'password': password}, use_ua=use_ua)
    token = auth['token']
    print('Auth OK.')

    # Index existing active scenes by name (+ archetype).
    res = http(pb_url, '/api/collections/image_scenes/records?perPage=800&fields=id,scenario_name,archetype,status',
               token=token, use_ua=use_ua)
    active = [it for it in res.get('items', []) if it.get('status') == 'active']
    by_name = {}
    for it in active:
        by_name.setdefault(it['scenario_name'], []).append(it)

    # Resolve every match up-front; abort before any write if any is ambiguous.
    resolved = []
    problems = []
    for s in items:
        cands = by_name.get(s['match_name'], [])
        if 'archetype' in s and s['archetype']:
            cands = [c for c in cands if c.get('archetype') == s['archetype']]
        if len(cands) != 1:
            problems.append(f'{s["match_name"]}: matched {len(cands)} active records (need exactly 1)')
        else:
            resolved.append((cands[0]['id'], s))
    if problems:
        print(f'\n{len(problems)} MATCH PROBLEM(S) — aborting before any write:')
        for p in problems:
            print('  ERR', p)
        sys.exit(1)
    print(f'All {len(resolved)} entries matched exactly one active record.')

    if args.dry_run and not args.commit:
        print('\n[DRY-RUN] matches OK; no writes. Re-run with --commit to apply.')
        for rid, s in resolved:
            print(f'  {rid}  {s["match_name"]}  ->  {s["scenario_name"]}')
        return

    updated = 0
    for rid, s in resolved:
        payload = {f: s[f] for f in PATCH_FIELDS}
        try:
            http(pb_url, f'/api/collections/image_scenes/records/{rid}', token=token,
                 data=payload, method='PATCH', use_ua=use_ua)
            updated += 1
            print(f'  ~ {s["match_name"]} -> {s["scenario_name"]}')
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            sys.exit(f'  ! {s["match_name"]}: HTTP {e.code} {msg}\nAborting (partial update possible).')

    print(f'\nUpdated: {updated}/{len(resolved)}')


if __name__ == '__main__':
    main()
