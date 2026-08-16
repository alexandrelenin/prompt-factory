#!/usr/bin/env python3
"""
PF-1 — aplica a doutrina de CTA nos registros ai_prompts ('captions' e 'speeches').

Extrai o texto das constantes CAPTIONS_FACTORY / SPEECHES_FACTORY de api/server.js
(fonte única — nada é digitado à mão) e faz PATCH in place em `content` E
`default_content` do MESMO texto, como exige o parecer da revisão.

Uso:
    python3 docs/plans/pf1-rollback/apply-ai-prompts.py staging
    python3 docs/plans/pf1-rollback/apply-ai-prompts.py prod --yes   # exige OK do Alex

Sem --yes o script só mostra o diff (dry-run). NUNCA usa POST/delete: só PATCH.
"""
import json
import os
import re
import subprocess
import sys

ENVS = {
    'staging': {
        'pb': 'https://staging-prompt-factory-pb.readclarito.com',
        'env': os.path.expanduser('~/.secrets/pb-superuser-staging.env'),
        'ids': {'captions': 'tuqmssgmvujp6jo', 'speeches': 'hd6mw891f8nznoj'},
    },
    'prod': {
        'pb': 'https://prompt-factory-pb.readclarito.com',
        'env': os.path.expanduser('~/.secrets/pb-superuser-prod.env'),
        'ids': {'captions': '5lnfnjku2sc2a6b', 'speeches': 'wsgob7wdmjii9an'},
    },
}
CONSTS = {'captions': 'CAPTIONS_FACTORY', 'speeches': 'SPEECHES_FACTORY'}
UA = 'pf-plan/1.0'  # obrigatório: o WAF do Cloudflare 403a UA default de biblioteca


def const(name):
    src = open('api/server.js', encoding='utf-8').read()
    m = re.search(r'const %s = `(.*?)`\n' % name, src, re.S)
    if not m:
        raise SystemExit(f'constante {name} não encontrada em api/server.js')
    return m.group(1)


def curl(args, data=None):
    out = subprocess.run(['curl', '-s', '-A', UA] + args,
                         input=data, capture_output=True)
    return json.loads(out.stdout)


def read_env(path):
    vals = {}
    with open(path) as fh:
        for line in fh:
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
    cfg = ENVS[envname]

    if envname == 'prod' and apply and os.environ.get('PF1_PROD_OK') != 'sim':
        raise SystemExit('prod exige OK explícito do Alex: rode com PF1_PROD_OK=sim')

    tok = None
    if apply:
        creds = read_env(cfg['env'])
        auth = curl(['-H', 'Content-Type: application/json', '-X', 'POST',
                     f"{cfg['pb']}/api/collections/_superusers/auth-with-password",
                     '--data-binary', '@-'],
                    data=json.dumps({'identity': creds['PB_SUPERUSER_EMAIL'],
                                     'password': creds['PB_SUPERUSER_PASSWORD']}).encode())
        tok = auth['token']

    for key, rid in cfg['ids'].items():
        code = const(CONSTS[key])
        rec = curl([f"{cfg['pb']}/api/collections/ai_prompts/records/{rid}"])
        print(f"\n[{envname}/{key}] id={rid}")
        print(f"  antes:  content={len(rec.get('content',''))}b "
              f"default_content={len(rec.get('default_content',''))}b")
        print(f"  código: {len(code)}b  (já igual: "
              f"{rec.get('content') == code and rec.get('default_content') == code})")
        if not apply:
            continue
        body = json.dumps({'content': code, 'default_content': code}).encode()
        res = curl(['-X', 'PATCH', '-H', 'Content-Type: application/json',
                    '-H', 'Authorization: ' + tok,
                    f"{cfg['pb']}/api/collections/ai_prompts/records/{rid}",
                    '--data-binary', '@-'], data=body)
        if res.get('key') != key:
            raise SystemExit(f'PATCH falhou: {res}')
        # pós-check byte a byte, relendo do servidor (exigência do parecer)
        rec2 = curl([f"{cfg['pb']}/api/collections/ai_prompts/records/{rid}"])
        ok = rec2['content'] == code and rec2['default_content'] == code
        print(f"  depois: content==código={rec2['content'] == code} "
              f"default_content==código={rec2['default_content'] == code}")
        if not ok:
            raise SystemExit('divergência após PATCH — investigar antes de seguir')

    if apply and envname:
        cap = curl([f"{cfg['pb']}/api/collections/ai_prompts/records/{cfg['ids']['captions']}"])
        marcas = ['UNA SOLA acción → COMENTAR', 'BAJO ESFUERZO', 'PROHIBIDO', 'PRECEDENCIA']
        print('\ndoutrina presente em captions:', all(x in cap['content'] for x in marcas))


if __name__ == '__main__':
    main()
