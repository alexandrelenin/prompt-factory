import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fix_colleague_prompts import auth, req, get_all

token = auth()
existing = get_all(token, 'speeches', {'fields': 'speech_text,speech_code'})
have = {(r['speech_text'] or '').strip() for r in existing}
codes = {r['speech_code'] for r in existing}
falas = json.load(open('falas_fe.json'))
novos = [f for f in falas if f.strip() not in have]
print(f'existentes no PB: {len(existing)} | falas de fé: {len(falas)} | inéditas: {len(novos)}')

owner = get_all(token, 'speeches', {'perPage': 1})[0]['owner']
KW = re.compile(r"Comenta\s+'([^']+)'|Escribe\s+'([^']+)'|Déjame tu\s+'([^']+)'", re.I)
if '--apply' not in sys.argv:
    print('dry-run'); raise SystemExit
n = 0
for i, f in enumerate(novos, 1):
    code = f'WK-FE-{i:03d}'
    if code in codes: continue
    req('POST', '/api/collections/speeches/records', token, body={
        'speech_code': code,
        'speech_text': f,
        'language': 'Spanish',
        # categoria NOVA: nenhum posting_slot de video pede 'fé', entao o motor
        # de video NAO as seleciona. Os image_slots tem emotion_categories vazio
        # (= sem filtro), entao as imagens as usam. Isolamento por construcao.
        'emotion_category': 'fé',
        'engagement_goal': 'comentário',
        'intensity_level': 2,
        'target_audience': 'Mujeres 40+',
        'status': 'active',
        'owner': owner,
        'cta_type': 'opiniao_direta' if KW.search(f) else 'experiencia',
        'legacy_id': f'weuker-fe-{i:03d}',
    })
    n += 1
    if n % 100 == 0: print(f'  ... {n}/{len(novos)}')
print('inseridas:', n)
