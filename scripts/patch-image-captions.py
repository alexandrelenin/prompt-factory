import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, '/home/alex/projects/prompt-factory/scripts')
from colleague_import.captions import caption_from_fala
from fix_colleague_prompts import auth, req

fixes = json.load(open('img_caption_fix.json'))
falas = {r['speech_code']: r['speech_text'] for r in json.load(open('falas_pb.json'))['items']}
cur = {r['id']: r for r in json.load(open('img_new.json'))['items']}

for i, f in enumerate(fixes):
    slot = (cur[f['id']].get('production_date') or '')[:10]  # so p/ variar o pool de CTA
    f['caption'] = caption_from_fala(falas[f['speech_code']], i, None)

snap = 'snapshot_captions_before.json'
if not os.path.exists(snap):
    json.dump([{'id': r['id'], 'caption': r.get('caption'), 'image_kind': r.get('image_kind'),
                'prompt': r['prompt'], 'title': r.get('title')} for r in cur.values()],
              open(snap, 'w'), ensure_ascii=False)
    print('snapshot:', snap)

caps = [f['caption'] for f in fixes]
print(f'legendas distintas: {len(set(caps))}/{len(caps)}')
print(f"quote: {sum(1 for f in fixes if f['image_kind']=='quote')}")
print('\n--- EXEMPLO DE LEGENDA NOVA ---')
print(fixes[0]['caption'][:300])
if '--apply' not in sys.argv:
    raise SystemExit
token = auth()
for i, f in enumerate(fixes, 1):
    req('PATCH', f"/api/collections/image_prompts/records/{f['id']}", token, body={
        'prompt': f['prompt'], 'caption': f['caption'],
        'image_kind': f['image_kind'], 'title': f['title']})
    if i % 100 == 0: print(f'  ... {i}/{len(fixes)}')
print('aplicados:', len(fixes))
