#!/usr/bin/env python3
"""
patch-family-moment.py — PF-3B (§5): re-tipa os 33 `FAM-*` e corrige os 2 mal-tipados.

CONTEXTO (o defeito que isto conserta):
O mapa fixo scenario_type→camera_type manda TODO `situational_character` para a
única spec companion ativa, a `Daughter Selfie`, cujo texto diz que a FILHA é a
única voz e que o pai NÃO fala. Mas os 33 cenários `FAM-*` descrevem o contrário —
o PAI fala ("He turns to the camera… and speaks about…") — e metade deles exige as
DUAS mãos ("guides his young son's fingers onto the frets"), o que a spec padrão
proíbe. Eles não são cena de acompanhante-que-fala: são o formato `family_moment`.

DOIS GRUPOS (§5 do plano):
  Grupo 1 — os 33: scenario_code começa com "FAM-", scenario_type='situational_character',
            status='active'  →  scenario_type='family_moment'.
            Nos que têm speaker='companion' (os 5: neto pequeno, filha adolescente e
            3× mãe idosa), o `speaker` também é ZERADO: o familiar não fala mais.
            speaker='' faz resolveSpeaker devolver 'main' — o certo para o formato.
            Os que já têm speaker='main' explícito ficam como estão (também é 'main').
  Grupo 2 — os 2 mal-tipados: BOM-S6 (Community BBQ) e WKS035 (Sushi Bar Counter) são
            o protagonista SOZINHO falando à câmera, sem acompanhante nenhum
            →  scenario_type='solo' e speaker=''.

ORDEM DE ROLLOUT — a spec `Family Moment Selfie` tem que existir e estar ATIVA
ANTES deste script. Invertido, os 33 caem no fallback `standard`: degrada, não
quebra, mas é justamente o comportamento que a PF-3B existe para evitar. O script
CONFERE isso e avisa alto (não bloqueia — o dry-run tem que rodar em qualquer ordem).

Regras duras:
  • `--dry-run` é o PADRÃO. Escrever exige `--commit`.
  • Produção exige `PF3_PROD_OK=sim` (ou `PF1_PROD_OK=sim`) — ver `scripts/pf3_pb.py`.
    Host desconhecido conta como produção (fail-closed).
  • Só PATCH de `scenario_type` e `speaker`. Nenhum DELETE, nenhum wipe, nenhum
    outro campo — os ids `c_<id>` são compartilhados com o autopost do yesbot.
  • Grava SEMPRE (inclusive no dry-run) o log de rollback com `scenario_type` e
    `speaker` ORIGINAIS de cada id, em `docs/plans/pf3b-rollback/`.
  • Aborta se o PRIMEIRO PATCH for rejeitado.
  • Idempotente: quem já está no valor-alvo é pulado.

Uso:
    set -a; . ~/.secrets/pb-superuser-staging.env; set +a
    export PB_URL=https://staging-prompt-factory-pb.readclarito.com
    python3 scripts/patch-family-moment.py                # dry-run + log de rollback
    python3 scripts/patch-family-moment.py --commit       # aplica (staging)

Rollback: `docs/plans/pf3b-rollback/scenarios-family-before-<timestamp>.json` traz
`{id, scenario_code, scenario_type_antes, speaker_antes}` de cada registro tocado;
reverter = PATCH de volta aos valores `_antes` (string vazia é válida num select
opcional). NUNCA reverter por DELETE.
"""
import argparse
import datetime
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pf3_pb import (auth, banner, get_all, guard_write, req, target_url)  # noqa: E402

PREFIXO_FAM = 'FAM-'
MAL_TIPADOS = ('BOM-S6', 'WKS035')
FILTRO = '(scenario_type="situational_character" && status="active")'
CAMPOS = ('id,scenario_name,scenario_code,speaker,scenario_type,status,archetype,'
          'time_of_day,scenario_description')

ESPERADO_FAM = 33   # medido em prod em 17/08 — divergência é aviso, não erro
ESPERADO_MAL = 2


def require_enum_value(token, collection, field, value, url=None):
    """Aborta se o SelectField não tem o valor — senão todo PATCH falharia."""
    out = req('GET', f'/api/collections/{collection}', token, url=url)
    campos = out.get('fields', out.get('schema', []))
    alvo = next((f for f in campos if f['name'] == field), None)
    if alvo is None:
        raise SystemExit(f'ABORTADO: `{collection}` não tem o campo `{field}` neste ambiente.')
    if value not in (alvo.get('values') or []):
        raise SystemExit(
            f'ABORTADO: `{collection}.{field}` não aceita "{value}" neste ambiente.\n'
            f'  values atuais: {alvo.get("values")}\n'
            '  A migration `1700000018_family_moment.js` ainda não foi aplicada aqui\n'
            '  (ela roda no boot do container do PocketBase — deploy primeiro).')


