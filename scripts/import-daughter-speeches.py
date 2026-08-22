#!/usr/bin/env python3
"""
import-daughter-speeches.py — PF-3 (§3.3): importa as 20 falas da FILHA.

Cria em `speeches` os registros marcados com `speech_role='daughter'`, que são o
único pool que o motor pode usar sob a spec `Daughter Selfie` (ver
`src/lib/promptEngine.js`, guard fail-closed da PF-3). Sem estas falas, toda cena
companion passa a devolver `null` — é o comportamento desejado, mas não gera nada.

ORIGEM DO TEXTO (correção 2 do parecer PF-3): as 20 falas abaixo são NOVAS e
ORIGINAIS, escritas para o plano `docs/plans/archive/PF3-daughter-selfie.plan.md` (Anexo A).
NÃO são transcrição do Weuker nem de qualquer terceiro. Material de terceiros só
entra aqui com autorização/licença explícita registrada ANTES do import.

Regras duras:
  • `--dry-run` é o PADRÃO. Escrever exige `--commit`.
  • Produção exige `PF3_PROD_OK=sim` (ou `PF1_PROD_OK=sim`) no ambiente — ver
    `scripts/pf3_pb.py`. Host desconhecido conta como produção (fail-closed).
  • Só INSERT. Nenhum DELETE, nenhum UPDATE, nenhum wipe — os ids `c_<id>` são
    compartilhados com o autopost do yesbot.
  • Idempotente: pula fala cujo `speech_text` (ou `speech_code`) já exista.
  • Aborta se o PRIMEIRO insert for rejeitado (não insiste em erro de schema).

Uso:
    set -a; . ~/.secrets/pb-superuser-staging.env; set +a
    export PB_URL=https://staging-prompt-factory-pb.readclarito.com
    python3 scripts/import-daughter-speeches.py              # dry-run (padrão)
    python3 scripts/import-daughter-speeches.py --commit     # escreve (staging)

Rollback (§8): as falas importadas saem por PATCH `status='inactive'` em lote,
NUNCA por DELETE. O dry-run/commit imprime os `speech_code` inseridos.
"""
import argparse
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pf3_pb import (auth, banner, get_all, guard_write, req, require_field,  # noqa: E402
                    target_url)

# ── Anexo A do plano — 20 falas novas e originais, voz da filha (3ª pessoa) ──
FALAS = [
    'A mi lado está mi papá, y no hay nadie en el mundo a quien admire más.',
    'Mi papá me enseñó que el amor se demuestra todos los días, y hoy lo demuestra conmigo.',
    'Este hombre que ven aquí es mi papá: mi mejor ejemplo y mi mayor orgullo.',
    'Si buscan un hombre de valores, no busquen más. Mi papá es la prueba.',
    'Mi papá trabaja duro para que a mí no me falte nada. Por eso lo presumo.',
    'Dicen que el primer amor de una hija es su papá. El mío me puso el listón muy alto.',
    'Mi papá no necesita grandes gestos: su mirada ya dice todo.',
    'Este es mi papá, el hombre que siempre creyó en mí.',
    'Cada vez que mi papá llega a casa, todo se siente mejor.',
    'Mi papá es de esos que hablan poco y hacen mucho. Así es él.',
    'Hoy quiero presentarles al hombre más noble que conozco: mi papá.',
    'Mi papá me enseñó a soñar en grande, y hoy yo lo presumo en grande.',
    'Hay hombres que inspiran respeto solo con estar. Mi papá es uno de ellos.',
    'Mi papá es mi refugio, mi ejemplo y mi mejor amigo.',
    'Si mi papá pudo con todo lo que la vida le puso, yo también puedo. Eso me enseñó.',
    'Mi papá tiene la sonrisa más sincera que conozco.',
    'No es actor ni modelo: es mi papá, y eso vale más que cualquier fama.',
    'Mi papá me demostró que la familia siempre va primero.',
    'Este señor es mi papá, y les aseguro que el mundo es mejor con él.',
    'Mi papá nunca busca protagonismo, pero hoy el protagonismo es suyo.',
]

