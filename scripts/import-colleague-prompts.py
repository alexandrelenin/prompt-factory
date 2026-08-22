#!/usr/bin/env python3
"""
import-colleague-prompts.py — leva os 2000 prompts de docs/COPIAR_*.md para o PB.

Duas fases, separadas por um arquivo revisável:

  # 1) offline, sem rede — gera e confere o draft
  python3 scripts/import-colleague-prompts.py --build

  # 2) escreve no PB (staging primeiro!)
  source ~/.secrets/pb-superuser-staging.env
  python3 scripts/import-colleague-prompts.py --push \
      --pb-url https://staging-prompt-factory-pb.readclarito.com

Plano: docs/plans/archive/009-import-prompts-colega.plan.md
"""
import argparse
import collections
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from colleague_import.builder import (
    IMPORT_TAG, build_final_prompt, build_image_record, build_video_record,
)
from colleague_import.parser import parse_all
from colleague_import.router import ARCHETYPES
from colleague_import.scheduler import schedule_images, schedule_videos
from colleague_import.slicer import blocks_from_spans, slice_video

UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DOCS = os.path.join(ROOT, 'docs')
DEFAULT_DRAFT = os.path.join(ROOT, 'docs', 'plans', '009-import-colega.draft.json')


def build_draft(docs_dir):
    items = parse_all(docs_dir)
    videos = schedule_videos([i for i in items if i['kind'] == 'video'])
    images = schedule_images([i for i in items if i['kind'] == 'image'])

    video_records = []
    for idx, item in enumerate(sorted(videos, key=lambda x: x['code'])):
        blocks = blocks_from_spans(item['prompt'], slice_video(item['prompt'], item['file_key']))
        video_records.append(build_video_record(item, idx, blocks))

    image_records = [build_image_record(item, idx)
                     for idx, item in enumerate(sorted(images, key=lambda x: x['code']))]

    return {'generated_at_tag': IMPORT_TAG, 'videos': video_records, 'images': image_records}


def report(draft):
    v, i = draft['videos'], draft['images']
    print(f"vídeos: {len(v)} | imagens: {len(i)}")
    for label, rows in (('vídeo', v), ('imagem', i)):
        por_dia = collections.Counter(r['production_date'] for r in rows)
        dias = sorted(por_dia)
        print(f"  {label}: {dias[0]} → {dias[-1]} ({len(dias)} dias, "
              f"{por_dia[dias[0]]}/dia, último {por_dia[dias[-1]]})")
        por_pag = collections.Counter(r['page_archetype'] for r in rows)
        print(f"    por página: {dict(sorted(por_pag.items()))}")


def http(pb_url, path, token=None, data=None, use_ua=False, method=None, tentativas=4):
    headers = {}
    if use_ua:
        headers['User-Agent'] = UA
    if token:
        headers['Authorization'] = token
    body = None
    if data is not None:
        headers['Content-Type'] = 'application/json'
        body = json.dumps(data).encode()
    # o filtro do PB vai na query com espaços/aspas — precisa ser escapado
    url = pb_url.rstrip('/') + urllib.parse.quote(path, safe='/?&=%')
    req = urllib.request.Request(url, data=body, headers=headers,
                                 method=method or ('POST' if body else 'GET'))
    # 2000 POSTs em sequência esbarram no rate limit do PB (429) de vez em
    # quando; sem retry isso viraria buraco silencioso no import.
    for tentativa in range(tentativas):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                raw = r.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or tentativa == tentativas - 1:
                raise
            time.sleep(2 ** tentativa)
        except urllib.error.URLError:
            if tentativa == tentativas - 1:
                raise
            time.sleep(2 ** tentativa)


def resolve_pages(pb_url, token, use_ua):
    """arquétipo → {page_id, persona_id, owner, persona}, resolvido no ambiente
    alvo. O registro inteiro da persona vem junto porque é dele que sai o bloco
    de aparência do prompt — e ele difere entre staging e prod."""
    personas = http(pb_url, '/api/collections/personas/records?perPage=200',
                    token=token, use_ua=use_ua)
    by_id = {p['id']: p for p in personas.get('items', [])}
    pages = http(pb_url, '/api/collections/pages/records?perPage=200'
                         '&fields=id,page_name,persona_id,owner,status',
                 token=token, use_ua=use_ua)
    out = {}
    for pg in pages.get('items', []):
        if pg.get('status') != 'active':
            continue
        persona = by_id.get(pg.get('persona_id'))
        arch = (persona or {}).get('archetype')
        if arch in ARCHETYPES and arch not in out:
            out[arch] = {'page_id': pg['id'], 'persona_id': pg['persona_id'],
                         'owner': pg['owner'], 'persona': persona}
    faltando = [a for a in ARCHETYPES if a not in out]
    if faltando:
        sys.exit(f'arquétipos sem página ativa no alvo: {faltando} — abortando antes de escrever')
    return out


