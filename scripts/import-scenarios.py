#!/usr/bin/env python3
"""
import-scenarios.py — seed batch-authored scenarios into PocketBase prod.

Written for the reality of this project's prod (verified 2026-07-18):
  - PocketBase is Cloudflare-proxied (readclarito.com) → non-browser clients get
    Cloudflare error 1010. Either hit the container directly (http://10.0.1.8:8080
    from the contabo host, no CF) or pass a browser User-Agent (--ua).
  - The only host holding prod creds is contabo, which has python3 but NO node —
    so the importer is python, not the .mjs pattern used by earlier one-shots.
  - Creds are read from the Express container env in-process (--creds-from-container)
    so they never touch the shell/args/logs.

Source of truth: docs/plans/002-family-scenarios.draft.json (array of scenario objects).
Keys beginning with "_" are review metadata and are stripped before writing.

Usage:
  # offline validation + breakdown (no network, no creds):
  python3 scripts/import-scenarios.py --dry-run --draft docs/plans/002-family-scenarios.draft.json

  # write to prod (run ON contabo; reads reviewer creds from the Express container):
  python3 scripts/import-scenarios.py --commit \
      --draft /tmp/002-family-scenarios.draft.json \
      --pb-url http://10.0.1.8:8080 \
      --creds-from-container marv90lu59ix8894wbjzqaqe

Safety: validates every record against the live enums BEFORE any write; is
idempotent (skips scenario_code values already present); aborts if the first
create is rejected (so a permission problem can't half-fill the collection).
"""
import argparse, json, subprocess, sys, urllib.request, urllib.parse, urllib.error

ARCHETYPES = ['rancheiro','magnata','capitao','medico','vinhateiro','escritor',
              'bombeiro','chef','musico','carpinteiro','arquiteto']
VALID_TOD = ['sunrise','morning','midday','afternoon','sunset','dusk',
             'golden hour','twilight','early evening','evening','night']
VALID_SCENARIO_TYPE = ['solo','situational_character','vehicle','movement']
VALID_SPEAKER = ['', 'main', 'companion']
VALID_ENV = ['', 'indoor', 'outdoor']
REQUIRED = ['scenario_code','scenario_name','scenario_description','archetype',
            'time_of_day','categoria_variedade','scenario_type']
# fields we send to PB (persona_id handled separately: only if non-empty)
WRITE_FIELDS = ['scenario_code','scenario_name','scenario_description','scenario_type',
                'speaker','environment_type','time_of_day','visual_mood',
                'categoria_variedade','archetype','status']
UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')


def strip_meta(rec):
    return {k: v for k, v in rec.items() if not k.startswith('_')}


def validate(items):
    errs, warns, seen = [], [], set()
    for i, raw in enumerate(items):
        s = strip_meta(raw)
        code = s.get('scenario_code', f'#{i}')
        for f in REQUIRED:
            if not str(s.get(f, '')).strip():
                errs.append(f'{code}: missing required field "{f}"')
        if s.get('archetype') not in ARCHETYPES:
            errs.append(f'{code}: invalid archetype "{s.get("archetype")}"')
        if s.get('time_of_day') not in VALID_TOD:
            errs.append(f'{code}: invalid time_of_day "{s.get("time_of_day")}"')
        if s.get('scenario_type') not in VALID_SCENARIO_TYPE:
            errs.append(f'{code}: invalid scenario_type "{s.get("scenario_type")}"')
        if s.get('speaker', '') not in VALID_SPEAKER:
            errs.append(f'{code}: invalid speaker "{s.get("speaker")}"')
        if s.get('environment_type', '') not in VALID_ENV:
            warns.append(f'{code}: unusual environment_type "{s.get("environment_type")}"')
        if s.get('speaker') == 'companion' and s.get('scenario_type') != 'situational_character':
            errs.append(f'{code}: speaker=companion requires scenario_type=situational_character')
        if len(str(s.get('scenario_description', ''))) > 4000:
            errs.append(f'{code}: scenario_description exceeds 4000 chars')
        if code in seen:
            errs.append(f'duplicate scenario_code in batch: {code}')
        seen.add(code)
    return errs, warns


