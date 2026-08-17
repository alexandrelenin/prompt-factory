#!/usr/bin/env python3
"""
patch-family-moment.py — PF-3B (§5) + PF-3C (§5.2): particiona os `FAM-*`.

CONTEXTO (o defeito que isto conserta):
O mapa fixo scenario_type→camera_type manda TODO `situational_character` para a
única spec companion ativa, a `Daughter Selfie`, cujo texto diz que a FILHA é a
única voz e que o pai NÃO fala. Mas a maioria dos cenários `FAM-*` descreve o
contrário — o PAI fala ("He turns to the camera… and speaks about…") — e metade
deles exige as DUAS mãos ("guides his young son's fingers onto the frets"), o que a
spec padrão proíbe. Esses não são cena de acompanhante-que-fala: são o formato
`family_moment`.

⚠️ MUDANÇA DA PF-3C (§5.2): quatro cenários SAEM do grupo family_moment. A decisão
do Alex (17/08) é que "o familiar PODE falar — o que não pode é cantar ou trocar a
fala". Com pool de fala por PAPEL (`speech_role='mother'`), a mãe volta a falar com
texto de mãe, e a filha de FAM-MUS-02 volta a falar — sem cantar.

TRÊS GRUPOS:
  Grupo 1 — os 29: scenario_code começa com "FAM-", scenario_type='situational_character',
            status='active', FORA dos 4 do grupo 3  →  scenario_type='family_moment'.
            Quem tem speaker='companion' tem o `speaker` ZERADO (o familiar não fala
            nesse formato); speaker='' faz resolveSpeaker devolver 'main'. Hoje isso
            só alcança FAM-MAG-03 (o neto pequeno), que também recebe descrição
            reescrita — criança pequena entregando fala de venda para mulher 40+ não
            fecha (decisão do Alex).
  Grupo 2 — os 2 mal-tipados: BOM-S6 (Community BBQ) e WKS035 (Sushi Bar Counter) são
            o protagonista SOZINHO falando à câmera, sem acompanhante nenhum
            →  scenario_type='solo' e speaker=''.
  Grupo 3 — os 4 de acompanhante-que-FALA (PF-3C): FICAM `situational_character`, com
            speaker='companion' e `companion_role` declarado:
              FAM-VIN-03, FAM-CAR-03, FAM-CHE-03 → companion_role='mother'
              FAM-MUS-02                          → companion_role='daughter'
            As 3 da mãe mantêm a descrição ORIGINAL (ela fala de novo — a reescrita
            conservadora que a calava foi retirada deste script, e nunca chegou a ser
            aplicada em ambiente nenhum). FAM-MUS-02 recebe descrição NOVA: filha
            ADULTA (a spec exige 25-32), falando à câmera, SEM CANTO.

ORDEM DE ROLLOUT — as specs `Family Moment Selfie` (camera_type='family') e
`Mother Selfie` (companion_role='mother') têm que existir e estar ATIVAS ANTES deste
script. Invertido, os 29 caem no fallback `standard` e as cenas de mãe caem na
`Daughter Selfie` (texto de filha em cena de mãe): degrada, não quebra, mas é
justamente o comportamento que estas entregas existem para evitar. O script CONFERE
isso e avisa alto (não bloqueia — o dry-run tem que rodar em qualquer ordem).

Regras duras:
  • `--dry-run` é o PADRÃO. Escrever exige `--commit`.
  • Produção exige `PF3_PROD_OK=sim` (ou `PF1_PROD_OK=sim`) — ver `scripts/pf3_pb.py`.
    Host desconhecido conta como produção (fail-closed).
  • Só PATCH de `scenario_type`, `speaker`, `companion_role` e — nos 2 listados em
    DESCRICOES — `scenario_description`. Nenhum DELETE, nenhum wipe, nenhum outro
    campo — os ids `c_<id>` são compartilhados com o autopost do yesbot.
  • Grava SEMPRE (inclusive no dry-run) o log de rollback com `scenario_type`,
    `speaker` e a `scenario_description` ORIGINAIS de cada id, em
    `docs/plans/pf3b-rollback/`. O texto anterior só existe nesse log — o PocketBase
    não versiona campo.
  • O dry-run imprime ANTES e DEPOIS **inteiros** das 5 descrições reescritas: é o
    único ponto em que dá para pegar um erro de conteúdo antes de virar vídeo.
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
# PF-3C §5.2 — os 4 que FICAM situational_character, com o acompanhante falando.
COMPANION_ROLE_POR_CODE = {
    'FAM-VIN-03': 'mother',
    'FAM-CAR-03': 'mother',
    'FAM-CHE-03': 'mother',
    'FAM-MUS-02': 'daughter',
}
FILTRO = '(scenario_type="situational_character" && status="active")'
CAMPOS = ('id,scenario_name,scenario_code,speaker,scenario_type,status,archetype,'
          'time_of_day,scenario_description,companion_role')

ESPERADO_FAM = 29   # 33 medidos em prod em 17/08 menos os 4 do grupo 3 (PF-3C)
ESPERADO_MAL = 2
ESPERADO_COMPANION = len(COMPANION_ROLE_POR_CODE)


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
              f'    Enquanto ela não estiver ativa, os {ESPERADO_FAM} cenários caem no fallback `standard`.')
    else:
        print('⚠️  ATENÇÃO: NÃO existe technical_specs com camera_type="family" neste ambiente.\n'
              '    A ordem de rollout do §4 é: migration/spec ATIVA primeiro, PATCH depois.\n'
              f'    Rodando assim, os {ESPERADO_FAM} cenários caem no fallback `standard` '
              '(degrada, não quebra).')
    print()


def checa_specs_companion(token, url=None):
    """PF-3C — aviso (não bloqueia): cada papel do grupo 3 precisa de spec ATIVA.

    Sem a `Mother Selfie` ativa, `pickCompatibleTechSpec` cai na spec de papel
    vazio/daughter: a cena da mãe sairia com o texto que descreve uma FILHA de 25-32
    anos. Degrada, não quebra — mas é o erro de conteúdo que a PF-3C existe para
    fechar, então tem que aparecer alto antes do PATCH.
    """
    specs = get_all(token, 'technical_specs',
                    {'filter': 'camera_type="companion"',
                     'fields': 'id,name,status,companion_role'}, url=url)
    for papel in sorted(set(COMPANION_ROLE_POR_CODE.values())):
        # Spec sem companion_role conta como 'daughter' (mesmo default do código).
        do_papel = [s for s in specs
                    if ((s.get('companion_role') or '') or 'daughter') == papel
                    and s.get('status') == 'active']
        if do_papel:
            print(f'Spec companion de {papel} ativa: "{do_papel[0]["name"]}" ({do_papel[0]["id"]}) ✅')
        else:
            print(f'⚠️  ATENÇÃO: nenhuma technical_specs ATIVA com companion_role="{papel}".\n'
                  f'    As cenas de {papel} cairiam na spec de papel vazio/daughter — texto de\n'
                  '    filha numa cena de mãe. Rode a migration 1700000019 e ative a spec antes.')
    print()


# ── Descrições reescritas ────────────────────────────────────────────────────
#
# Regra do Alex (17/08), depois de eu ter corrigido DEMAIS numa primeira passada:
#   • o familiar PODE falar — "a mãe dar um conselho ao filho, por exemplo, pode";
#   • o que NÃO pode é **cantar** nem **trocar a fala**.
#
# Por isso NÃO estão aqui (a 1ª passada tinha silenciado os três à toa, e foi
# revertida): FAM-RAN-03 ("the child squeals with delight"), FAM-BOM-02 ("giggling")
# e FAM-ESC-03 (o protagonista lê em voz alta). Risada e gritinho não são fala nem
# canto, e quem lê em voz alta ali é o próprio protagonista.
#
# Os candidatos a reescrita eram os 5 que **trocavam a fala**: têm
# `speaker='companion'`, então o familiar receberia uma fala do pool da FILHA
# ("Mi papá es mi ejemplo") — impossível na boca de uma MÃE IDOSA (VIN-03, CAR-03,
# CHE-03) ou de um NETO pequeno (MAG-03). E FAM-MUS-02 somava o segundo problema:
# a filha **cantava** a fala como letra de música.
#
# ⚠️ PF-3C (§5.2) — as 3 reescritas da MÃE (FAM-VIN-03, FAM-CAR-03, FAM-CHE-03) FORAM
# RETIRADAS deste dicionário. Elas calavam a mãe, que era a saída conservadora
# enquanto não existia pool de fala para a voz dela; com `speech_role='mother'` ela
# volta a falar, então a descrição ORIGINAL é a certa e o script simplesmente não
# toca no campo. (Nenhum ambiente chegou a receber aquelas reescritas — nada foi
# executado contra staging/produção na PF-3B. Se algum ambiente tiver recebido, o
# texto original está no log de rollback correspondente, não aqui.)
#
# Sobram DUAS:
#   • FAM-MAG-03 — o neto pequeno é calado e a cena vira family_moment: criança
#     pequena entregando fala de venda para mulher 40+ não fecha (decisão do Alex).
#   • FAM-MUS-02 — descrição NOVA (§5.2): a filha vira ADULTA (a Daughter Selfie
#     exige 25-32), ela segura o telefone e FALA à câmera, e o CANTO SAI — o Alex
#     proibiu explicitamente cantar. É a única reescrita nova desta etapa.
DESCRICOES = {
    'FAM-MUS-02': (
        'At sunset by a grand piano, a handsome musician rests one hand on the keys while his '
        'adult daughter leans in beside him, both bathed in amber light. She holds the phone at '
        "arm's length and speaks warmly to the camera about him while he smiles quietly, saying "
        'nothing.'
    ),
    'FAM-MAG-03': (
        'In a plush luxury hotel suite lit by warm evening lamps, a silver-haired grandfather in '
        'an open dress shirt holds a closed picture book in his lap with his small grandchild '
        'nestled quietly against him. The child stays silent and sleepy at his side as he looks '
        'to the camera and speaks about the bedtime stories he refuses to miss.'
    ),
}


def linha(r, corpo, commit):
    desc = ' '.join((r.get('scenario_description') or '').split())
    desc_nova = corpo.get('scenario_description')
    marca = 'PATCH' if commit else '[dry]'
    mudancas = []
    for campo in ('scenario_type', 'speaker', 'companion_role'):
        if campo in corpo:
            mudancas.append(f'{campo}: "{r.get(campo, "")}" → "{corpo[campo] or "(vazio)"}"')
    if desc_nova:
        mudancas.append('scenario_description: REESCRITA')
    if not mudancas:
        mudancas.append('(nada a mudar — já está no valor-alvo)')
    print(f'  {marca} {r.get("scenario_code")} ({r["id"]})  ' + ' | '.join(mudancas))
    print(f'         {r.get("scenario_name")} | archetype={r.get("archetype") or "-"} '
          f'| time_of_day={r.get("time_of_day") or "-"}')
    if desc_nova:
        # Reescrita de texto TEM que ser revisada palavra a palavra: imprime as duas
        # versões inteiras, sem truncar. É o único momento em que dá para pegar um
        # erro de conteúdo antes de ele virar vídeo.
        print(f'         ANTES:  {desc}')
        print(f'         DEPOIS: {desc_nova}')
    else:
        print(f'         desc: {desc[:200]}{"…" if len(desc) > 200 else ""}')


def main():
    ap = argparse.ArgumentParser(
        description=f'PF-3B/PF-3C — re-tipa {ESPERADO_FAM} FAM-* para family_moment, corrige os '
                    f'{ESPERADO_MAL} mal-tipados e declara o companion_role dos '
                    f'{ESPERADO_COMPANION} de acompanhante-que-fala (dry-run por padrão).')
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
           f'PATCH scenario_type=family_moment em {ESPERADO_FAM} FAM-*, scenario_type=solo nos '
           f'{ESPERADO_MAL} mal-tipados e companion_role nos {ESPERADO_COMPANION} de acompanhante')

    token = auth(url)
    require_enum_value(token, 'scenarios', 'scenario_type', 'family_moment', url=url)
    for papel in sorted(set(COMPANION_ROLE_POR_CODE.values())):
        require_enum_value(token, 'scenarios', 'companion_role', papel, url=url)
    checa_spec_family(token, url=url)
    checa_specs_companion(token, url=url)

    registros = get_all(token, 'scenarios', {'filter': FILTRO, 'fields': CAMPOS}, url=url)
    print(f'situational_character ativos: {len(registros)}')

    # ── Partição em Grupo 1 (FAM-*), Grupo 2 (mal-tipados) e Grupo 3 (acompanhante) ──
    # A separação é feita em Python e não no filtro do PB de propósito: `~` no
    # PocketBase é "contém", não "começa com" — um código tipo "XFAM-01" entraria.
    grupo1, grupo2, grupo3, fora, pulados = [], [], [], [], []
    for r in registros:
        code = (r.get('scenario_code') or '')
        if r['id'] in excluir or code in excluir:
            pulados.append(r)
        elif code in COMPANION_ROLE_POR_CODE:
            grupo3.append(r)
        elif code in MAL_TIPADOS:
            grupo2.append(r)
        elif code.startswith(PREFIXO_FAM):
            grupo1.append(r)
        else:
            fora.append(r)

    print(f'  Grupo 1 (FAM-* → family_moment): {len(grupo1)} (esperado ~{ESPERADO_FAM})')
    print(f'  Grupo 2 ({"/".join(MAL_TIPADOS)} → solo): {len(grupo2)} (esperado {ESPERADO_MAL})')
    print(f'  Grupo 3 (acompanhante FALA, fica situational_character): {len(grupo3)} '
          f'(esperado {ESPERADO_COMPANION})')
    print(f'  Fora dos três grupos (NÃO serão tocados): {len(fora)}')
    print(f'  Em --exclude: {len(pulados)}')
    if len(grupo1) != ESPERADO_FAM:
        print('  ⚠️  Grupo 1 diferente do medido em prod (17/08). Confira antes de commitar.')
    if len(grupo2) != ESPERADO_MAL:
        print('  ⚠️  Grupo 2 diferente do esperado. Confira antes de commitar.')
    if len(grupo3) != ESPERADO_COMPANION:
        faltando = sorted(set(COMPANION_ROLE_POR_CODE) - {r.get('scenario_code') for r in grupo3})
        print(f'  ⚠️  Grupo 3 diferente do esperado (não encontrados como '
              f'situational_character ativos: {", ".join(faltando) or "-"}).')
    print()

    # ── Plano de PATCH: (registro, corpo) ────────────────────────────────────
    # `corpo` só recebe campo que MUDA — assim o script é idempotente e um re-run
    # não conta como mudança o que já foi aplicado.
    def campo(corpo, r, nome, valor):
        if (r.get(nome) or '') != valor:
            corpo[nome] = valor

    plano = []
    for r in grupo1:
        corpo = {}
        campo(corpo, r, 'scenario_type', 'family_moment')
        # No formato family_moment o familiar NÃO fala: speaker='companion' é zerado
        # (speaker='' faz resolveSpeaker devolver 'main'). speaker='main' explícito já
        # é o valor certo e fica como está.
        if (r.get('speaker') or '') == 'companion':
            campo(corpo, r, 'speaker', '')
        # Descrição reescrita (ver DESCRICOES) — hoje só FAM-MAG-03 cai aqui.
        nova = DESCRICOES.get(r.get('scenario_code') or '')
        if nova and ' '.join((r.get('scenario_description') or '').split()) != nova:
            corpo['scenario_description'] = nova
        plano.append((r, corpo))
    for r in grupo2:
        corpo = {}
        campo(corpo, r, 'scenario_type', 'solo')
        campo(corpo, r, 'speaker', '')
        plano.append((r, corpo))
    for r in grupo3:
        # PF-3C: ficam situational_character. O que muda é o PAPEL — e o `speaker`
        # é reafirmado como 'companion' (é ele que faz o motor exigir o pool do papel;
        # sem ele a cena viraria conflito e não geraria nada).
        corpo = {}
        campo(corpo, r, 'scenario_type', 'situational_character')
        campo(corpo, r, 'speaker', 'companion')
        campo(corpo, r, 'companion_role', COMPANION_ROLE_POR_CODE[r.get('scenario_code')])
        nova = DESCRICOES.get(r.get('scenario_code') or '')
        if nova and ' '.join((r.get('scenario_description') or '').split()) != nova:
            corpo['scenario_description'] = nova
        plano.append((r, corpo))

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
            'grupo3_companion_role': dict(COMPANION_ROLE_POR_CODE),
            'registros': [{
                'id': r['id'],
                'scenario_code': r.get('scenario_code'),
                'scenario_name': r.get('scenario_name'),
                'scenario_type_antes': r.get('scenario_type', ''),
                'speaker_antes': r.get('speaker', ''),
                'companion_role_antes': r.get('companion_role', ''),
                'scenario_type_depois': corpo.get('scenario_type', r.get('scenario_type', '')),
                'speaker_depois': corpo.get('speaker', r.get('speaker', '')),
                'companion_role_depois': corpo.get('companion_role', r.get('companion_role', '')),
                # A descrição ORIGINAL só vai para o log quando vai ser reescrita.
                # É a única cópia do texto anterior — sem ela o rollback do texto
                # é impossível (o PocketBase não versiona campo).
                **({'scenario_description_antes': r.get('scenario_description', ''),
                    'scenario_description_depois': corpo['scenario_description']}
                   if 'scenario_description' in corpo else {}),
            } for r, corpo in plano],
        }, fh, ensure_ascii=False, indent=2)
    print(f'Log de rollback: {log_path}\n')

    for r in pulados:
        print(f'  SKIP  {r.get("scenario_code")} ({r["id"]}) — em --exclude')
    for r in fora:
        print(f'  ----  {r.get("scenario_code")} ({r["id"]}) — situational_character legítimo, não tocado')
    if fora:
        print()
    n1, n2 = len(grupo1), len(grupo2)
    for titulo, fatia in (
        (f'── Grupo 1 — {n1} cenários FAM-* → family_moment ──', plano[:n1]),
        (f'── Grupo 2 — {n2} mal-tipados → solo ──', plano[n1:n1 + n2]),
        (f'── Grupo 3 — {len(grupo3)} de acompanhante-que-FALA (ficam situational_character) ──',
         plano[n1 + n2:]),
    ):
        print(titulo)
        for r, corpo in fatia:
            linha(r, corpo, args.commit)
        print()

    efetivos = [(r, c) for r, c in plano if c]
    print(f'A patchear: {len(efetivos)} | já no valor-alvo: {len(plano) - len(efetivos)} | '
          f'pulados: {len(pulados)} | intocados: {len(fora)}')
    if not args.commit:
        print('\n[dry-run] nada foi escrito. Revise as descrições acima com o Alex '
              '(para segurar um registro: --exclude <code>) e rode de novo com --commit.')
        return
    if not efetivos:
        print('Nada a fazer.')
        return

    feitos = []
    for n, (r, corpo) in enumerate(efetivos, 1):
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
    todos = get_all(token, 'scenarios',
                    {'filter': 'status="active"',
                     'fields': 'id,scenario_code,scenario_type,speaker,companion_role'}, url=url)
    por_tipo = {}
    for r in todos:
        por_tipo[r.get('scenario_type') or '(vazio)'] = por_tipo.get(r.get('scenario_type') or '(vazio)', 0) + 1
    print('\nConferência — cenários ATIVOS por scenario_type:')
    for tipo in sorted(por_tipo, key=lambda k: -por_tipo[k]):
        print(f'  {tipo:<24} {por_tipo[tipo]}')

    # Os 4 do grupo 3 SEGUEM situational_character de propósito — o alvo aqui são os
    # FAM-* que deveriam ter virado family_moment e não viraram.
    fam_restante = [r for r in todos
                    if (r.get('scenario_code') or '').startswith(PREFIXO_FAM)
                    and r.get('scenario_type') == 'situational_character'
                    and (r.get('scenario_code') or '') not in COMPANION_ROLE_POR_CODE]
    print(f'\nFAM-* ainda em situational_character (fora do grupo 3): {len(fam_restante)} '
          f'(alvo: 0, ou só os excluídos: {len(pulados)})')
    if fam_restante:
        print('  ' + ', '.join(f'{x.get("scenario_code")}({x["id"]})' for x in fam_restante))

    companion_restante = [r for r in todos
                          if r.get('scenario_type') == 'family_moment' and r.get('speaker') == 'companion']
    print(f'family_moment ainda com speaker=companion: {len(companion_restante)} (alvo: 0)')

    # PF-3C — os 4 de acompanhante: papel declarado e speaker='companion'.
    print('\nGrupo 3 — acompanhante que fala:')
    for code, papel in sorted(COMPANION_ROLE_POR_CODE.items()):
        atual = next((r for r in todos if r.get('scenario_code') == code), None)
        if atual is None:
            print(f'  {code:<12} (não encontrado entre os ativos)')
            continue
        ok = (atual.get('scenario_type') == 'situational_character'
              and atual.get('speaker') == 'companion'
              and (atual.get('companion_role') or '') == papel)
        print(f'  {code:<12} type={atual.get("scenario_type")} speaker={atual.get("speaker") or "(vazio)"} '
              f'companion_role={atual.get("companion_role") or "(vazio)"}  {"✅" if ok else "⚠️"}')

    orfas = [r for r in todos
             if r.get('scenario_type') == 'situational_character'
             and r.get('speaker') == 'companion'
             and not (r.get('companion_role') or '')]
    print(f'\nCenas de acompanhante SEM companion_role: {len(orfas)} '
          '(vazio = daughter por default; confira se é isso mesmo)')
    if orfas:
        print('  ' + ', '.join(f'{x.get("scenario_code")}({x["id"]})' for x in orfas[:20]))


if __name__ == '__main__':
    main()
