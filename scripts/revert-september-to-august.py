import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fix_colleague_prompts import auth, req

plano = json.load(open('plano_datas.json'))
print('a reverter:', len(plano))
if '--apply' not in sys.argv:
    for p in plano[:3]: print(f"  {p['para']} {p['para_slot']}  →  {p['de']} {p['de_slot']}")
    raise SystemExit
token = auth()
for i, p in enumerate(plano, 1):
    req('PATCH', f"/api/collections/generated_prompts/records/{p['id']}", token,
        body={'production_date': f"{p['de']} 00:00:00.000Z", 'post_slot': p['de_slot']})
    if i % 20 == 0: print(f'  ... {i}/{len(plano)}')
print('revertidos:', len(plano))
