import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fix_colleague_prompts import auth, req

token = auth()
fixes = json.load(open('img_fix.json'))
cur = {r['id']: r for r in json.load(open('img_imp.json'))['items']}
snap = 'snapshot_images_before.json'
if not os.path.exists(snap):
    json.dump([{'id': r['id'], 'prompt': r['prompt'], 'title': r['title'],
                'persona_code': r['persona_code'], 'spec_id': r.get('spec_id')}
               for r in cur.values()], open(snap, 'w'))
    print('snapshot:', snap, len(cur), 'registros')
if '--apply' not in sys.argv:
    print('dry-run: seriam alterados', len(fixes)); raise SystemExit
for i, f in enumerate(fixes, 1):
    req('PATCH', f"/api/collections/image_prompts/records/{f['id']}", token, body={
        'prompt': f['prompt'], 'title': f['title'], 'spec_id': f['spec_id'], 'persona_code': ''})
    if i % 100 == 0: print(f'  ... {i}/{len(fixes)}')
print('aplicados:', len(fixes))
