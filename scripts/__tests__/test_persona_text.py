"""Trava de drift: o espelho Python da aparência bate com o motor JS.

Recuperado em 07/09/2026 da branch `plan-009-import-colega` antes de ela ser
apagada (item 1 da fila de limpeza, docs/plans/README.md). A versão original
importava de `colleague_import/personas_snapshot.py`, módulo que a `main`
absorveu no `builder.py`; esta importa de lá.

O segundo teste do arquivo original — espelho de sanitizeAppearanceForImage()
— NÃO veio junto: não existe mais contraparte Python que sanitize aparência
para imagem (`grep -rni sanitize scripts/` volta vazio). Guardar espelho de
algo que só existe de um lado é guardar nada.
"""
import os
import re

from colleague_import.builder import _APPEARANCE_FIELDS, persona_appearance

PERSONA_TEXT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'shared', 'personaText.js')


def test_espelho_da_ordem_de_campos_bate_com_personaAppearance_js():
    """persona_appearance() (builder.py) espelha personaAppearance()
    (src/shared/personaText.js) — mesma ordem de campos, mesmo separador.

    Importa porque o `final_prompt` que o import do colega monta usa este
    espelho: se a fórmula JS mudar de ordem sem o Python acompanhar, o prompt
    importado divergiria em silêncio do que o motor realmente gera."""
    src = open(PERSONA_TEXT, encoding='utf-8').read()
    bloco = re.search(r'export function personaAppearance\(persona\) \{(.*?)\n\}', src, re.S).group(1)
    campos_js = re.findall(r'persona\.(\w+),', bloco)
    assert tuple(campos_js) == _APPEARANCE_FIELDS
    assert ".join(' ')" in bloco


def test_espelho_ignora_campos_vazios_como_o_js():
    """O join do motor descarta falsy; o espelho tem de descartar igual."""
    persona = {'appearance': 'Italian businessman.', 'hair': '', 'beard': None,
               'eyes': 'Green eyes.', 'body': '', 'skin_texture': 'Real skin.'}
    assert persona_appearance(persona) == 'Italian businessman. Green eyes. Real skin.'
