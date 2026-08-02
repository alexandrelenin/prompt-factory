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

Plano: docs/plans/009-import-prompts-colega.plan.md
"""
import argparse
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from colleague_import.builder import IMPORT_TAG, build_image_record, build_video_record
from colleague_import.parser import parse_all
from colleague_import.scheduler import schedule_images, schedule_videos
from colleague_import.slicer import blocks_from_spans, slice_video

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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--build', action='store_true')
    ap.add_argument('--push', action='store_true')
    ap.add_argument('--docs', default=DEFAULT_DOCS)
    ap.add_argument('--draft', default=DEFAULT_DRAFT)
    args, _ = ap.parse_known_args()

    if args.build or not args.push:
        draft = build_draft(args.docs)
        with open(args.draft, 'w', encoding='utf-8') as fh:
            json.dump(draft, fh, ensure_ascii=False, indent=1)
        print(f'draft escrito em {args.draft}')
        report(draft)


if __name__ == '__main__':
    main()
