#!/usr/bin/env python3
"""
import-image-scenes.py — seed image-native scenes into the image_scenes collection.

Sibling of scripts/import-outfits.py. image_scenes is an ISOLATED image-only pool
(NOT the video `scenarios` collection): the image bulk/engine reads scenes from
here so photo prompts don't inherit video language ("selfie framing", etc.).

Source of truth: docs/plans/006-image-scenes.draft.json (array of scenes).
Fields written: scenario_name, scenario_description, archetype, time_of_day, status.
Dedup key: scenario_name (image_scenes has no code field).

Creds: pass --identity/--password, OR env PB_SUPERUSER_EMAIL/PB_SUPERUSER_PASSWORD
(superuser → --auth-collection _superusers), OR --creds-from-container <uuid>
(reviewer role=admin, on-host). Idempotent; aborts if the first create is rejected.

Usage:
  # offline validation:
  python3 scripts/import-image-scenes.py --draft docs/plans/006-image-scenes.draft.json --dry-run

  # staging from dev box (superuser via public URL):
  source ~/.secrets/pb-superuser-staging.env
  python3 scripts/import-image-scenes.py --commit \
      --draft docs/plans/006-image-scenes.draft.json \
      --pb-url https://staging-prompt-factory-pb.readclarito.com \
      --auth-collection _superusers

  # prod on-host (reviewer creds from container):
  python3 scripts/import-image-scenes.py --commit \
      --draft docs/plans/006-image-scenes.draft.json \
      --pb-url http://10.0.1.8:8080 --creds-from-container <prod-express-uuid>
"""
import argparse, json, os, subprocess, sys, urllib.request, urllib.parse, urllib.error

REQUIRED = ['scenario_name', 'scenario_description']
WRITE_FIELDS = ['scenario_name', 'scenario_description', 'archetype', 'time_of_day', 'status']
# Values sceneBucket() recognizes (src/lib/promptEngine.js TIME_OF_DAY_TO_BUCKET).
VALID_TOD = ['', 'sunrise', 'morning', 'midday', 'afternoon', 'sunset', 'dusk',
             'golden hour', 'twilight', 'early evening', 'evening', 'night']
UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')


def strip_meta(rec):
    return {k: v for k, v in rec.items() if not k.startswith('_')}


def validate(items):
    errs, seen = [], set()
    for i, raw in enumerate(items):
        s = strip_meta(raw)
        name = s.get('scenario_name', f'#{i}')
        for f in REQUIRED:
            if not str(s.get(f, '')).strip():
                errs.append(f'{name}: missing required field "{f}"')
        if s.get('time_of_day', '') not in VALID_TOD:
            errs.append(f'{name}: time_of_day "{s.get("time_of_day")}" not in TIME_OF_DAY_TO_BUCKET')
        if name in seen:
            errs.append(f'duplicate scenario_name in batch: {name}')
        seen.add(name)
    return errs


def breakdown(items):
    tod = {}
    for raw in items:
        k = raw.get('time_of_day', '?')
        tod[k] = tod.get(k, 0) + 1
    print(f'  total: {len(items)} | by time_of_day: {tod}')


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
    print(f'Loaded {len(items)} scenes from {args.draft}')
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

    identity = args.identity or os.environ.get('PB_SUPERUSER_EMAIL') or os.environ.get('PB_IDENTITY')
    password = args.password or os.environ.get('PB_SUPERUSER_PASSWORD') or os.environ.get('PB_PASSWORD')
    if args.creds_from_container:
        identity, password = creds_from_container(args.creds_from_container)
    pb_url = args.pb_url
    use_ua = args.ua or ('readclarito.com' in pb_url)
    if not identity or not password:
        sys.exit('missing creds: pass --identity/--password, set PB_SUPERUSER_* env, or --creds-from-container')

    print(f'\nAuth ({args.auth_collection}) against {pb_url} ...')
    auth = http(pb_url, f'/api/collections/{args.auth_collection}/auth-with-password',
                data={'identity': identity, 'password': password}, use_ua=use_ua)
    token = auth['token']
    role = (auth.get('record') or {}).get('role', 'superuser' if args.auth_collection == '_superusers' else '?')
    print(f'Auth OK (role={role}).')

    existing = set()
    res = http(pb_url, '/api/collections/image_scenes/records?perPage=500&fields=scenario_name',
               token=token, use_ua=use_ua)
    for it in res.get('items', []):
        existing.add(it['scenario_name'])
    if existing:
        print(f'{len(existing)} scenes already present — will skip those.')

    created, skipped, first = 0, 0, True
    for raw in items:
        s = strip_meta(raw)
        name = s['scenario_name']
        if name in existing:
            skipped += 1
            continue
        payload = {f: s[f] for f in WRITE_FIELDS if f in s}
        payload.setdefault('status', 'active')
        try:
            http(pb_url, '/api/collections/image_scenes/records', token=token,
                 data=payload, use_ua=use_ua)
            created += 1
            print(f'  + {name}')
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            print(f'  ! {name}: HTTP {e.code} {msg}')
            if first:
                sys.exit(f'\nFirst create rejected — aborting before partial import.\n{msg}')
        first = False

    print(f'\nCreated: {created} | Skipped (already present): {skipped}')
    v = http(pb_url, '/api/collections/image_scenes/records?perPage=1&fields=id',
             token=token, use_ua=use_ua)
    print(f'image_scenes total now: {v["totalItems"]}')


if __name__ == '__main__':
    main()
