import importlib.util
import os
import pytest

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
CLI = os.path.join(ROOT, 'scripts', 'import-colleague-prompts.py')


def _load():
    spec = importlib.util.spec_from_file_location('cli', CLI)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


PERSONA = {'appearance': 'Um homem.', 'hair': 'Cabelo grisalho.',
           'negative_rules': 'Never change face.'}
PAGE = {'page_id': 'PG1', 'persona_id': 'PS1', 'owner': 'OW1', 'persona': PERSONA}
BLOCKS = {'persona': 'do colega', 'cenario': 'BBB', 'wardrobe': 'CCC',
          'technical': 'EEE', 'negative': 'FFF'}


def test_to_payload_troca_arquetipo_por_ids_e_monta_o_prompt():
    mod = _load()
    rec = {'page_archetype': 'magnata', '_blocks': BLOCKS, '_fala': 'Hola.',
           'caption': 'Y', 'post_slot': '08:00#1', 'production_date': '2026-08-01',
           'status': 'generated', 'notes': 'tag', '_code': 'COL-CAMP-001'}
    p = mod.to_payload(rec, PAGE)
    assert p['page_id'] == 'PG1' and p['persona_id'] == 'PS1' and p['owner'] == 'OW1'
    assert 'page_archetype' not in p
    assert not any(k.startswith('_') for k in p)
    # prompt montado com a persona da página, não com a do colega
    assert '**persona:** Um homem. Cabelo grisalho.' in p['final_prompt']
    assert 'do colega' not in p['final_prompt']
    assert '**negative_rules:** FFF Never change face.' in p['final_prompt']
    assert '**fala:**\n"Hola."' in p['final_prompt']


def test_to_payload_de_imagem_nao_manda_persona_id():
    """image_prompts não tem campo persona_id (tem persona_code, que já vem no registro)."""
    mod = _load()
    rec = {'page_archetype': 'chef', 'code': 'IMG-C-001', 'title': 'T',
           'persona_code': 'COL-IMAG-001', 'image_kind': 'photo', 'prompt': 'P',
           'caption': 'C', 'production_date': '2026-08-01', 'status': 'generated',
           '_code': 'COL-IMAG-001'}
    p = mod.to_payload(rec, PAGE)
    assert 'persona_id' not in p
    assert p['page_id'] == 'PG1' and p['owner'] == 'OW1'


def test_resolve_pages_aborta_se_faltar_arquetipo(monkeypatch):
    mod = _load()
    monkeypatch.setattr(mod, 'http', lambda *a, **k: {'items': []})
    with pytest.raises(SystemExit):
        mod.resolve_pages('http://pb', 'tok', False)
