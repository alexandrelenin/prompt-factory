#!/usr/bin/env python3
"""
import-image-catalog.py — seed image catalog (gestures + specs) into PocketBase.

Isolated feature: populates two NEW collections (image_gestures, image_specs) only.
No writes to video-pipeline collections.

Mirrors import-outfits.py structure: argparse, creds_from_container, http helper,
idempotent create (skip if exists), abort on first rejection, dry-run with no network.

Usage:
  # offline validation (no network, no creds):
  python3 scripts/import-image-catalog.py --dry-run

  # write to prod (run ON contabo or druska):
  python3 scripts/import-image-catalog.py --commit \
      --pb-url http://10.0.1.8:8080 \
      --creds-from-container marv90lu59ix8894wbjzqaqe

Idempotent (skips by name if already present); aborts if the first create is
rejected (so a permission problem can't half-fill the collection).
"""
import argparse, json, subprocess, sys, urllib.request, urllib.parse, urllib.error

# Seed data: embedded as Python literals (no external JSON).
IMAGE_GESTURES = [
    {
        'name': 'Presente com laço azul',
        'gesture_text': 'holding a small gift box wrapped with a blue satin ribbon and offering it toward the viewer',
        'status': 'active'
    },
    {
        'name': 'Rosa vermelha',
        'gesture_text': 'holding a single red rose toward the camera',
        'status': 'active'
    },
    {
        'name': 'Mão no coração',
        'gesture_text': 'one hand placed tenderly over his heart',
        'status': 'active'
    },
    {
        'name': 'Escuta atenta',
        'gesture_text': 'hands gently clasped, leaning forward as if listening intently',
        'status': 'active'
    },
    {
        'name': 'Presente com laço dourado',
        'gesture_text': 'holding a small gift box with a gold ribbon, offered toward the viewer',
        'status': 'active'
    }
]

IMAGE_SPECS = [
    {
        'name': 'Padrão silver-fox (achado)',
        'style_text': 'looking directly into the camera, warm gentle smile, soft warm golden-hour lighting, shallow depth of field, creamy bokeh, cozy intimate romantic mood, cinematic warm color grade, natural detailed skin texture, high detail',
        'negative_text': 'young man, child, text, caption, watermark, logo, deformed hands, extra fingers, distorted face, cartoon, 3d render, sunglasses, hat, multiple people, crowd',
        'aspect_ratio': '4:5',
        'status': 'active'
    }
]

UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')


def validate_data():
    """Validate seed data structure."""
    errs = []

    # Validate gestures
    for i, g in enumerate(IMAGE_GESTURES):
        if not g.get('name', '').strip():
            errs.append(f'gesture #{i}: missing name')
        if not g.get('gesture_text', '').strip():
            errs.append(f'gesture #{i} ({g.get("name", "?")}): missing gesture_text')
        if g.get('status') not in ('active', 'inactive'):
            errs.append(f'gesture #{i} ({g.get("name", "?")}): invalid status "{g.get("status")}"')

    # Validate specs
    for i, s in enumerate(IMAGE_SPECS):
        if not s.get('name', '').strip():
            errs.append(f'spec #{i}: missing name')
        if not s.get('style_text', '').strip():
            errs.append(f'spec #{i} ({s.get("name", "?")}): missing style_text')
        if not s.get('negative_text', '').strip():
            errs.append(f'spec #{i} ({s.get("name", "?")}): missing negative_text')
        if not s.get('aspect_ratio', '').strip():
            errs.append(f'spec #{i} ({s.get("name", "?")}): missing aspect_ratio')
        if s.get('status') not in ('active', 'inactive'):
            errs.append(f'spec #{i} ({s.get("name", "?")}): invalid status "{s.get("status")}"')

    return errs


def breakdown():
    """Print data breakdown."""
    print(f'  image_gestures: {len(IMAGE_GESTURES)} records')
    for g in IMAGE_GESTURES:
        print(f'    - {g["name"]}')
    print(f'  image_specs: {len(IMAGE_SPECS)} records')
    for s in IMAGE_SPECS:
        print(f'    - {s["name"]}')


def creds_from_container(substr):
    """Extract PB_REVIEWER_EMAIL and PB_REVIEWER_PASSWORD from container env."""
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
    """Make HTTP request to PocketBase."""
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


