#!/usr/bin/env python3
"""
seed-fam-staging.py — semeia em STAGING os 33 cenários FAM-* lidos de produção.

Existe porque o catálogo de staging divergiu do de prod: staging não tem nenhum
FAM-*, então o caminho companion (filha E mãe) da PF-3C não tem cena que o
exercite. Só de laboratório — recusa qualquer alvo que não seja staging.

Idempotente por `scenario_code`: re-run não duplica.
Grava log dos ids criados (rollback = PATCH status='inactive' neles, nunca DELETE).

O SNAPSHOT (`docs/plans/PF3C-prod-fam-snapshot.json`, padrão) foi lido de produção em
2026-08-17 com autorização explícita do Alex — SOMENTE leitura, nada foi escrito lá.
Para regerar (a autorização é por vez, não vale para sempre — ver commit 176c009):

    set -a; . ~/.secrets/pb-superuser-prod.env; set +a
    export PB_URL=https://prompt-factory-pb.readclarito.com
    TOKEN=$(curl -s -X POST "$PB_URL/api/collections/_superusers/auth-with-password" \
      -H 'Content-Type: application/json' \
      -d "{\"identity\":\"$PB_SUPERUSER_EMAIL\",\"password\":\"$PB_SUPERUSER_PASSWORD\"}" \
      | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
    curl -s -G "$PB_URL/api/collections/scenarios/records" \
      --data-urlencode 'filter=scenario_code~"FAM-"' --data-urlencode 'perPage=200' \
      -H "Authorization: $TOKEN" -o docs/plans/PF3C-prod-fam-snapshot.json

Uso:
    set -a; . ~/.secrets/pb-superuser-staging.env; set +a
    export PB_URL=https://staging-prompt-factory-pb.readclarito.com
    python3 scripts/seed-fam-staging.py            # dry-run
    python3 scripts/seed-fam-staging.py --commit
"""
import datetime
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP_PADRAO = os.path.join(REPO, 'docs/plans/PF3C-prod-fam-snapshot.json')
CAMPOS = ('scenario_code', 'scenario_name', 'scenario_description', 'scenario_type',
          'speaker', 'status', 'archetype', 'time_of_day', 'environment_type',
          'visual_mood', 'categoria_variedade', 'legacy_id')


def req(method, path, token, url, body=None, params=None):
    full = url + path + (('?' + urllib.parse.urlencode(params)) if params else '')
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(full, data=data, method=method)
    r.add_header('Content-Type', 'application/json')
    # UA de navegador: Cloudflare bloqueia Python-urllib com 1010/403.
    r.add_header('User-Agent', 'Mozilla/5.0 (X11; Linux x86_64) seed-fam-staging/1.0')
    if token:
        r.add_header('Authorization', token)
    try:
        with urllib.request.urlopen(r, timeout=60) as resp:
            raw = resp.read().decode()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raise SystemExit(f'{method} {path} → HTTP {e.code}: {e.read().decode()[:400]}')


def main():
    url = (os.environ.get('PB_URL') or '').strip().rstrip('/')
    host = urllib.parse.urlparse(url).hostname or ''
    if not host.startswith('staging-'):
        raise SystemExit(f'BLOQUEADO: alvo {host!r} não é staging. Este script é só de laboratório.')

    commit = '--commit' in sys.argv
    snap = SNAP_PADRAO
    if '--snapshot' in sys.argv:
        snap = sys.argv[sys.argv.index('--snapshot') + 1]
    print(f'Alvo: {url}  (staging)')
    print(f'Ação: INSERT dos 33 FAM-* lidos de produção (snapshot local)')
    print('[dry-run] nada será escrito' if not commit else '[COMMIT] escrevendo')
    print('-' * 72)

    origem = json.load(open(snap, encoding='utf-8'))['items']
    print(f'Snapshot: {snap}')
    print(f'No snapshot: {len(origem)} cenários\n')

    token = req('POST', '/api/collections/_superusers/auth-with-password', None, url, body={
        'identity': os.environ['PB_SUPERUSER_EMAIL'],
        'password': os.environ['PB_SUPERUSER_PASSWORD'],
    })['token']

    # Já existentes no alvo (idempotência por scenario_code).
    existentes, page = {}, 1
    while True:
        d = req('GET', '/api/collections/scenarios/records', token, url,
                params={'perPage': 500, 'page': page, 'fields': 'id,scenario_code'})
        for r in d['items']:
            existentes[r.get('scenario_code')] = r['id']
        if page >= d['totalPages']:
            break
        page += 1
    print(f'scenarios no alvo: {len(existentes)}\n')

    novos = [r for r in origem if r.get('scenario_code') not in existentes]
    pulados = [r for r in origem if r.get('scenario_code') in existentes]
    for r in pulados:
        print(f'  SKIP  {r["scenario_code"]} — já existe ({existentes[r["scenario_code"]]})')
    for r in novos:
        print(f'  {"INSERT" if commit else "[dry]"} {r["scenario_code"]:<12} '
              f'{r.get("archetype",""):<12} speaker={r.get("speaker",""):<10} '
              f'{r.get("scenario_name","")[:40]}')

    print(f'\nA inserir: {len(novos)} | já existentes: {len(pulados)}')
    if not commit:
        print('\n[dry-run] nada foi escrito. Rode de novo com --commit.')
        return
    if not novos:
        print('Nada a fazer.')
        return

    criados = []
    for r in novos:
        corpo = {c: r.get(c, '') for c in CAMPOS}
        rec = req('POST', '/api/collections/scenarios/records', token, url, body=corpo)
        criados.append({'id': rec['id'], 'scenario_code': r['scenario_code']})

    ts = datetime.datetime.now().strftime('%Y%m%dT%H%M%S')
    log_dir = os.path.join(os.getcwd(), 'docs/plans/pf3-rollback')
    os.makedirs(log_dir, exist_ok=True)
    log_path = os.path.join(log_dir, f'staging-fam-seeded-{ts}.json')
    with open(log_path, 'w', encoding='utf-8') as fh:
        json.dump({'target': url, 'origem': 'produção (leitura autorizada 17/08)',
                   'rollback': "PATCH status='inactive' nestes ids — NUNCA DELETE",
                   'criados': criados}, fh, ensure_ascii=False, indent=2)
    print(f'\nCriados: {len(criados)}')
    print(f'Log de rollback: {log_path}')


if __name__ == '__main__':
    main()
