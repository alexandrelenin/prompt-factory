import importlib.util
import json
import os

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
CLI = os.path.join(ROOT, 'scripts', 'import-colleague-prompts.py')


def _load():
    spec = importlib.util.spec_from_file_location('cli', CLI)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_draft_tem_1500_videos_e_500_imagens():
    draft = _load().build_draft(os.path.join(ROOT, 'docs'))
    assert len(draft['videos']) == 1500
    assert len(draft['images']) == 500


def test_todo_video_tem_os_cinco_blocos_fatiados():
    """O `final_prompt` é montado no push (depende da persona do alvo); o draft
    carrega as fatias, e é delas que ele sai."""
    draft = _load().build_draft(os.path.join(ROOT, 'docs'))
    for r in draft['videos']:
        for bloco in ('persona', 'cenario', 'wardrobe', 'technical', 'negative'):
            assert r['_blocks'].get(bloco), f"{r['_code']} sem bloco {bloco}"
        assert r['_fala']


def test_montagem_do_prompt_tem_os_rotulos_do_padrao():
    mod = _load()
    draft = mod.build_draft(os.path.join(ROOT, 'docs'))
    persona = {'appearance': 'X.', 'negative_rules': 'Y.'}
    page = {'page_id': 'PG', 'persona_id': 'PS', 'owner': 'OW', 'persona': persona}
    for r in draft['videos'][:50] + draft['videos'][-50:]:
        txt = mod.to_payload(r, page)['final_prompt']
        for marker in ('**persona:** X.', '**cenario:**', '**wardrobe:**', '**fala:**',
                       '**technical_specifications:**', '**negative_rules:**'):
            assert marker in txt, f"{r['_code']} sem {marker}"


def test_nenhum_id_de_pocketbase_vaza_pro_draft():
    draft = _load().build_draft(os.path.join(ROOT, 'docs'))
    for r in draft['videos'] + draft['images']:
        assert 'page_id' not in r and 'persona_id' not in r and 'owner' not in r


def test_build_e_reproduzivel():
    mod = _load()
    a = json.dumps(mod.build_draft(os.path.join(ROOT, 'docs')), sort_keys=True)
    b = json.dumps(mod.build_draft(os.path.join(ROOT, 'docs')), sort_keys=True)
    assert a == b
