#!/usr/bin/env python3
"""
import-mother-speeches.py — PF-3C (§5.1): importa as 15 falas da MÃE.

Cria em `speeches` os registros marcados com `speech_role='mother'`, que são o
único pool que o motor pode usar sob uma cena de acompanhante com
`companion_role='mother'` (ver `src/lib/promptEngine.js`, guard fail-closed por
papel). Sem estas falas, toda cena de mãe devolve `null` — é o comportamento
desejado, mas não gera nada.

ORIGEM DO TEXTO: as 15 falas abaixo são NOVAS e ORIGINAIS, escritas para o plano
`docs/plans/archive/PF3C-voz-do-acompanhante.plan.md` (§5.1). NÃO são transcrição do Weuker
nem de qualquer terceiro. Material de terceiros só entra aqui com autorização/licença
explícita registrada ANTES do import.

NINGUÉM CANTA: nenhuma fala pede canto, e a spec "Mother Selfie" traz
`NEVER have anyone sing` explícito.

Regras duras:
  • `--dry-run` é o PADRÃO. Escrever exige `--commit`.
  • Produção exige `PF3_PROD_OK=sim` (ou `PF1_PROD_OK=sim`) no ambiente — ver
    `scripts/pf3_pb.py`. Host desconhecido conta como produção (fail-closed).
  • Só INSERT. Nenhum DELETE, nenhum UPDATE, nenhum wipe — os ids `c_<id>` são
    compartilhados com o autopost do yesbot.
  • Idempotente: pula fala cujo `speech_text` (ou `speech_code`) já exista.
  • Aborta se o PRIMEIRO insert for rejeitado (não insiste em erro de schema).
  • Confere ANTES de escrever que `speeches.speech_role` aceita "mother" — sem a
    migration `1700000019_companion_role.js` todo INSERT seria rejeitado.

Uso:
    set -a; . ~/.secrets/pb-superuser-staging.env; set +a
    export PB_URL=https://staging-prompt-factory-pb.readclarito.com
    python3 scripts/import-mother-speeches.py              # dry-run (padrão)
    python3 scripts/import-mother-speeches.py --commit     # escreve (staging)

Rollback: as falas importadas saem por PATCH `status='inactive'` em lote, NUNCA por
DELETE. O dry-run/commit imprime os `speech_code` inseridos.
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pf3_pb import (auth, banner, get_all, guard_write, req, require_field,  # noqa: E402
                    target_url)

# ── §5.1 do plano — 15 falas novas e originais, voz de MÃE IDOSA sobre o filho ──
# Terceira pessoa sobre ele; nada em 1ª pessoa masculina, nada de canto.
FALAS = [
    'Crié a un hombre bueno, y eso es lo único que quise en la vida.',
    'Mi hijo nunca me dejó sola. Ni un solo día.',
    'Le enseñé a trabajar, pero la ternura la trajo él solo.',
    'Si le preguntan quién es este hombre, les digo: es mi orgullo.',
    'Lo vi caerse muchas veces. Nunca lo vi rendirse.',
    'Una madre sabe. Y yo sé que él tiene un corazón enorme.',
    'Mi hijo aprendió temprano que la familia se cuida todos los días.',
    'A su edad podría estar en cualquier parte, y está aquí, conmigo.',
    'Dicen que los hombres buenos ya no existen. Yo crié a uno.',
    'Él cree que me cuida. La verdad es que nos cuidamos los dos.',
    'Nunca me pidió nada. Siempre me dio todo.',
    'Lo mejor que hice en esta vida está sentado a mi lado.',
    'Mi hijo no habla mucho de lo que siente, pero se le nota en todo.',
    'Le pusieron años encima, y a mí me sigue pareciendo mi niño.',
    'Que Dios me lo cuide, porque el mundo necesita más hombres así.',
]

# Mesmos campos fixos do import da filha (`import-daughter-speeches.py`), trocando
# só o papel. `engagement_goal` acompanha o da PF-3 — as falas entram na mesma
# esteira de legenda/CTA. `archetype` fica VAZIO de propósito: o pool do papel roda
# a ladder específica-primeiro e cai nas genéricas, então elas servem a todas as
# personas (ao contrário de `scenarios`, onde archetype vazio nunca é sorteado —
# achado P1-a da PF-3B).
CAMPOS_FIXOS = {
    'language': 'Spanish',
    'speech_role': 'mother',
    'emotion_category': 'conexão emocional',
    'engagement_goal': 'comentário',
    'intensity_level': 2,
    'target_audience': 'Mujeres 40+',
    'status': 'active',
}


def require_enum_value(token, collection, field, value, url=None):
    """Aborta se o SelectField não aceita o valor — senão todo INSERT falharia."""
    out = req('GET', f'/api/collections/{collection}', token, url=url)
    campos = out.get('fields', out.get('schema', []))
    alvo = next((f for f in campos if f['name'] == field), None)
    if alvo is None:
        raise SystemExit(f'ABORTADO: `{collection}` não tem o campo `{field}` neste ambiente.')
    if value not in (alvo.get('values') or []):
        raise SystemExit(
            f'ABORTADO: `{collection}.{field}` não aceita "{value}" neste ambiente.\n'
            f'  values atuais: {alvo.get("values")}\n'
            '  A migration `1700000019_companion_role.js` ainda não foi aplicada aqui\n'
            '  (ela roda no boot do container do PocketBase — deploy primeiro).')


def build(i, texto, cta_type):
    rec = dict(CAMPOS_FIXOS)
    rec['speech_code'] = f'PF3-M-{i:03d}'
    rec['speech_text'] = texto
    rec['legacy_id'] = f'pf3c-mother-{i:03d}'
    if cta_type:
        rec['cta_type'] = cta_type
    return rec


def main():
    ap = argparse.ArgumentParser(description='PF-3C — importa as 15 falas da mãe (dry-run por padrão).')
    ap.add_argument('--commit', action='store_true', help='escreve de verdade (padrão: dry-run)')
    ap.add_argument('--cta-type', default='', choices=['', 'pergunta_ab', 'opiniao_direta', 'desafio'],
                    help="cta_type das falas (padrão: vazio; 'experiencia' saiu da lista válida na PF-1)")
    args = ap.parse_args()

    url = target_url()
    guard_write(url, args.commit)
    banner(url, args.commit, f'INSERT de até {len(FALAS)} falas com speech_role=mother em `speeches`')

    token = auth(url)
    require_field(token, 'speeches', 'speech_role', url=url)
    require_enum_value(token, 'speeches', 'speech_role', 'mother', url=url)

    # Aviso de ordem de rollout: sem a Mother Selfie ATIVA, a cena de mãe cai na
    # Daughter Selfie (texto de filha em cena de mãe). Não bloqueia — o import em si
    # é inofensivo, e o dry-run tem que rodar em qualquer ordem.
    specs = get_all(token, 'technical_specs',
                    {'filter': 'camera_type="companion"', 'fields': 'id,name,status,companion_role'}, url=url)
    maes = [s for s in specs if (s.get('companion_role') or '') == 'mother' and s.get('status') == 'active']
    if maes:
        print(f'Spec companion de mãe ativa: "{maes[0]["name"]}" ({maes[0]["id"]}) ✅')
    else:
        print('⚠️  ATENÇÃO: nenhuma technical_specs ATIVA com companion_role="mother".\n'
              '    Enquanto ela não existir, as cenas de mãe caem na Daughter Selfie\n'
              '    (texto que descreve uma filha de 25-32 anos numa cena de mãe idosa).')
    print()

    existentes = get_all(token, 'speeches', {'fields': 'id,speech_text,speech_code,owner,speech_role'}, url=url)
    textos = {(r.get('speech_text') or '').strip() for r in existentes}
    codigos = {r.get('speech_code') for r in existentes}
    ja_mother = [r for r in existentes if r.get('speech_role') == 'mother']
    owner = next((r.get('owner') for r in existentes if r.get('owner')), None)

    print(f'speeches no ambiente: {len(existentes)} | já com speech_role=mother: {len(ja_mother)}')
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
              f'cta_type={rec.get("cta_type", "(vazio)")}  "{rec["speech_text"]}"')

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
        except Exception as e:  # noqa: BLE001 — abortar em QUALQUER erro do primeiro insert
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
                          {'filter': 'speech_role="mother" && status="active"', 'fields': 'id,speech_code'},
                          url=url)
    print(f'\nConferência: {len(conferencia)} falas ativas com speech_role=mother neste ambiente.')


if __name__ == '__main__':
    main()
