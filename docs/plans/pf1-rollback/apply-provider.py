#!/usr/bin/env python3
"""
Cadastra (ou atualiza) o provider OpenCode Zen na coleção `ai_providers` do PocketBase.

Contexto: a chave OpenAI do prompt-factory está sem crédito (`insufficient_quota`) nos DOIS
ambientes — é a mesma chave. Sem provider ativo, `getActiveProvider()` (api/server.js:75)
cai no OPENAI_FALLBACK e toda geração de IA falha com 429.

Pré-requisito: a env var apontada por `env_key_name` PRECISA existir no container do app,
senão o servidor loga "env var X not set" e volta ao fallback (api/server.js:99-103).

Uso:
    python3 docs/plans/pf1-rollback/apply-provider.py staging          # dry-run
    python3 docs/plans/pf1-rollback/apply-provider.py staging --yes    # aplica
    PF1_PROD_OK=sim python3 ... prod --yes                             # exige OK do Alex

Trocar de modelo depois é editar só o campo `model` deste registro — sem deploy, ~60s
de cache (PROVIDER_CACHE_TTL).
"""
import json
import os
import subprocess
import sys

UA = 'pf-plan/1.0'  # o WAF do Cloudflare 403a UA default de biblioteca

RECORD = {
    'name': 'OpenCode Go',
    'base_url': 'https://opencode.ai/zen/go/v1',
    # Endpoint do plano OpenCode GO (não o zen/v1 pay-per-token, que responde
    # CreditsError). Medido com o prompt real da PF-1 em 2026-08-16:
    #   mimo-v2.5-pro   → 257 tokens, ZERO de raciocínio, 3/3 CTAs na doutrina  ← escolhido
    #   deepseek-v4-pro → 1702 tokens (1455 de raciocínio), 3/3 CTAs
    #   kimi-k2.5 raciocina sem limite · kimi-k3 rejeita temperature 0.9 · qwen3.7-max 503
    # A maioria dos modelos daqui é de raciocínio (é um gateway p/ agentes de código),
    # por isso o teto do commit 51ee56f (n*200 + 2500) — o mimo cabe até sem ele.
    'model': 'mimo-v2.5-pro',
    'env_key_name': 'OPENCODE_GO_API_KEY',
    'generation_type': 'all',
    'is_active': True,
}

ENVS = {
    'staging': ('https://staging-prompt-factory-pb.readclarito.com',
                os.path.expanduser('~/.secrets/pb-superuser-staging.env')),
    'prod': ('https://prompt-factory-pb.readclarito.com',
             os.path.expanduser('~/.secrets/pb-superuser-prod.env')),
}


def curl(args, data=None):
    out = subprocess.run(['curl', '-s', '-A', UA] + args, input=data, capture_output=True)
    try:
        return json.loads(out.stdout)
    except json.JSONDecodeError:
        raise SystemExit(f'resposta não-JSON: {out.stdout[:300]!r}')


def read_env(path):
    vals = {}
    for line in open(path):
        line = line.strip()
        if line and not line.startswith('#') and '=' in line:
            k, v = line.split('=', 1)
            vals[k.replace('export ', '').strip()] = v.strip().strip('"\'')
    return vals


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ENVS:
        raise SystemExit(__doc__)
    envname = sys.argv[1]
    apply = '--yes' in sys.argv
    pb, envfile = ENVS[envname]

    if envname == 'prod' and apply and os.environ.get('PF1_PROD_OK') != 'sim':
        raise SystemExit('prod exige OK explícito do Alex: rode com PF1_PROD_OK=sim')

    creds = read_env(envfile)
    auth = curl(['-H', 'Content-Type: application/json', '-X', 'POST',
                 f'{pb}/api/collections/_superusers/auth-with-password', '--data-binary', '@-'],
                data=json.dumps({'identity': creds['PB_SUPERUSER_EMAIL'],
                                 'password': creds['PB_SUPERUSER_PASSWORD']}).encode())
    tok = auth['token']
    hdr = ['-H', 'Authorization: ' + tok]

    existing = curl(hdr + [f'{pb}/api/collections/ai_providers/records?perPage=50'])
    same = [r for r in existing.get('items', []) if r.get('base_url') == RECORD['base_url']]
    print(f"[{envname}] registros existentes: {existing.get('totalItems')} "
          f"| já com este base_url: {len(same)}")
    print('  payload:', {k: v for k, v in RECORD.items()})
    if not apply:
        print('  (dry-run — nada foi escrito)')
        return

    body = json.dumps(RECORD).encode()
    if same:  # nunca duplica: atualiza in place
        rid = same[0]['id']
        res = curl(hdr + ['-X', 'PATCH', '-H', 'Content-Type: application/json',
                          f'{pb}/api/collections/ai_providers/records/{rid}', '--data-binary', '@-'],
                   data=body)
        print('  PATCH em', rid)
    else:
        res = curl(hdr + ['-X', 'POST', '-H', 'Content-Type: application/json',
                          f'{pb}/api/collections/ai_providers/records', '--data-binary', '@-'],
                   data=body)
        print('  criado', res.get('id'))
    if 'id' not in res:
        raise SystemExit(f'falhou: {res}')

    # pós-check: relê e confere que o filtro do servidor acharia este registro
    check = curl(hdr + [f"{pb}/api/collections/ai_providers/records"
                        f"?filter=(is_active=true%26%26(generation_type='captions'||generation_type='all'))"])
    hit = check.get('items', [])
    print('  filtro do servidor (captions) encontra:',
          [(r['name'], r['model'], r['env_key_name']) for r in hit])
    if not hit:
        raise SystemExit('registro criado mas o filtro não acha — investigar antes de seguir')


if __name__ == '__main__':
    main()
