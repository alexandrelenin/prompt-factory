import collections
import os
from colleague_import.parser import parse_all
from colleague_import.router import ARCHETYPES, SLOTS
from colleague_import.scheduler import schedule_videos, schedule_images, START_DATE

DOCS = os.path.join(os.path.dirname(__file__), '..', '..', 'docs')


def _videos():
    return [i for i in parse_all(DOCS) if i['kind'] == 'video']


def _images():
    return [i for i in parse_all(DOCS) if i['kind'] == 'image']


def test_agenda_todos_os_1500_videos():
    out = schedule_videos(_videos())
    assert len(out) == 1500
    assert all(o['page_archetype'] in ARCHETYPES for o in out)
    assert all(o['slot'] in SLOTS for o in out)


def test_nenhuma_colisao_de_arquetipo_slot_dia():
    out = schedule_videos(_videos())
    chaves = [(o['page_archetype'], o['slot'], o['date']) for o in out]
    assert len(set(chaves)) == len(chaves)


def test_quarenta_por_dia_menos_o_ultimo():
    out = schedule_videos(_videos())
    por_dia = collections.Counter(o['date'] for o in out)
    dias = sorted(por_dia)
    assert dias[0] == START_DATE
    assert dias[-1] == '2026-09-07'
    assert len(dias) == 38
    assert all(por_dia[d] == 40 for d in dias[:-1])
    assert por_dia[dias[-1]] == 20


def test_imagens_32_por_dia_ate_16_08():
    out = schedule_images(_images())
    por_dia = collections.Counter(o['date'] for o in out)
    dias = sorted(por_dia)
    assert len(out) == 500
    assert dias[0] == START_DATE and dias[-1] == '2026-08-16'
    assert all(por_dia[d] == 32 for d in dias[:-1])
    assert por_dia[dias[-1]] == 20


def test_carga_equilibrada_entre_as_paginas():
    out = schedule_videos(_videos())
    por_pagina = collections.Counter(o['page_archetype'] for o in out)
    assert max(por_pagina.values()) - min(por_pagina.values()) <= 1


def test_e_deterministico():
    a = [(o['code'], o['page_archetype'], o['slot'], o['date']) for o in schedule_videos(_videos())]
    b = [(o['code'], o['page_archetype'], o['slot'], o['date']) for o in schedule_videos(_videos())]
    assert a == b


def test_afinidade_forte_e_respeitada_na_maioria():
    """Não é garantia por item (a cota manda), mas tem que valer pra maioria
    dos arquétipos raros, que não competem por vaga."""
    out = {o['code']: o for o in schedule_videos(_videos())}
    from colleague_import.router import affinity
    raros = ('vinhateiro', 'chef', 'carpinteiro', 'arquiteto', 'medico', 'musico')
    total = acertos = 0
    for item in _videos():
        hits = [h for h in affinity(item['prompt']) if h in raros]
        if len(hits) == 1:
            total += 1
            acertos += out[item['code']]['page_archetype'] == hits[0]
    assert total > 50, 'amostra pequena demais para o teste valer'
    assert acertos / total > 0.9
