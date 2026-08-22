"""Junta o resultado medido no yesbot com a legenda gerada no prompt-factory.

A chave e o `code` (`c_<id>`, o id do registro no PocketBase) — nunca a ordem da fila.
Ver memoria `autopost-code-is-pb-record-id`.

Regra que nao pode ser quebrada: a coluna `caption` do relatorio e a legenda **publicada**
(vinda de `yb_autopost_items.caption`). O que o PocketBase tem hoje entra como `caption_pb`,
ao lado — o registro do PB pode ter sido editado depois da publicacao, e medir forma por ele
seria medir texto que nunca foi ao ar.
"""
from typing import Any

# Campos do lado do PocketBase que enriquecem a linha sem competir com o que foi publicado.
CAMPOS_PB = ('persona', 'persona_id', 'speech_id', 'scenario_id', 'outfit_id', 'production_date')


def juntar(posts: list[dict[str, Any]], legendas: list[dict[str, Any]]) -> list[dict[str, Any]]:
    por_code = {l['code']: l for l in legendas if l.get('code')}
    saida = []
    for p in posts:
        l = por_code.get(p.get('code') or '')
        linha = {**p}
        # A publicada vence. So quando ela falta (post antigo, sem caption gravada) o relatorio
        # cai para a do PocketBase — melhor uma legenda provavel do que uma linha vazia, desde
        # que a origem fique visivel em `caption_pb`.
        linha['caption'] = p.get('caption') or (l.get('caption') if l else None)
        linha['caption_pb'] = l.get('caption') if l else None
        for campo in CAMPOS_PB:
            if l and campo in l:
                linha[campo] = l[campo]
        saida.append(linha)
    return saida


# ─── CLI ──────────────────────────────────────────────────────────────────────
#
# Enriquece o TSV do extrator com o lado do PocketBase (persona, fala, cenario), casando
# por `code`. Uso:  python3 scripts/lead_report/join.py <arquivo.tsv> [-o saida.tsv]
#
# O PocketBase de producao so responde com User-Agent explicito — sem ele o Cloudflare
# devolve 403/1010. Ver memoria `pb-superuser-access`.

PB_URL = 'https://prompt-factory-pb.readclarito.com'
UA = 'prompt-factory-lead-report/1.0'


def _pb_token(email: str, senha: str) -> str:
    import json
    import urllib.request
    req = urllib.request.Request(
        f'{PB_URL}/api/collections/_superusers/auth-with-password',
        data=json.dumps({'identity': email, 'password': senha}).encode(),
        headers={'Content-Type': 'application/json', 'User-Agent': UA},
    )
    with urllib.request.urlopen(req) as r:
        return json.load(r)['token']


def _pb_legendas(token: str) -> list[dict[str, Any]]:
    import json
    import urllib.request
    saida, pagina = [], 1
    while True:
        url = (f'{PB_URL}/api/collections/generated_prompts/records'
               f'?perPage=500&page={pagina}&fields=id,caption,persona_id,speech_id,scenario_id,'
               f'outfit_id,production_date')
        req = urllib.request.Request(url, headers={'Authorization': token, 'User-Agent': UA})
        with urllib.request.urlopen(req) as r:
            d = json.load(r)
        for it in d.get('items', []):
            saida.append({
                'code': f"c_{it['id']}",
                'caption': it.get('caption'),
                'persona_id': it.get('persona_id'),
                'speech_id': it.get('speech_id'),
                'scenario_id': it.get('scenario_id'),
                'outfit_id': it.get('outfit_id'),
                'production_date': it.get('production_date'),
            })
        if pagina >= d.get('totalPages', 1):
            return saida
        pagina += 1


def _main() -> None:
    import argparse
    import csv
    import os
    import sys
    ap = argparse.ArgumentParser(description='junta o TSV do extrator com o PocketBase, por code')
    ap.add_argument('tsv')
    ap.add_argument('-o', '--saida', default='-')
    args = ap.parse_args()

    with open(args.tsv, encoding='utf-8') as f:
        posts = list(csv.DictReader(f, delimiter='\t'))

    email = os.environ.get('PB_SUPERUSER_EMAIL')
    senha = os.environ.get('PB_SUPERUSER_PASSWORD')
    if not email or not senha:
        sys.exit('defina PB_SUPERUSER_EMAIL/PB_SUPERUSER_PASSWORD '
                 '(set -a; . ~/.secrets/pb-superuser-prod.env; set +a)')

    legendas = _pb_legendas(_pb_token(email, senha))
    linhas = juntar(posts, legendas)
    if not linhas:
        sys.exit('nenhuma linha — o TSV de entrada esta vazio?')

    campos = list(dict.fromkeys([c for l in linhas for c in l]))
    out = sys.stdout if args.saida == '-' else open(args.saida, 'w', encoding='utf-8', newline='')
    w = csv.DictWriter(out, fieldnames=campos, delimiter='\t', extrasaction='ignore')
    w.writeheader()
    w.writerows(linhas)
    if out is not sys.stdout:
        out.close()
        print(f'{len(linhas)} linhas -> {args.saida}', file=sys.stderr)


if __name__ == '__main__':
    _main()