# Padrão do import-faith: fala que já embute CTA de palavra-chave é classificada.
# Nenhuma das 20 embute CTA (são afirmações), então o campo fica VAZIO por padrão —
# ver o desvio registrado no handoff: 'experiencia' saiu da lista válida na PF-1
# (api/server.js:178) e não pode ser criada em registro novo.
KW = re.compile(r"Comenta\s+'([^']+)'|Escribe\s+'([^']+)'|Déjame tu\s+'([^']+)'", re.I)

CAMPOS_FIXOS = {
    'language': 'Spanish',
    'speech_role': 'daughter',
    'emotion_category': 'conexão emocional',
    'engagement_goal': 'comentário',
    'intensity_level': 2,
    'target_audience': 'Mujeres 40+',
    'status': 'active',
}


def build(i, texto, cta_type):
    rec = dict(CAMPOS_FIXOS)
    rec['speech_code'] = f'PF3-D-{i:03d}'
    rec['speech_text'] = texto
    rec['legacy_id'] = f'pf3-daughter-{i:03d}'
    tipo = 'opiniao_direta' if KW.search(texto) else cta_type
    if tipo:
        rec['cta_type'] = tipo
    return rec


def main():
    ap = argparse.ArgumentParser(description='PF-3 — importa as 20 falas da filha (dry-run por padrão).')
    ap.add_argument('--commit', action='store_true', help='escreve de verdade (padrão: dry-run)')
    ap.add_argument('--cta-type', default='', choices=['', 'pergunta_ab', 'opiniao_direta', 'desafio'],
                    help="cta_type das falas sem CTA embutido (padrão: vazio; 'experiencia' saiu na PF-1)")
    args = ap.parse_args()

    url = target_url()
    guard_write(url, args.commit)
    banner(url, args.commit, f'INSERT de até {len(FALAS)} falas com speech_role=daughter em `speeches`')

    token = auth(url)
    require_field(token, 'speeches', 'speech_role', url=url)

    existentes = get_all(token, 'speeches', {'fields': 'id,speech_text,speech_code,owner,speech_role'}, url=url)
    textos = {(r.get('speech_text') or '').strip() for r in existentes}
    codigos = {r.get('speech_code') for r in existentes}
    ja_daughter = [r for r in existentes if r.get('speech_role') == 'daughter']
    owner = next((r.get('owner') for r in existentes if r.get('owner')), None)

    print(f'speeches no ambiente: {len(existentes)} | já com speech_role=daughter: {len(ja_daughter)}')
    print(f'owner herdado: {owner or "(nenhum — campo owner é opcional, seguirá vazio)"}\n')

    novos, pulados = [], []
    for i, texto in enumerate(FALAS, 1):
        rec = build(i, texto, args.cta_type)
        if texto.strip() in textos:
            pulados.append((rec['speech_code'], 'speech_text já existe'))
            continue
        if rec['speech_code'] in codigos:
            pulados.append((rec['speech_code'], 'speech_code já existe'))
            continue
        if owner:
            rec['owner'] = owner
        novos.append(rec)

    for code, motivo in pulados:
        print(f'  SKIP  {code}: {motivo}')
    for rec in novos:
        print(f'  {"INSERT" if args.commit else "[dry]"} {rec["speech_code"]}  '
              f'cta_type={rec.get("cta_type", "(vazio)")}  "{rec["speech_text"][:64]}…"')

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
            out = req('POST', '/api/collections/speeches/records', token, body=rec, url=url)
        except Exception as e:  # noqa: BLE001 — queremos abortar em QUALQUER erro do primeiro insert
            if n == 1:
                raise SystemExit(f'ABORTADO no primeiro INSERT ({rec["speech_code"]}): {e}\n'
                                 '  Nada mais foi tentado — corrija a causa e rode de novo.')
            print(f'  ERRO em {rec["speech_code"]}: {e}', file=sys.stderr)
            print(f'  Inseridos até aqui: {", ".join(inseridos)}', file=sys.stderr)
            raise SystemExit(1)
        inseridos.append(f'{rec["speech_code"]}={out["id"]}')

    print(f'\nInseridas: {len(inseridos)}')
    for linha in inseridos:
        print(f'  {linha}')

    conferencia = get_all(token, 'speeches',
                          {'filter': 'speech_role="daughter" && status="active"', 'fields': 'id,speech_code'},
                          url=url)
    print(f'\nConferência: {len(conferencia)} falas ativas com speech_role=daughter neste ambiente.')


if __name__ == '__main__':
    main()
