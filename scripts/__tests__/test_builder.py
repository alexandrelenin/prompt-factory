import json
import os
import subprocess
from colleague_import.builder import (
    build_final_prompt, build_video_record, build_image_record, IMPORT_TAG,
)
from colleague_import.parser import parse_all
from colleague_import.slicer import slice_video, blocks_from_spans

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
DOCS = os.path.join(ROOT, 'docs')

ITEM = {
    'code': 'COL-CAMP-001', 'file_key': 'campeoes', 'kind': 'video', 'n': 1, 'tag': '',
    'fala': 'Comenta "AMÉN" si confías.', 'prompt': 'ignored here',
    'page_archetype': 'magnata', 'slot': '08:00', 'date': '2026-08-01', 'seq': 1,
}
BLOCKS = {'persona': 'AAA', 'cenario': 'BBB', 'wardrobe': 'CCC',
          'technical': 'EEE', 'negative': 'FFF'}


def test_final_prompt_tem_os_rotulos_do_padrao():
    txt = build_final_prompt(ITEM, BLOCKS)
    for marker in ('# Prompt Veo3 —', '**persona_id:**', '**tipo:** solo',
                   '**persona:** AAA', '**cenario:** BBB', '**wardrobe:** CCC',
                   '**idioma:** Español', '**fala:**',
                   '**technical_specifications:**', '**negative_rules:** FFF'):
        assert marker in txt, marker


def test_registro_de_video_tem_os_campos_da_colecao():
    r = build_video_record(ITEM, 0, BLOCKS)
    assert r['post_slot'] == '08:00#1'
    assert r['production_date'] == '2026-08-01'
    # 'pending' (como estava no plano) não é opção do select da coleção
    assert r['status'] == 'generated'
    assert r['notes'] == IMPORT_TAG
    assert r['page_archetype'] == 'magnata'
    assert 'page_id' not in r, 'ids são resolvidos no push, não no build'
    assert r['caption'].startswith('Comenta "AMÉN" si confías.')
    # o prompt é montado no push (precisa da persona do ambiente alvo)
    assert 'final_prompt' not in r
    assert r['_blocks'] == BLOCKS


def test_persona_da_pagina_substitui_a_do_colega():
    persona = {'appearance': 'Italian businessman.', 'hair': 'Silver hair.',
               'eyes': 'Green eyes.', 'body': '', 'beard': None,
               'skin_texture': 'Real skin.',
               'negative_rules': 'Never change face.'}
    txt = build_final_prompt(ITEM, BLOCKS, persona)
    # aparência: os 6 campos juntos, sem os vazios (espelho de personaAppearance)
    assert '**persona:** Italian businessman. Silver hair. Green eyes. Real skin.' in txt
    assert 'AAA' not in txt, 'a persona do colega não entra quando há persona da página'
    # negative: o do colega + as regras de identidade da persona
    assert '**negative_rules:** FFF Never change face.' in txt
    # o resto continua sendo o texto do colega
    assert '**cenario:** BBB' in txt and '**wardrobe:** CCC' in txt


def test_registro_de_imagem_usa_prefixo_de_rollback():
    item = {**ITEM, 'kind': 'image', 'fala': '', 'file_key': 'imagem',
            'prompt': 'A realistic close-up portrait photo of a man.'}
    r = build_image_record(item, 0)
    assert r['code'].startswith('IMG-C-')
    assert r['image_kind'] == 'photo'
    assert r['prompt'].endswith('A realistic close-up portrait photo of a man.')
    assert r['caption']


def test_parse_prompt_blocks_do_app_le_o_que_geramos():
    """Teste de contrato: roda o parsePromptBlocks() REAL (JS) sobre um
    final_prompt nosso. É o que o botão JSON-vídeos vai usar."""
    txt = build_final_prompt(ITEM, BLOCKS)
    script = (
        "import('./src/lib/exportUtils.js').then(m => {"
        "  let t = ''; process.stdin.on('data', d => t += d);"
        "  process.stdin.on('end', () => "
        "    console.log(JSON.stringify(m.parsePromptBlocks(t))));"
        "})"
    )
    out = subprocess.run(['node', '-e', script], input=txt, capture_output=True,
                         text=True, cwd=ROOT, check=True)
    blocks = json.loads(out.stdout)
    assert blocks == {'persona': 'AAA', 'cenario': 'BBB', 'wardrobe': 'CCC',
                      'speech': 'Comenta "AMÉN" si confías.',
                      'technical': 'EEE', 'negative': 'FFF'}


def test_contrato_vale_para_uma_amostra_real():
    videos = [i for i in parse_all(DOCS) if i['kind'] == 'video']
    for item in videos[:5] + videos[700:705] + videos[1400:1405]:
        blocks = blocks_from_spans(item['prompt'], slice_video(item['prompt'], item['file_key']))
        txt = build_final_prompt({**item, 'page_archetype': 'magnata', 'slot': '08:00',
                                  'date': '2026-08-01', 'seq': 1}, blocks)
        for marker in ('**persona:**', '**cenario:**', '**wardrobe:**',
                       '**technical_specifications:**', '**negative_rules:**'):
            assert marker in txt
