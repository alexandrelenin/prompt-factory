#!/usr/bin/env python3
"""
patch-daughter-speaker.py — PF-3 (§3.1/§3.2): normaliza `speaker` dos cenários companion.

Query (§3.1): cenários `scenario_type='situational_character'`, `status='active'`,
`speaker != 'companion'` — em prod (12/08) eram 30 registros: 35 ativos do tipo
menos os 5 que já declaravam `speaker='companion'`.

PATCH (caso A do §3.2): `speaker='companion'`, um por um. Isso deixa o DADO
consistente com o comportamento novo do motor (que já assume companion por default
quando o campo está vazio — `resolveSpeaker`) e cobre o caminho MANUAL do
PromptGenerator, onde não há default para aplicar.

⚠️ Casos B (`status='inactive'` para cena que não é pai+filha) e C (não mexer) NÃO
são implementados aqui de propósito: dependem da revisão descrição-a-descrição com o
Alex. Para segurar um registro específico, use `--exclude <id|code>,…` — o script
imprime a descrição de cada cenário justamente para essa revisão.

Regras duras:
  • `--dry-run` é o PADRÃO. Escrever exige `--commit`.
  • Produção exige `PF3_PROD_OK=sim` (ou `PF1_PROD_OK=sim`) — ver `scripts/pf3_pb.py`.
    Host desconhecido conta como produção (fail-closed).
  • Só PATCH do campo `speaker`. Nenhum DELETE, nenhum wipe, nenhum outro campo —
    os ids `c_<id>` são compartilhados com o autopost do yesbot.
  • Grava SEMPRE (inclusive no dry-run) o log de rollback com o valor ORIGINAL de
    `speaker` de cada id — é a linha de reversão do §8 do plano.
  • Aborta se o PRIMEIRO PATCH for rejeitado.

Uso:
    set -a; . ~/.secrets/pb-superuser-staging.env; set +a
    export PB_URL=https://staging-prompt-factory-pb.readclarito.com
    python3 scripts/patch-daughter-speaker.py                 # dry-run + log de rollback
    python3 scripts/patch-daughter-speaker.py --commit        # aplica (staging)

Rollback: `docs/plans/pf3-rollback/scenarios-speaker-before-<timestamp>.json` traz
`{id, scenario_code, speaker_antes}` de cada registro tocado; reverter = PATCH de
volta ao `speaker_antes` (string vazia é valor válido num select opcional).
"""
import argparse
import datetime
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pf3_pb import (auth, banner, get_all, guard_write, req, target_url)  # noqa: E402

FILTRO = '(scenario_type="situational_character" && status="active" && speaker!="companion")'
CAMPOS = 'id,scenario_name,scenario_code,speaker,scenario_type,status,archetype,time_of_day,scenario_description'
ESPERADO = 30  # medido em prod em 12/08 — divergência é aviso, não erro


def main():
    ap = argparse.ArgumentParser(description='PF-3 — PATCH speaker=companion nos cenários companion (dry-run por padrão).')
    ap.add_argument('--commit', action='store_true', help='escreve de verdade (padrão: dry-run)')
    ap.add_argument('--exclude', default='', help='ids ou scenario_codes a NÃO tocar, separados por vírgula (casos B/C)')
    ap.add_argument('--log-dir', default=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                                                      'docs', 'plans', 'pf3-rollback'),
                    help='onde gravar o log de rollback (default: docs/plans/pf3-rollback)')
    args = ap.parse_args()

    excluir = {x.strip() for x in args.exclude.split(',') if x.strip()}

    url = target_url()
    guard_write(url, args.commit)
    banner(url, args.commit, "PATCH speaker='companion' em cenários situational_character ativos")

    token = auth(url)
    registros = get_all(token, 'scenarios', {'filter': FILTRO, 'fields': CAMPOS}, url=url)
    print(f'Cenários no filtro §3.1: {len(registros)} (esperado ~{ESPERADO})')
    if len(registros) != ESPERADO:
        print(f'  ⚠️  contagem diferente do medido em prod (12/08). Confira antes de commitar.')

    alvo, pulados = [], []
    for r in registros:
        chave_id, chave_code = r['id'], r.get('scenario_code')
        if chave_id in excluir or (chave_code and chave_code in excluir):
            pulados.append(r)
            continue
        alvo.append(r)

    # Log de rollback — gravado SEMPRE, inclusive em dry-run (é o "antes" do §8).
    os.makedirs(args.log_dir, exist_ok=True)
    ts = datetime.datetime.now().strftime('%Y%m%dT%H%M%S')
    log_path = os.path.join(args.log_dir, f'scenarios-speaker-before-{ts}.json')
    with open(log_path, 'w', encoding='utf-8') as fh:
        json.dump({
            'target': url,
            'mode': 'commit' if args.commit else 'dry-run',
            'filter': FILTRO,
            'registros': [{'id': r['id'], 'scenario_code': r.get('scenario_code'),
                           'scenario_name': r.get('scenario_name'),
                           'speaker_antes': r.get('speaker', ''),
                           'speaker_depois': 'companion'} for r in alvo],
        }, fh, ensure_ascii=False, indent=2)
    print(f'Log de rollback: {log_path}\n')

    for r in pulados:
        print(f'  SKIP  {r.get("scenario_code")} ({r["id"]}) — em --exclude')
    for r in alvo:
        desc = ' '.join((r.get('scenario_description') or '').split())
        print(f'  {"PATCH" if args.commit else "[dry]"} {r.get("scenario_code")} ({r["id"]}) '
              f'speaker: "{r.get("speaker", "")}" → "companion"')
        print(f'         {r.get("scenario_name")} | archetype={r.get("archetype") or "-"} '
              f'| time_of_day={r.get("time_of_day") or "-"}')
        print(f'         desc: {desc[:220]}{"…" if len(desc) > 220 else ""}')

    print(f'\nA patchear: {len(alvo)} | pulados: {len(pulados)}')
    if not args.commit:
        print('\n[dry-run] nada foi escrito. Revise as descrições acima com o Alex '
              '(caso B = --exclude) e rode de novo com --commit.')
        return
    if not alvo:
        print('Nada a fazer.')
        return

    feitos = []
    for n, r in enumerate(alvo, 1):
        try:
            req('PATCH', f'/api/collections/scenarios/records/{r["id"]}', token,
                body={'speaker': 'companion'}, url=url)
        except Exception as e:  # noqa: BLE001 — abortar em QUALQUER erro do primeiro PATCH
            if n == 1:
                raise SystemExit(f'ABORTADO no primeiro PATCH ({r.get("scenario_code")} / {r["id"]}): {e}\n'
                                 '  Nenhum outro registro foi tocado. Corrija a causa e rode de novo.')
            print(f'  ERRO em {r.get("scenario_code")} ({r["id"]}): {e}', file=sys.stderr)
            print(f'  Patchados até aqui: {len(feitos)} — rollback em {log_path}', file=sys.stderr)
            raise SystemExit(1)
        feitos.append(r['id'])

    print(f'\nPatchados: {len(feitos)}')

    restantes = get_all(token, 'scenarios', {'filter': FILTRO, 'fields': 'id,scenario_code'}, url=url)
    print(f'Conferência (§7): o filtro §3.1 agora devolve {len(restantes)} registros '
          f'(alvo: 0, ou só os excluídos: {len(pulados)}).')
    if restantes:
        print('  ' + ', '.join(f'{x.get("scenario_code")}({x["id"]})' for x in restantes))


if __name__ == '__main__':
    main()