def exists_by_name(pb_url, collection, name, token, use_ua=False):
    """Check if a record with given name already exists in collection."""
    q = urllib.parse.quote(f'name = {urllib.parse.quote(repr(name))}')
    try:
        res = http(pb_url, f'/api/collections/{collection}/records?perPage=1&filter=(name={urllib.parse.quote(repr(name))})&fields=id',
                   token=token, use_ua=use_ua)
        return res.get('totalItems', 0) > 0
    except Exception:
        # If query fails, assume doesn't exist (will catch on create attempt)
        return False


def main():
    ap = argparse.ArgumentParser(
        description='Seed image catalog (gestures + specs) into PocketBase.')
    ap.add_argument('--dry-run', action='store_true',
                    help='Validate and print breakdown; no network calls.')
    ap.add_argument('--commit', action='store_true',
                    help='Write to PocketBase.')
    ap.add_argument('--pb-url', default='https://prompt-factory-pb.readclarito.com',
                    help='PocketBase URL.')
    ap.add_argument('--creds-from-container', default=None,
                    help='Extract credentials from container (by name substring).')
    ap.add_argument('--identity', default=None,
                    help='PocketBase reviewer email (alternative to --creds-from-container).')
    ap.add_argument('--password', default=None,
                    help='PocketBase reviewer password.')
    ap.add_argument('--auth-collection', default='users',
                    help='Auth collection name (default: users).')
    args = ap.parse_args()

    # Default to dry-run if neither --dry-run nor --commit specified
    if not (args.dry_run or args.commit):
        args.dry_run = True

    print(f'Loaded image catalog: {len(IMAGE_GESTURES)} gestures + {len(IMAGE_SPECS)} specs')

    # Validate data
    errs = validate_data()
    if errs:
        print(f'\n{len(errs)} VALIDATION ERROR(S):')
        for e in errs:
            print('  ERR', e)
        sys.exit(1)
    print('All records valid.')
    breakdown()

    if args.dry_run and not args.commit:
        print('\n[DRY-RUN] no writes. Re-run with --commit to import.')
        return

    # Commit mode
    identity, password = args.identity, args.password
    if args.creds_from_container:
        identity, password = creds_from_container(args.creds_from_container)
    pb_url = args.pb_url
    use_ua = args.pb_url and ('readclarito.com' in pb_url)
    if not identity or not password:
        sys.exit('missing creds: pass --creds-from-container or --identity/--password')

    print(f'\nAuth ({args.auth_collection}) against {pb_url} ...')
    auth = http(pb_url, f'/api/collections/{args.auth_collection}/auth-with-password',
                data={'identity': identity, 'password': password}, use_ua=use_ua)
    token = auth['token']
    print(f'Auth OK (role={auth.get("record", {}).get("role")}).')

    # Process gestures
    print('\n--- Seeding image_gestures ---')
    g_created, g_skipped, first = 0, 0, True
    for raw in IMAGE_GESTURES:
        name = raw['name']
        if exists_by_name(pb_url, 'image_gestures', name, token, use_ua):
            g_skipped += 1
            print(f'  ~ {name} (already present)')
            continue
        try:
            http(pb_url, '/api/collections/image_gestures/records', token=token,
                 data=raw, use_ua=use_ua)
            g_created += 1
            print(f'  + {name}')
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            print(f'  ! {name}: HTTP {e.code} {msg}')
            if first:
                sys.exit(f'\nFirst create rejected — aborting before partial import.\n{msg}')
        first = False

    # Process specs
    print('\n--- Seeding image_specs ---')
    s_created, s_skipped, first = 0, 0, True
    for raw in IMAGE_SPECS:
        name = raw['name']
        if exists_by_name(pb_url, 'image_specs', name, token, use_ua):
            s_skipped += 1
            print(f'  ~ {name} (already present)')
            continue
        try:
            http(pb_url, '/api/collections/image_specs/records', token=token,
                 data=raw, use_ua=use_ua)
            s_created += 1
            print(f'  + {name}')
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            print(f'  ! {name}: HTTP {e.code} {msg}')
            if first:
                sys.exit(f'\nFirst create rejected — aborting before partial import.\n{msg}')
        first = False

    print(f'\nimage_gestures: created {g_created} | skipped {g_skipped}')
    print(f'image_specs: created {s_created} | skipped {s_skipped}')


if __name__ == '__main__':
    main()
