#!/usr/bin/env python3
"""
measure-variety.py — mede a variedade do catálogo vs. da saída gerada (read-only).

Reproduz a revisão de 2026-07-17 (memória `prompt-catalog-variety-gaps`) para
acompanhar se os gaps se fecham. Dois lados:
  - SUPPLY (catálogo): o que existe pra sortear — scenarios/outfits.
  - DEMAND (saída):    o que de fato saiu — os generated_prompts, unidos por
                       scenario_id/outfit_id ao catálogo.

Mesma realidade de rede do import (ver scripts/import-scenarios.py):
  - PB de prod é Cloudflare-proxied → cliente não-browser leva erro 1010.
    Rode NO contabo batendo direto no container (--pb-url http://10.0.1.8:8080),
    ou aponte pra URL pública que o User-Agent de browser é aplicado sozinho.
  - Creds só existem no contabo (env do container Express). --creds-from-container
    lê PB_REVIEWER_EMAIL/PASSWORD in-process (nunca passam por args/logs).

Uso (no contabo):
  python3 scripts/measure-variety.py \
      --pb-url http://10.0.1.8:8080 \
      --creds-from-container marv90lu59ix8894wbjzqaqe
"""
import argparse, json, subprocess, sys, urllib.request, urllib.parse, re
from collections import Counter

UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')
FAM_RE = re.compile(
    r'\b(daughter|son|mother|grandchild|grandfather|grandson|granddaughter|'
    r'hij[ao]|madre|niet[ao]|abuelo|filh[ao]|m[ãa]e|neto)\b', re.I)


def creds_from_container(substr):
    cid = subprocess.check_output(
        f"docker ps --format '{{{{.Names}}}}' | grep {substr} | head -1",
        shell=True, text=True).strip()
    if not cid:
        sys.exit(f'container "{substr}" não encontrado')
    env = {}
    for kv in json.loads(subprocess.check_output(
            f"docker inspect {cid} --format '{{{{json .Config.Env}}}}'",
            shell=True, text=True)):
        if '=' in kv:
            k, v = kv.split('=', 1); env[k] = v
    return env.get('PB_REVIEWER_EMAIL'), env.get('PB_REVIEWER_PASSWORD')


def make_client(pb_url, identity, password, use_ua):
    def http(path, token=None, data=None):
        h = {}
        if use_ua:
            h['User-Agent'] = UA
        if token:
            h['Authorization'] = token
        body = None
        if data is not None:
            h['Content-Type'] = 'application/json'; body = json.dumps(data).encode()
        req = urllib.request.Request(pb_url.rstrip('/') + path, data=body,
                                     headers=h, method='POST' if body else 'GET')
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())
    tok = http('/api/collections/users/auth-with-password',
               data={'identity': identity, 'password': password})['token']

    def allrecs(col, fields):
        out, page = [], 1
        while True:
            r = http(f'/api/collections/{col}/records?perPage=500&page={page}'
                     f'&fields={urllib.parse.quote(fields)}', token=tok)
            out += r['items']
            if page >= r['totalPages']:
                break
            page += 1
        return out
    return allrecs


def pct(n, d):
    return f'{100*n/d:.1f}%' if d else '-'


def report(SC, OF, GP):
    scById = {s['id']: s for s in SC}
    ofById = {o['id']: o for o in OF}
    line = '=' * 64

    print(line); print('CATALOG / SUPPLY'); print(line)
    print(f"scenarios total: {len(SC)} | active: {sum(1 for s in SC if s['status']=='active')}")
    st = Counter(s.get('scenario_type') or '(vazio)' for s in SC)
    print('scenario_type (todos):', dict(st))
    print('  situational_character:', st.get('situational_character', 0))
    spk = Counter(s.get('speaker') or '(vazio)' for s in SC)
    print('speaker (todos):', dict(spk))
    print('scenarios SEM scenario_type:', st.get('(vazio)', 0))
    print('\noutfits total:', len(OF))
    dc = Counter(o.get('dress_code') or '(vazio)' for o in OF)
    print('dress_code:', dict(dc))
    print('  black-tie:', dc.get('black-tie', 0), '| sem dress_code:', dc.get('(vazio)', 0))

    print('\n' + line); print(f'GENERATED OUTPUT / DEMAND ({len(GP)} prompts)'); print(line)
    gst = Counter()
    for g in GP:
        s = scById.get(g.get('scenario_id'))
        gst[(s.get('scenario_type') or '(vazio)') if s else '(scenario ausente)'] += 1
    print('scenario_type dos prompts gerados:')
    for k, v in gst.most_common():
        print(f'  {k:24} {v:5}  {pct(v, len(GP))}')

    sit = sum(1 for g in GP if scById.get(g.get('scenario_id'), {}).get('scenario_type') == 'situational_character')
    comp_spk = sum(1 for g in GP if scById.get(g.get('scenario_id'), {}).get('speaker') == 'companion')
    comp_render = sum(1 for g in GP if 'fala (companion)' in (g.get('final_prompt') or '')
                      or '**companion:**' in (g.get('final_prompt') or ''))
    fam_text = sum(1 for g in GP if FAM_RE.search(g.get('final_prompt') or ''))
    print('\n+PESSOAS nos gerados (sinal estrutural é o confiável; texto é ruidoso — captions):')
    print(f'  usam cenário situational_character: {sit}  {pct(sit, len(GP))}')
    print(f'  usam cenário speaker=companion:     {comp_spk}  {pct(comp_spk, len(GP))}')
    print(f'  final_prompt com bloco companion:   {comp_render}  {pct(comp_render, len(GP))}')
    print(f'  final_prompt com termo de família:  {fam_text}  {pct(fam_text, len(GP))}  (ruidoso: caption em espanhol)')

    used = Counter(g.get('scenario_id') for g in GP if g.get('scenario_id'))
    print(f'\nvariedade de cenário: {len(used)} distintos usados / {len(SC)} no catálogo')
    print(f'  top-8 = {pct(sum(v for _, v in used.most_common(8)), len(GP))} dos prompts')
    print(f'  cenários nunca usados: {sum(1 for s in SC if s["id"] not in used)} / {len(SC)}')

    gdc = Counter()
    for g in GP:
        o = ofById.get(g.get('outfit_id'))
        gdc[(o.get('dress_code') or '(vazio)') if o else '(outfit ausente)'] += 1
    print('\nformalidade dos prompts gerados (via outfit):')
    for k, v in gdc.most_common():
        print(f'  {k:20} {v:5}  {pct(v, len(GP))}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pb-url', default='https://prompt-factory-pb.readclarito.com')
    ap.add_argument('--creds-from-container', default=None)
    ap.add_argument('--identity', default=None)
    ap.add_argument('--password', default=None)
    ap.add_argument('--ua', action='store_true', help='forçar User-Agent de browser (vs Cloudflare)')
    args = ap.parse_args()

    identity, password = args.identity, args.password
    if args.creds_from_container:
        identity, password = creds_from_container(args.creds_from_container)
    if not identity or not password:
        sys.exit('faltam creds: use --creds-from-container ou --identity/--password')
    use_ua = args.ua or ('readclarito.com' in args.pb_url)

    allrecs = make_client(args.pb_url, identity, password, use_ua)
    SC = allrecs('scenarios', 'id,scenario_type,speaker,archetype,status')
    OF = allrecs('outfits', 'id,dress_code,status')
    GP = allrecs('generated_prompts', 'id,scenario_id,outfit_id,final_prompt,status')
    report(SC, OF, GP)


if __name__ == '__main__':
    main()