def breakdown(items):
    rel, spk, arch, sct = {}, {}, {}, {}
    for raw in items:
        rel[raw.get('_relation', '?')] = rel.get(raw.get('_relation', '?'), 0) + 1
        spk[raw.get('speaker', '')] = spk.get(raw.get('speaker', ''), 0) + 1
        arch[raw.get('archetype', '?')] = arch.get(raw.get('archetype', '?'), 0) + 1
        sct[raw.get('scenario_type', '')] = sct.get(raw.get('scenario_type', ''), 0) + 1
    print(f'  total:          {len(items)}')
    print(f'  by _relation:   {rel}')
    print(f'  by speaker:     {spk}')
    print(f'  by scenario_type:{sct}')
    print(f'  by archetype:   {arch}')


def creds_from_container(substr):
    cid = subprocess.check_output(
        f"docker ps --format '{{{{.Names}}}}' | grep {substr} | head -1",
        shell=True, text=True).strip()
    if not cid:
        sys.exit(f'container matching "{substr}" not found')
    env_json = subprocess.check_output(
        f"docker inspect {cid} --format '{{{{json .Config.Env}}}}'",
        shell=True, text=True)
    env = {}
    for kv in json.loads(env_json):
        if '=' in kv:
            k, v = kv.split('=', 1); env[k] = v
    return env.get('PB_REVIEWER_EMAIL'), env.get('PB_REVIEWER_PASSWORD'), env.get('PB_URL')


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
    ap.add_argument('--ua', action='store_true', help='send browser User-Agent (needed vs Cloudflare)')
    args = ap.parse_args()

    if not (args.dry_run or args.commit):
        args.dry_run = True

    items = json.load(open(args.draft))
    print(f'Loaded {len(items)} scenarios from {args.draft}')
    errs, warns = validate(items)
    for w in warns:
        print('  WARN', w)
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

    # ---- commit path ----
    identity, password, pb_url_env = args.identity, args.password, None
    if args.creds_from_container:
        identity, password, pb_url_env = creds_from_container(args.creds_from_container)
    pb_url = args.pb_url or pb_url_env
    use_ua = args.ua or ('readclarito.com' in pb_url)
    if not identity or not password:
        sys.exit('missing creds: pass --creds-from-container or --identity/--password')

    print(f'\nAuth ({args.auth_collection}) against {pb_url} ...')
    auth = http(pb_url, f'/api/collections/{args.auth_collection}/auth-with-password',
                data={'identity': identity, 'password': password}, use_ua=use_ua)
    token = auth['token']
    print(f'Auth OK (role={auth.get("record", {}).get("role")}).')

    # existing FAM- codes → idempotency
    existing = set()
    q = urllib.parse.quote('scenario_code ~ "FAM-"')
    res = http(pb_url, f'/api/collections/scenarios/records?perPage=500&filter={q}&fields=scenario_code',
               token=token, use_ua=use_ua)
    for it in res.get('items', []):
        existing.add(it['scenario_code'])
    if existing:
        print(f'{len(existing)} FAM- codes already present — will skip: {sorted(existing)}')

    created, skipped, first = 0, 0, True
    for raw in items:
        s = strip_meta(raw)
        code = s['scenario_code']
        if code in existing:
            skipped += 1
            continue
        payload = {f: s[f] for f in WRITE_FIELDS if f in s}
        if s.get('persona_id'):
            payload['persona_id'] = s['persona_id']
        try:
            http(pb_url, '/api/collections/scenarios/records', token=token,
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
    # verify
    q2 = urllib.parse.quote('scenario_type = "situational_character"')
    v = http(pb_url, f'/api/collections/scenarios/records?perPage=1&filter={q2}&fields=id',
             token=token, use_ua=use_ua)
    print(f'situational_character in prod now: {v["totalItems"]}')


if __name__ == '__main__':
    main()
