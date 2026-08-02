import os
import pytest
from colleague_import.parser import parse_file, parse_all, FILES

DOCS = os.path.join(os.path.dirname(__file__), '..', '..', 'docs')

VIDEO_SAMPLE = '''# cabeçalho qualquer

---

[PROMPT 001]
💬 FALA DE 7S: "Le pido a Dios que el perdón abre puertas. Comenta "YO CREO" hoy."
🎨 PROMPT: A realistic cinematic close-up video of a man. He is wearing a navy blazer, seated on a sofa.

[PROMPT 002] — [🔥 PROVOCAÇÃO]
💬 FALA DE 7S: "No sé qué me hiciste hoy."
🎨 PROMPT: Another prompt entirely.
'''


def test_parse_file_extrai_fala_prompt_e_tag():
    items = parse_file(VIDEO_SAMPLE, 'concorrente', 'video')
    assert len(items) == 2
    assert items[0]['n'] == 1
    assert items[0]['code'] == 'COL-CONC-001'
    assert items[0]['tag'] == ''
    # aspas internas preservadas, aspas externas removidas
    assert items[0]['fala'] == 'Le pido a Dios que el perdón abre puertas. Comenta "YO CREO" hoy.'
    assert items[0]['prompt'].startswith('A realistic cinematic close-up')
    assert items[1]['tag'] == '🔥 PROVOCAÇÃO'


def test_parse_file_exige_fala_em_video():
    sem_fala = '[PROMPT 001]\n🎨 PROMPT: X\n'
    with pytest.raises(ValueError, match='FALA'):
        parse_file(sem_fala, 'concorrente', 'video')


def test_parse_file_nao_exige_fala_em_imagem():
    sem_fala = '[PROMPT 001]\n🎨 PROMPT: X\n'
    items = parse_file(sem_fala, 'imagem', 'image')
    assert items[0]['fala'] == ''


def test_parse_all_le_os_quatro_arquivos_reais():
    items = parse_all(DOCS)
    assert len(items) == 2000
    assert len([i for i in items if i['kind'] == 'video']) == 1500
    assert len([i for i in items if i['kind'] == 'image']) == 500
    # todo item tem prompt; todo vídeo tem fala
    assert all(i['prompt'] for i in items)
    assert all(i['fala'] for i in items if i['kind'] == 'video')
    # códigos únicos
    assert len({i['code'] for i in items}) == 2000
