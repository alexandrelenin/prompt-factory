from colleague_import.router import (
    ARCHETYPES, SLOTS, affinity, slot_preference,
)


def test_oito_arquetipos_em_ordem_fixa():
    assert ARCHETYPES == ['magnata', 'medico', 'vinhateiro', 'escritor',
                          'chef', 'musico', 'carpinteiro', 'arquiteto']


def test_afinidade_reconhece_pistas_de_cena():
    assert affinity('leaning against an infinity pool at a 5-star resort') == ['magnata']
    assert affinity('in a sunlit vineyard among the barrels') == ['vinhateiro']
    assert affinity('at a workbench covered in sawdust') == ['carpinteiro']
    assert affinity('in a professional kitchen of a fine restaurant') == ['chef']


def test_cena_generica_nao_tem_afinidade():
    assert affinity('standing by a large window at golden hour') == []


def test_afinidade_ambigua_devolve_todos_na_ordem_canonica():
    hits = affinity('a luxury penthouse library with tall bookshelves')
    assert hits == ['magnata', 'escritor']


def test_slot_preference_sempre_devolve_os_cinco():
    for fala, tag in [('¿Me extrañas?', ''), ('Le pido a Dios paz.', ''),
                      ('Nada demais.', '🔥 PROVOCAÇÃO'), ('', '')]:
        prefs = slot_preference(fala, tag)
        assert sorted(prefs) == sorted(SLOTS)


def test_slot_preference_pergunta_prefere_11h():
    assert slot_preference('¿Alguna vez sentiste esto?', '')[0] == '11:00'


def test_slot_preference_fe_prefere_08h():
    assert slot_preference('Le pido a Dios que el perdón abre puertas.', '')[0] == '08:00'


def test_slot_preference_provocacao_prefere_20h():
    assert slot_preference('Tienes esa forma de mirarme.', '🔥 PROVOCAÇÃO')[0] == '20:00'
