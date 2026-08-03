import json, os, sys, collections, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fix_colleague_prompts import auth, req

V = {}
for line in open('all_new.json'):
    if line.strip():
        for r in json.loads(line)['items']: V[r['id']] = r

CUT = '2026-09-05'
alvo = sorted([r for r in V.values() if r['production_date'][:10] > CUT],
              key=lambda r: (r['production_date'], r['post_slot'], r['id']))
# ocupacao atual (pagina, data, slot) -- so o que NAO vai se mover
ocupado = {(r['page_id'], r['production_date'][:10], r['post_slot'])
           for r in V.values() if r['production_date'][:10] <= CUT}

SLOTS = ['08:00', '11:00', '14:00', '17:00', '20:00']
# dias futuros de agosto (hoje = 2026-08-02)
dias = [(datetime.date(2026, 8, 3) + datetime.timedelta(days=i)).isoformat() for i in range(29)]

plano = []
for i, r in enumerate(alvo):
    colocado = False
    for d_off in range(len(dias)):                      # comeca no dia alvo, anda se lotar
        dia = dias[(i + d_off) % len(dias)]
        for hh in SLOTS:
            for seq in (2, 3):                          # #1 ja esta ocupado em agosto
                slot = f'{hh}#{seq}'
                k = (r['page_id'], dia, slot)
                if k not in ocupado:
                    ocupado.add(k)
                    plano.append({'id': r['id'], 'de': r['production_date'][:10],
                                  'de_slot': r['post_slot'], 'para': dia, 'para_slot': slot,
                                  'page_id': r['page_id']})
                    colocado = True
                    break
            if colocado: break
        if colocado: break
    if not colocado: raise SystemExit(f'sem vaga para {r["id"]}')

print(f'a mover: {len(plano)}')
c = collections.Counter(p['para'] for p in plano)
print('destino por dia:', dict(sorted(c.items())))
print('colisões no plano:', len(plano) - len({(p['page_id'], p['para'], p['para_slot']) for p in plano}))
print('seq usados:', dict(collections.Counter(p['para_slot'].split("#")[1] for p in plano)))
json.dump(plano, open('plano_datas.json', 'w'))
if '--apply' not in sys.argv:
    print('\ndry-run — exemplos:')
    for p in plano[:5]: print(f"  {p['de']} {p['de_slot']}  →  {p['para']} {p['para_slot']}")
    raise SystemExit
token = auth()
for i, p in enumerate(plano, 1):
    req('PATCH', f"/api/collections/generated_prompts/records/{p['id']}", token,
        body={'production_date': f"{p['para']} 00:00:00.000Z", 'post_slot': p['para_slot']})
    if i % 20 == 0: print(f'  ... {i}/{len(plano)}')
print('aplicados:', len(plano))
