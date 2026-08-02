import os
import re
from colleague_import.captions import (
    HASHTAG_SETS, CAPTION_TEMPLATES, caption_from_fala, caption_from_templates,
)

ENGINE = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'lib', 'promptEngine.js')


def test_caption_from_fala_usa_a_fala_e_hashtags():
    cap = caption_from_fala('Comenta "AMÉN" si crees.', 0)
    assert cap.startswith('Comenta "AMÉN" si crees.')
    assert cap.endswith(HASHTAG_SETS[0])
    assert '\n\n.\n.\n.\n' in cap


def test_caption_from_fala_e_deterministico_por_indice():
    assert caption_from_fala('x', 3) == caption_from_fala('x', 3)
    assert caption_from_fala('x', 0) != caption_from_fala('x', 1)


def test_caption_from_templates_monta_hook_cta_hashtags():
    cap = caption_from_templates('romance', 0)
    t = CAPTION_TEMPLATES['romance'][0]
    assert cap == f"{t['hook']}\n\n{t['cta']}\n\n.\n.\n.\n{HASHTAG_SETS[0]}"


def test_categoria_desconhecida_cai_no_default():
    assert caption_from_templates('inexistente', 0) == caption_from_templates('conexão emocional', 0)


def test_espelho_das_hashtags_bate_com_o_motor_js():
    """Drift guard: se promptEngine.js mudar os hashtagSets, este teste quebra."""
    src = open(ENGINE, encoding='utf-8').read()
    bloco = re.search(r'const hashtagSets = \[(.*?)\]', src, re.S).group(1)
    do_js = re.findall(r"'([^']*#[^']*)'", bloco)
    assert do_js == HASHTAG_SETS


def test_espelho_dos_templates_bate_com_o_motor_js():
    src = open(ENGINE, encoding='utf-8').read()
    bloco = re.search(r'const captionTemplates = \{(.*?)\n\}', src, re.S).group(1)
    hooks_js = re.findall(r"\{ hook: '((?:[^'\\]|\\.)*)'", bloco)
    hooks_py = [t['hook'] for cat in CAPTION_TEMPLATES.values() for t in cat]
    assert len(hooks_js) == len(hooks_py)
    assert set(h.replace("\\'", "'") for h in hooks_js) == set(hooks_py)