def checa_spec_family(token, url=None):
    """Aviso (não bloqueia): a spec tem que estar ATIVA antes do PATCH."""
    specs = get_all(token, 'technical_specs',
                    {'filter': 'camera_type="family"', 'fields': 'id,name,status'}, url=url)
    ativas = [s for s in specs if s.get('status') == 'active']
    if ativas:
        print(f'Spec family ativa: "{ativas[0]["name"]}" ({ativas[0]["id"]}) ✅')
    elif specs:
        print(f'⚠️  ATENÇÃO: existe spec camera_type="family" mas NENHUMA ativa '
              f'({", ".join(s["name"] + "=" + str(s.get("status")) for s in specs)}).\n'
              '    Enquanto ela não estiver ativa, os 33 cenários caem no fallback `standard`.')
    else:
        print('⚠️  ATENÇÃO: NÃO existe technical_specs com camera_type="family" neste ambiente.\n'
              '    A ordem de rollout do §4 é: migration/spec ATIVA primeiro, PATCH depois.\n'
              '    Rodando assim, os 33 cenários caem no fallback `standard` (degrada, não quebra).')
    print()


def linha(r, tipo_novo, speaker_novo, commit):
    desc = ' '.join((r.get('scenario_description') or '').split())
    marca = 'PATCH' if commit else '[dry]'
    mudancas = [f'scenario_type: "{r.get("scenario_type", "")}" → "{tipo_novo}"']
    if speaker_novo is not None:
        mudancas.append(f'speaker: "{r.get("speaker", "")}" → "{speaker_novo or "(vazio)"}"')
    print(f'  {marca} {r.get("scenario_code")} ({r["id"]})  ' + ' | '.join(mudancas))
    print(f'         {r.get("scenario_name")} | archetype={r.get("archetype") or "-"} '
          f'| time_of_day={r.get("time_of_day") or "-"}')
    print(f'         desc: {desc[:200]}{"…" if len(desc) > 200 else ""}')