def to_payload(record, page):
    payload = {k: v for k, v in record.items()
               if not k.startswith('_') and k != 'page_archetype'}
    payload['page_id'] = page['page_id']
    payload['owner'] = page['owner']
    if '_blocks' in record:                # vídeo: o prompt é montado aqui,
        payload['persona_id'] = page['persona_id']   # com a persona do alvo
        payload['final_prompt'] = build_final_prompt(
            {'code': record['_code'], 'fala': record.get('_fala', '')},
            record['_blocks'], page.get('persona'))
    return payload


def auth(pb_url, identity, password, use_ua):
    return http(pb_url, '/api/collections/_superusers/auth-with-password',
                data={'identity': identity, 'password': password}, use_ua=use_ua)['token']


COLLECTIONS = (
    ('generated_prompts', 'videos', f"(notes~'{IMPORT_TAG}')"),
    ('image_prompts', 'images', "(code~'IMG-C-')"),
)


def wipe(pb_url, identity, password):
    """Apaga tudo que este import criou. É o rollback — e também o que evita
    duplicata, já que nenhuma das duas coleções tem índice único."""
    use_ua = 'readclarito.com' in pb_url
    token = auth(pb_url, identity, password, use_ua)
    for collection, _, filtro in COLLECTIONS:
        n = 0
        while True:
            res = http(pb_url, f'/api/collections/{collection}/records'
                               f'?perPage=200&fields=id&filter={filtro}',
                       token=token, use_ua=use_ua)
            if not res['items']:
                break
            for it in res['items']:
                http(pb_url, f'/api/collections/{collection}/records/{it["id"]}',
                     token=token, use_ua=use_ua, method='DELETE')
                n += 1
        print(f'{collection}: apagados {n}')


def push(draft, pb_url, identity, password, limit_date=None):
    use_ua = 'readclarito.com' in pb_url
    token = auth(pb_url, identity, password, use_ua)
    print(f'auth OK em {pb_url}')
    pages = resolve_pages(pb_url, token, use_ua)
    print(f'{len(pages)} páginas resolvidas: {sorted(pages)}')

    for collection, chave, _ in COLLECTIONS:
        rows = [r for r in draft[chave]
                if not limit_date or r['production_date'] == limit_date]
        print(f'\n{collection}: {len(rows)} registros')
        criados, primeiro = 0, True
        for r in rows:
            payload = to_payload(r, pages[r['page_archetype']])
            try:
                http(pb_url, f'/api/collections/{collection}/records',
                     token=token, data=payload, use_ua=use_ua)
                criados += 1
            except urllib.error.HTTPError as e:
                msg = e.read().decode()[:300]
                print(f"  ! {r['_code']}: HTTP {e.code} {msg}")
                if primeiro:
                    sys.exit(f'primeiro POST rejeitado — abortando antes de import parcial\n{msg}')
            primeiro = False
            if criados % 100 == 0:
                print(f'  ... {criados}')
        print(f'  criados: {criados}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--build', action='store_true')
    ap.add_argument('--push', action='store_true')
    ap.add_argument('--wipe', action='store_true',
                    help='apaga o que este import criou no alvo (rollback / evita duplicata)')
    ap.add_argument('--docs', default=DEFAULT_DOCS)
    ap.add_argument('--draft', default=DEFAULT_DRAFT)
    ap.add_argument('--pb-url', default='https://staging-prompt-factory-pb.readclarito.com')
    ap.add_argument('--only-date', default=None,
                    help='escreve só um dia — use para o smoke em staging')
    args, _ = ap.parse_known_args()

    if args.build or not (args.push or args.wipe):
        draft = build_draft(args.docs)
        with open(args.draft, 'w', encoding='utf-8') as fh:
            json.dump(draft, fh, ensure_ascii=False, indent=1)
        print(f'draft escrito em {args.draft}')
        report(draft)

    if args.push or args.wipe:
        identity = os.environ.get('PB_SUPERUSER_EMAIL')
        password = os.environ.get('PB_SUPERUSER_PASSWORD')
        if not identity or not password:
            sys.exit('faltam PB_SUPERUSER_EMAIL/PB_SUPERUSER_PASSWORD no ambiente')
        if args.wipe:
            wipe(args.pb_url, identity, password)
        if args.push:
            with open(args.draft, encoding='utf-8') as fh:
                draft = json.load(fh)
            push(draft, args.pb_url, identity, password, args.only_date)


if __name__ == '__main__':
    main()
