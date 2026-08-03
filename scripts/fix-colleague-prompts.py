"""
Corrige os prompts importados do colega (009) IN PLACE, por PATCH.

Invariante crítica: NENHUM id de registro muda — o codigo do autopost e
`c_<id>`, compartilhado entre JSON-legenda e JSON-videos. Por isso PATCH,
nunca wipe+repush.

4 mudancas, todas idempotentes:
  1. cabecalho  -> "# Prompt Veo3 — <Persona> | <Cena>"   (era o code do colega)
  2. persona_id -> "P0X" (persona_code da pagina)          (era o code do colega)
  3. idioma     -> "Spanish"                               (era "Español")
  4. technical  -> prefixo "Aspect ratio: 9:16. Duration: 7 seconds." injetado
  5. technical_id -> relacao para "Standard Veo3 Selfie"

Cena/roupa/fala/legenda/persona/negative ficam INTACTOS.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

PB = 'https://prompt-factory-pb.readclarito.com'
IMPORT_FILTER = "notes~'import:colega-2026-07-31'"
TECH_NAME = 'Standard Veo3 Selfie'
SCRATCH = os.environ.get("PF_SNAPSHOT_DIR", os.getcwd())


def req(method, path, token=None, body=None, params=None):
    url = f'{PB}{path}'
    if params:
        from urllib.parse import urlencode
        url += '?' + urlencode(params)
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method)
    r.add_header('Content-Type', 'application/json')
    # Cloudflare devolve 1010 para o UA padrao do urllib; o do curl passa.
    r.add_header('User-Agent', 'curl/8.5.0')
    if token:
        r.add_header('Authorization', token)
    for attempt in range(5):
        try:
            with urllib.request.urlopen(r, timeout=60) as resp:
                return json.loads(resp.read())
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < 4:
                time.sleep(2 ** attempt)
                continue
            raise RuntimeError(f'{method} {path} -> {e.code}: {e.read()[:300]}') from e
        except urllib.error.URLError:
            if attempt < 4:
                time.sleep(2 ** attempt)
                continue
            raise
    raise RuntimeError('retries esgotados')


def auth():
    env = {}
    with open(os.path.expanduser('~/.secrets/pb-superuser-prod.env')) as fh:
        for line in fh:
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                k, v = line.split('=', 1)
                env[k] = v
    out = req('POST', '/api/collections/_superusers/auth-with-password', body={
        'identity': env['PB_SUPERUSER_EMAIL'], 'password': env['PB_SUPERUSER_PASSWORD']})
    return out['token']


def get_all(token, collection, params=None):
    items, page = [], 1
    while True:
        p = dict(params or {})
        p.update({'perPage': 500, 'page': page})
        out = req('GET', f'/api/collections/{collection}/records', token, params=p)
        items += out['items']
        if page >= out['totalPages']:
            return items
        page += 1


def block(text, name):
    m = re.search(r'\*\*' + name + r':\*\*\s*\n?(.*?)(?=\n\*\*|\n---|\Z)', text, re.S)
    return m.group(1).strip() if m else ''


def scene_title(fp):
    return ' '.join(block(fp, 'cenario').split()[:6]).rstrip('.,')


def fix_prompt(fp, persona, tech_prefix):
    """Idempotente: rodar duas vezes da o mesmo resultado."""
    out = re.sub(r'^# Prompt Veo3 — .*$',
                 f"# Prompt Veo3 — {persona['persona_name']} | {scene_title(fp)}",
                 fp, count=1, flags=re.M)
    out = re.sub(r'^\*\*persona_id:\*\* .*$',
                 f"**persona_id:** {persona['persona_code']}", out, count=1, flags=re.M)
    out = re.sub(r'^\*\*idioma:\*\* .*$', '**idioma:** Spanish', out, count=1, flags=re.M)
    tech = block(out, 'technical_specifications')
    if not tech.startswith('Aspect ratio:'):
        out = out.replace(f'**technical_specifications:**\n{tech}',
                          f'**technical_specifications:**\n{tech_prefix} {tech}', 1)
    return out


def main():
    dates = [a for a in sys.argv[1:] if not a.startswith('--')]
    only_date = dates[0] if dates else None
    apply = '--apply' in sys.argv

    token = auth()
    personas = {p['id']: p for p in get_all(token, 'personas')}
    techs = get_all(token, 'technical_specs')
    std = next(t for t in techs if t['name'] == TECH_NAME)
    m = re.match(r'(Aspect ratio:[^.]*\.\s*Duration:[^.]*\.)', std['technical_text'])
    prefix = m.group(1).strip()

    flt = IMPORT_FILTER
    if only_date:
        flt += f" && production_date>='{only_date} 00:00:00' && production_date<='{only_date} 23:59:59'"
    rows = get_all(token, 'generated_prompts', {'filter': flt})
    print(f'alvo: {len(rows)} registros' + (f' (dia {only_date})' if only_date else ''))

    snap_path = os.path.join(SCRATCH, f'snapshot_before_{only_date or "all"}.json')
    if not os.path.exists(snap_path):
        with open(snap_path, 'w') as fh:
            json.dump([{'id': r['id'], 'final_prompt': r['final_prompt'],
                        'technical_id': r.get('technical_id')} for r in rows], fh)
        print(f'snapshot de rollback: {snap_path} ({len(rows)} registros)')

    changed = 0
    for i, r in enumerate(rows, 1):
        persona = personas.get(r['persona_id'])
        if not persona:
            raise RuntimeError(f'registro {r["id"]} sem persona resolvivel')
        novo = fix_prompt(r['final_prompt'], persona, prefix)
        needs = (novo != r['final_prompt']) or (r.get('technical_id') != std['id'])
        if not needs:
            continue
        changed += 1
        if apply:
            req('PATCH', f'/api/collections/generated_prompts/records/{r["id"]}', token,
                body={'final_prompt': novo, 'technical_id': std['id']})
            if i % 100 == 0:
                print(f'  ... {i}/{len(rows)}')
    print(f'{"aplicados" if apply else "seriam alterados"}: {changed}/{len(rows)}')


if __name__ == '__main__':
    main()