def main():
    ap = argparse.ArgumentParser(
        description='PF-3B — re-tipa os 33 FAM-* para family_moment e corrige os 2 mal-tipados '
                    '(dry-run por padrão).')
    ap.add_argument('--commit', action='store_true', help='escreve de verdade (padrão: dry-run)')
    ap.add_argument('--exclude', default='',
                    help='ids ou scenario_codes a NÃO tocar, separados por vírgula')
    ap.add_argument('--log-dir',
                    default=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                                         'docs', 'plans', 'pf3b-rollback'),
                    help='onde gravar o log de rollback (default: docs/plans/pf3b-rollback)')
    args = ap.parse_args()

    excluir = {x.strip() for x in args.exclude.split(',') if x.strip()}

    url = target_url()
    guard_write(url, args.commit)
    banner(url, args.commit,
           'PATCH scenario_type=family_moment nos FAM-* + scenario_type=solo nos 2 mal-tipados')

    token = auth(url)
    require_enum_value(token, 'scenarios', 'scenario_type', 'family_moment', url=url)
    checa_spec_family(token, url=url)

    registros = get_all(token, 'scenarios', {'filter': FILTRO, 'fields': CAMPOS}, url=url)
    print(f'situational_character ativos: {len(registros)}')

    # ── Partição em Grupo 1 (FAM-*) e Grupo 2 (os 2 mal-tipados) ─────────────
    # A separação é feita em Python e não no filtro do PB de propósito: `~` no
    # PocketBase é "contém", não "começa com" — um código tipo "XFAM-01" entraria.
    grupo1, grupo2, fora, pulados = [], [], [], []
    for r in registros:
        code = (r.get('scenario_code') or '')
        if r['id'] in excluir or code in excluir:
            pulados.append(r)
        elif code in MAL_TIPADOS:
            grupo2.append(r)
        elif code.startswith(PREFIXO_FAM):
            grupo1.append(r)
        else:
            fora.append(r)

    print(f'  Grupo 1 (FAM-* → family_moment): {len(grupo1)} (esperado ~{ESPERADO_FAM})')
    print(f'  Grupo 2 ({"/".join(MAL_TIPADOS)} → solo): {len(grupo2)} (esperado {ESPERADO_MAL})')
    print(f'  Fora dos dois grupos (NÃO serão tocados): {len(fora)}')
    print(f'  Em --exclude: {len(pulados)}')
    if len(grupo1) != ESPERADO_FAM:
        print(f'  ⚠️  Grupo 1 diferente do medido em prod (17/08). Confira antes de commitar.')
    if len(grupo2) != ESPERADO_MAL:
        print(f'  ⚠️  Grupo 2 diferente do esperado. Confira antes de commitar.')
    print()

    # ── Plano de PATCH: (registro, corpo) ────────────────────────────────────
    plano = []
    for r in grupo1:
        corpo = {'scenario_type': 'family_moment'}
        # Só os 5 com speaker='companion' são zerados — o familiar não fala mais.
        # speaker='main' explícito já é o valor certo e fica como está.
        if (r.get('speaker') or '') == 'companion':
            corpo['speaker'] = ''
        plano.append((r, corpo))
    for r in grupo2:
        plano.append((r, {'scenario_type': 'solo', 'speaker': ''}))

    # ── Log de rollback — SEMPRE, inclusive em dry-run ───────────────────────
    os.makedirs(args.log_dir, exist_ok=True)
    ts = datetime.datetime.now().strftime('%Y%m%dT%H%M%S')
    log_path = os.path.join(args.log_dir, f'scenarios-family-before-{ts}.json')
    with open(log_path, 'w', encoding='utf-8') as fh:
        json.dump({
            'target': url,
            'mode': 'commit' if args.commit else 'dry-run',
            'filter': FILTRO,
            'grupo1_prefixo': PREFIXO_FAM,
            'grupo2_codes': list(MAL_TIPADOS),
            'registros': [{
                'id': r['id'],
                'scenario_code': r.get('scenario_code'),
                'scenario_name': r.get('scenario_name'),
                'scenario_type_antes': r.get('scenario_type', ''),
                'speaker_antes': r.get('speaker', ''),
                'scenario_type_depois': corpo['scenario_type'],
                'speaker_depois': corpo.get('speaker', r.get('speaker', '')),
            } for r, corpo in plano],
        }, fh, ensure_ascii=False, indent=2)
    print(f'Log de rollback: {log_path}\n')

    for r in pulados:
        print(f'  SKIP  {r.get("scenario_code")} ({r["id"]}) — em --exclude')
    for r in fora:
        print(f'  ----  {r.get("scenario_code")} ({r["id"]}) — situational_character legítimo, não tocado')
    if fora:
        print()
    print(f'── Grupo 1 — {len(grupo1)} cenários FAM-* → family_moment ──')
    for r, corpo in plano[:len(grupo1)]:
        linha(r, corpo['scenario_type'], corpo.get('speaker'), args.commit)
    print(f'\n── Grupo 2 — {len(grupo2)} mal-tipados → solo ──')
    for r, corpo in plano[len(grupo1):]:
        linha(r, corpo['scenario_type'], corpo.get('speaker'), args.commit)

    print(f'\nA patchear: {len(plano)} | pulados: {len(pulados)} | intocados: {len(fora)}')
    if not args.commit:
        print('\n[dry-run] nada foi escrito. Revise as descrições acima com o Alex '
              '(para segurar um registro: --exclude <code>) e rode de novo com --commit.')
        return
    if not plano:
        print('Nada a fazer.')
        return

    feitos = []
    for n, (r, corpo) in enumerate(plano, 1):
        try:
            req('PATCH', f'/api/collections/scenarios/records/{r["id"]}', token, body=corpo, url=url)
        except Exception as e:  # noqa: BLE001 — abortar em QUALQUER erro do primeiro PATCH
            if n == 1:
                raise SystemExit(
                    f'ABORTADO no primeiro PATCH ({r.get("scenario_code")} / {r["id"]}): {e}\n'
                    '  Nenhum outro registro foi tocado. Corrija a causa e rode de novo.')
            print(f'  ERRO em {r.get("scenario_code")} ({r["id"]}): {e}', file=sys.stderr)
            print(f'  Patchados até aqui: {len(feitos)} — rollback em {log_path}', file=sys.stderr)
            raise SystemExit(1)
        feitos.append(r['id'])

    print(f'\nPatchados: {len(feitos)}')

    # ── Conferência final: quantos ficaram em cada scenario_type ─────────────
    todos = get_all(token, 'scenarios', {'filter': 'status="active"',
                                         'fields': 'id,scenario_code,scenario_type,speaker'}, url=url)
    por_tipo = {}
    for r in todos:
        por_tipo[r.get('scenario_type') or '(vazio)'] = por_tipo.get(r.get('scenario_type') or '(vazio)', 0) + 1
    print('\nConferência — cenários ATIVOS por scenario_type:')
    for tipo in sorted(por_tipo, key=lambda k: -por_tipo[k]):
        print(f'  {tipo:<24} {por_tipo[tipo]}')

    fam_restante = [r for r in todos
                    if (r.get('scenario_code') or '').startswith(PREFIXO_FAM)
                    and r.get('scenario_type') == 'situational_character']
    print(f'\nFAM-* ainda em situational_character: {len(fam_restante)} '
          f'(alvo: 0, ou só os excluídos: {len(pulados)})')
    if fam_restante:
        print('  ' + ', '.join(f'{x.get("scenario_code")}({x["id"]})' for x in fam_restante))

    companion_restante = [r for r in todos
                          if r.get('scenario_type') == 'family_moment' and r.get('speaker') == 'companion']
    print(f'family_moment ainda com speaker=companion: {len(companion_restante)} (alvo: 0)')


if __name__ == '__main__':
    main()
