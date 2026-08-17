#!/usr/bin/env python3
"""
import-daughter-scenarios.py — PF-3B (§6): 10 cenários PRÓPRIOS da Daughter Selfie.

POR QUÊ ISTO EXISTE:
Depois que os 33 `FAM-*` saem para o formato `family_moment`
(`scripts/patch-family-moment.py`), a spec `Daughter Selfie` e as 20 falas da filha
ficam SEM NENHUM cenário que as descreva. Aliás, nunca tiveram: os 5 cenários que
declaravam `speaker='companion'` eram neto pequeno, filha adolescente e três vezes
a mãe idosa — nenhum é "filha ADULTA apresentando o pai", que é o que a spec exige:

    "Couple selfie filmed by the DAUGHTER — a beautiful young woman (25-32 years
     old…) holds the phone… The father does NOT speak… The daughter's voice is the
     ONLY voice"

O erro de raiz do lote FAM foi escrever 35 cenários e tentar encaixá-los numa spec
de outro formato. Estes 10 são escritos PARA a spec.

REGRA DE ESCRITA (o que faltou nos FAM-*), obedecida por todos os 10:
  • a filha é ADULTA (25-32) — nada de criança, adolescente, neto ou mãe idosa;
  • ELA segura o telefone e ELA fala; o pai NÃO fala;
  • nenhum gesto que exija as duas mãos do pai (isso é `family_moment`).

Campos por registro: scenario_code, scenario_name, scenario_description,
scenario_type='situational_character', speaker='companion', status='active',
archetype (POR ARQUÉTIPO — ver abaixo), time_of_day, environment_type.

🚨 POR QUE `archetype` NÃO PODE SER VAZIO (correção do §6 do plano, achado do Codex):
`generateSlotPrompt` monta o pool assim —

    poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios

— é match **OU** fallback, NÃO a união. E na prod os 489 cenários ativos têm TODOS
`archetype` preenchido, então `matchScenarios` nunca é vazio e `fallbackScenarios`
NUNCA é alcançado. Com `archetype=''` estes cenários seriam invisíveis para todas as
personas: importados, ativos e jamais sorteados. O §6 do plano dizia
`archetype=''` ("genérico — serve a todas as personas"); está errado e foi
desconsiderado.

Então: **3 cenários por arquétipo × 11 arquétipos = 33 registros**, no mesmo padrão
dos `FAM-*`. Os 10 textos DS-01..DS-10 do plano são rotacionados entre os 33 slots
(todos os 10 entram em uso ao longo da frota). São 3 e não 10 por arquétipo para
manter o pool não-solo equilibrado (33 DS + 33 FAM + 29 vehicle + 25 movement) — 10
por arquétipo faria a Daughter Selfie dominar a cota.

Código: `DS-<3 primeiras letras do arquétipo, maiúsculas>-01..03` (DS-RAN-01, DS-MAG-02…).

Regras duras:
  • `--dry-run` é o PADRÃO. Escrever exige `--commit`.
  • Produção exige `PF3_PROD_OK=sim` (ou `PF1_PROD_OK=sim`) — ver `scripts/pf3_pb.py`.
    Host desconhecido conta como produção (fail-closed).
  • Só INSERT. Nenhum DELETE, nenhum UPDATE, nenhum wipe — os ids `c_<id>` são
    compartilhados com o autopost do yesbot.
  • Idempotente: dedup por `scenario_code`.
  • Aborta se o PRIMEIRO insert for rejeitado.

Uso:
    set -a; . ~/.secrets/pb-superuser-staging.env; set +a
    export PB_URL=https://staging-prompt-factory-pb.readclarito.com
    python3 scripts/import-daughter-scenarios.py            # dry-run (padrão)
    python3 scripts/import-daughter-scenarios.py --commit   # escreve (staging)

Rollback: os cenários importados saem por PATCH `status='inactive'`, NUNCA por
DELETE. O commit imprime `scenario_code=id` de cada um.
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pf3_pb import (auth, banner, get_all, guard_write, req, target_url)  # noqa: E402

# Vocabulário canônico de time_of_day (11 valores — SCENARIOS_FACTORY em api/server.js).
VALID_TOD = ['sunrise', 'morning', 'midday', 'afternoon', 'sunset', 'dusk',
             'golden hour', 'twilight', 'early evening', 'evening', 'night']
VALID_ENV = ['indoor', 'outdoor']

# Os 11 arquétipos ativos (mesma lista de scripts/import-scenarios.py e da
# migration 1700000002_add_archetype.js).
ARCHETYPES = ['rancheiro', 'magnata', 'capitao', 'medico', 'vinhateiro', 'escritor',
              'bombeiro', 'chef', 'musico', 'carpinteiro', 'arquiteto']
POR_ARQUETIPO = 3   # 3 × 11 = 33, espelhando os FAM-*

CAMPOS_FIXOS = {
    'scenario_type': 'situational_character',
    'speaker': 'companion',
    'status': 'active',
}

# ── Os 10 TEXTOS do §6 do plano (rotacionados entre os 33 slots) ────────────
CENARIOS = [
    ('DS-01', 'Airport Arrival', 'sunset', 'outdoor',
     "At the airport arrivals hall at sunset, an elegant young woman in her late twenties holds the "
     "phone at arm's length, filming herself beside her father who has just landed, his suitcase "
     "still in hand. She beams at the camera while he smiles quietly next to her, one arm around her "
     "shoulder."),
    ('DS-02', 'Birthday Toast', 'night', 'indoor',
     "In a warm candlelit dining room at night, a radiant young woman holds the phone in a selfie "
     "angle with her silver-haired father beside her, a small birthday cake glowing in front of them. "
     "She speaks to the camera with pride while he simply smiles, hand resting on the table."),
    ('DS-03', 'Sunday Market', 'morning', 'outdoor',
     "At a lively open-air market in the morning light, a young woman with long dark hair films a "
     "selfie with her father as they walk between the stalls, a paper bag of fruit in his hand. She "
     "presents him to the camera, laughing, while he grins beside her."),
    ('DS-04', 'Coffee After Work', 'afternoon', 'indoor',
     "At a sunlit café table in the afternoon, an elegant young woman angles the phone to fit herself "
     "and her father in frame, two cups between them. She talks to the camera with affection while he "
     "leans back comfortably, silent and warm."),
    ('DS-05', 'Beach Walk', 'golden hour', 'outdoor',
     "On a quiet beach at golden hour, a young woman holds the phone up to capture herself with her "
     "father, both barefoot at the waterline, the sea breeze in her hair. She speaks to the camera "
     "while he looks out at the water and then smiles at her."),
    ('DS-06', 'Garden Bench', 'afternoon', 'outdoor',
     "On a shaded garden bench in the afternoon, a young woman in her twenties films a close selfie "
     "with her father seated beside her, a book closed on his knee. She addresses the camera warmly "
     "while he listens, one hand resting on the armrest."),
    ('DS-07', 'Kitchen Sunday', 'midday', 'indoor',
     "In a bright home kitchen at midday, a young woman holds the phone in a selfie angle showing her "
     "father behind her at the counter, a wooden spoon set aside. She talks to the camera with an "
     "excited tone while he smiles over her shoulder."),
    ('DS-08', 'Car Ride Home', 'dusk', 'indoor',
     "Inside a parked car at dusk, a young woman turns the phone toward herself and her father in the "
     "driver's seat, city lights blurred behind the windshield. She speaks to the camera, proud and "
     "animated, while he simply smiles beside her."),
    ('DS-09', 'Bookstore Aisle', 'afternoon', 'indoor',
     "In the warm wooden aisle of an old bookstore in the afternoon, an elegant young woman films a "
     "selfie with her father, a book held loosely at his side. She presents him to the camera with a "
     "bright smile while he stands close, quiet and content."),
    ('DS-10', 'Terrace Evening', 'early evening', 'outdoor',
     "On a rooftop terrace in the early evening, a young woman holds the phone at a slightly elevated "
     "angle capturing herself and her father against the city skyline. She speaks to the camera with "
     "affection while he stands beside her, hands at his sides, smiling."),
]


def build(code, nome, tod, env, desc, archetype):
    rec = dict(CAMPOS_FIXOS)
    rec['scenario_code'] = code
    rec['scenario_name'] = nome
    rec['scenario_description'] = ' '.join(desc.split())
    rec['time_of_day'] = tod
    rec['environment_type'] = env
    rec['archetype'] = archetype
    return rec


def monta_lote():
    """33 registros: 3 por arquétipo, rotacionando os 10 textos do plano.

    A rotação é GLOBAL (contador corrido, não reiniciado por arquétipo) para que
    todos os 10 textos entrem em uso — reiniciando em cada arquétipo, só os três
    primeiros seriam usados e sete morreriam sem nunca virar cenário.
    """
    lote, n = [], 0
    for arquetipo in ARCHETYPES:
        prefixo = arquetipo[:3].upper()
        for slot in range(1, POR_ARQUETIPO + 1):
            _, nome, tod, env, desc = CENARIOS[n % len(CENARIOS)]
            lote.append(build(f'DS-{prefixo}-{slot:02d}', nome, tod, env, desc, arquetipo))
            n += 1
    return lote


def valida(registros):
    """Validação offline — roda ANTES de qualquer rede."""
    erros, vistos = [], set()
    for rec in registros:
        code = rec['scenario_code']
        if code in vistos:
            erros.append(f'{code}: scenario_code duplicado no lote')
        vistos.add(code)
        if rec['time_of_day'] not in VALID_TOD:
            erros.append(f'{code}: time_of_day inválido "{rec["time_of_day"]}"')
        if rec['environment_type'] not in VALID_ENV:
            erros.append(f'{code}: environment_type inválido "{rec["environment_type"]}"')
        if len(rec['scenario_description']) > 4000:
            erros.append(f'{code}: scenario_description passa de 4000 chars')
        if rec['speaker'] == 'companion' and rec['scenario_type'] != 'situational_character':
            erros.append(f'{code}: speaker=companion exige scenario_type=situational_character')
        # archetype VAZIO é o defeito que o Codex achou: `matchScenarios ||
        # fallbackScenarios` nunca chega no fallback (todo cenário da prod tem
        # archetype), então um DS-* genérico jamais seria sorteado.
        if rec.get('archetype') not in ARCHETYPES:
            erros.append(f'{code}: archetype inválido "{rec.get("archetype")}" — tem que ser um dos 11 '
                         f'(archetype vazio deixa o cenário invisível para o motor)')
        # A regra de escrita do §6, na medida em que dá para checar por texto: a
        # cena tem que ser da FILHA ADULTA. Se alguém colar aqui uma cena de neto,
        # criança ou mãe idosa, ela pertence a family_moment, não a esta spec.
        d = rec['scenario_description'].lower()
        for proibido in ('grandchild', 'grandson', 'granddaughter', 'his son', 'young son',
                         'teenage', 'elderly mother', 'child'):
            if proibido in d:
                erros.append(f'{code}: descrição menciona "{proibido}" — é cena de family_moment, '
                             f'não de Daughter Selfie')
        if 'father' not in d:
            erros.append(f'{code}: descrição não menciona o pai')
    return erros


def main():
    ap = argparse.ArgumentParser(
        description='PF-3B — importa os 10 cenários próprios da Daughter Selfie (dry-run por padrão).')
    ap.add_argument('--commit', action='store_true', help='escreve de verdade (padrão: dry-run)')
    args = ap.parse_args()

    registros = monta_lote()
    erros = valida(registros)
    if erros:
        print(f'{len(erros)} ERRO(S) DE VALIDAÇÃO (nada foi enviado):')
        for e in erros:
            print('  ERR', e)
        raise SystemExit(1)
    usados = {r['scenario_name'] for r in registros}
    print(f'{len(registros)} cenários válidos (validação offline OK) — '
          f'{POR_ARQUETIPO} por arquétipo × {len(ARCHETYPES)} arquétipos, '
          f'{len(usados)}/{len(CENARIOS)} textos do plano em uso.\n')

    url = target_url()
    guard_write(url, args.commit)
    banner(url, args.commit,
           f'INSERT de até {len(registros)} cenários DS-* (situational_character / speaker=companion)')

    token = auth(url)

    # Aviso de coerência: sem a spec companion ATIVA, estes cenários não geram.
    specs = get_all(token, 'technical_specs',
                    {'filter': 'camera_type="companion" && status="active"', 'fields': 'id,name'}, url=url)
    if specs:
        print(f'Spec companion ativa: "{specs[0]["name"]}" ({specs[0]["id"]}) ✅')
    else:
        print('⚠️  ATENÇÃO: nenhuma technical_specs ATIVA com camera_type="companion" neste ambiente.\n'
              '    Sem ela estes cenários caem no fallback `standard` e a fala da filha sairia na\n'
              '    boca do protagonista — o guard fail-closed da PF-3 impede, mas nada vai gerar.')
    # E sem as 20 falas da filha, o daughterPool está vazio (fail-closed, não bug).
    falas = get_all(token, 'speeches',
                    {'filter': 'speech_role="daughter" && status="active"', 'fields': 'id'}, url=url)
    print(f'Falas ativas com speech_role=daughter: {len(falas)}'
          + ('' if falas else '  ⚠️  vazio — rode scripts/import-daughter-speeches.py'))
    print()

    existentes = get_all(token, 'scenarios', {'fields': 'id,scenario_code'}, url=url)
    codigos = {r.get('scenario_code') for r in existentes}
    print(f'scenarios no ambiente: {len(existentes)}')

    novos, pulados = [], []
    for rec in registros:
        (pulados if rec['scenario_code'] in codigos else novos).append(rec)

    for rec in pulados:
        print(f'  SKIP  {rec["scenario_code"]}: scenario_code já existe')
    for rec in novos:
        print(f'  {"INSERT" if args.commit else "[dry]"} {rec["scenario_code"]}  '
              f'{rec["scenario_name"]}  | archetype={rec["archetype"]} '
              f'| {rec["time_of_day"]} / {rec["environment_type"]}')
        print(f'         {rec["scenario_description"][:180]}…')

    print(f'\nA inserir: {len(novos)} | pulados: {len(pulados)}')
    if not args.commit:
        print('\n[dry-run] nada foi escrito. Revise a lista acima e rode de novo com --commit.')
        return
    if not novos:
        print('Nada a fazer.')
        return

    inseridos = []
    for n, rec in enumerate(novos, 1):
        try:
            out = req('POST', '/api/collections/scenarios/records', token, body=rec, url=url)
        except Exception as e:  # noqa: BLE001 — abortar em QUALQUER erro do primeiro insert
            if n == 1:
                raise SystemExit(f'ABORTADO no primeiro INSERT ({rec["scenario_code"]}): {e}\n'
                                 '  Nada mais foi tentado — corrija a causa e rode de novo.')
            print(f'  ERRO em {rec["scenario_code"]}: {e}', file=sys.stderr)
            print(f'  Inseridos até aqui: {", ".join(inseridos)}', file=sys.stderr)
            raise SystemExit(1)
        inseridos.append(f'{rec["scenario_code"]}={out["id"]}')

    print(f'\nInseridos: {len(inseridos)}')
    for linha in inseridos:
        print(f'  {linha}')

    conferencia = get_all(token, 'scenarios',
                          {'filter': 'scenario_type="situational_character" && status="active"',
                           'fields': 'id,scenario_code,speaker,archetype'}, url=url)
    companion = [r for r in conferencia if r.get('speaker') == 'companion']
    print(f'\nConferência: {len(conferencia)} situational_character ativos neste ambiente, '
          f'{len(companion)} com speaker=companion.')
    # O que o defeito do Codex teria escondido: cenário sem archetype é invisível
    # para o motor (match OU fallback, e o fallback nunca é alcançado na prod).
    orfaos = [r for r in conferencia if not (r.get('archetype') or '').strip()]
    print(f'situational_character ativos SEM archetype (invisíveis ao motor): {len(orfaos)} (alvo: 0)')
    if orfaos:
        print('  ' + ', '.join(f'{x.get("scenario_code")}({x["id"]})' for x in orfaos))
    por_arq = {}
    for r in conferencia:
        if (r.get('scenario_code') or '').startswith('DS-'):
            por_arq[r.get('archetype') or '(vazio)'] = por_arq.get(r.get('archetype') or '(vazio)', 0) + 1
    if por_arq:
        print('DS-* por arquétipo: ' + ', '.join(f'{k}={v}' for k, v in sorted(por_arq.items())))


if __name__ == '__main__':
    main()
