import os
import pytest
from colleague_import.parser import parse_all
from colleague_import.slicer import slice_video, blocks_from_spans, SliceError

DOCS = os.path.join(os.path.dirname(__file__), '..', '..', 'docs')

ATLETICO = (
    'A realistic cinematic close-up video of a man, 45 years old. '
    'Must look like a real person filmed on an iPhone, never CGI. '
    'The shot stays tightly on his face and upper shoulders; his hands are completely out of frame. '
    'Wearing a charcoal fitted athletic henley, misty mountain overlook at dawn with peaks bokeh behind him. '
    'Intimate close-up framing, shallow depth of field, warm cinematic lighting. '
    'The background has absolutely NO readable text, NO logos anywhere in the scene. '
    'He is speaking naturally and softly to the camera, filmed on iPhone. '
    'Never CGI, hands completely out of frame, never visible at any moment.'
)


def test_spans_cobrem_o_prompt_inteiro_sem_buraco():
    spans = slice_video(ATLETICO, 'atletico')
    assert spans[0][0] == 0
    assert spans[-1][1] == len(ATLETICO)
    for (_, end_a, _), (start_b, _, _) in zip(spans, spans[1:]):
        assert end_a == start_b


def test_invariante_remontagem_devolve_o_original():
    spans = slice_video(ATLETICO, 'atletico')
    assert ''.join(ATLETICO[s:e] for s, e, _ in spans) == ATLETICO


def test_blocos_saem_com_o_conteudo_certo():
    blocks = blocks_from_spans(ATLETICO, slice_video(ATLETICO, 'atletico'))
    assert blocks['persona'].startswith('A realistic cinematic close-up video')
    assert blocks['persona'].endswith('never CGI.')
    assert blocks['wardrobe'] == 'Wearing a charcoal fitted athletic henley'   # vírgula aparada
    assert blocks['cenario'].startswith('misty mountain overlook at dawn')
    assert 'shallow depth of field' in blocks['technical']
    assert 'NO readable text' in blocks['negative']
    assert 'hands completely out of frame' in blocks['negative']


def test_ancora_ausente_levanta_slice_error():
    with pytest.raises(SliceError):
        slice_video('A prompt with no anchors at all.', 'atletico')


def test_todos_os_1500_prompts_de_video_passam_a_invariante():
    """O teste que realmente importa: roda contra os arquivos de verdade."""
    falhas = []
    for item in parse_all(DOCS):
        if item['kind'] != 'video':
            continue
        p = item['prompt']
        try:
            spans = slice_video(p, item['file_key'])
            assert spans[0][0] == 0 and spans[-1][1] == len(p)
            assert ''.join(p[s:e] for s, e, _ in spans) == p
            blocks = blocks_from_spans(p, spans)
            assert all(blocks.get(b) for b in
                       ('persona', 'cenario', 'wardrobe', 'technical', 'negative'))
        except Exception as exc:
            falhas.append(f"{item['code']}: {exc}")
    assert falhas == [], f'{len(falhas)} prompt(s) falharam: {falhas[:5]}'
