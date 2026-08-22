# Importar os prompts do colega — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Levar os 2000 prompts de `docs/COPIAR_*.md` para dentro do PocketBase, agendados por dia, de modo que os botões de export que já existem cuspam os mesmos 3 artefatos de sempre.

**Architecture:** Um pacote Python puro (`scripts/colleague_import/`) faz parse → fatiamento → roteamento → agendamento e escreve um `draft.json` revisável; um CLI (`scripts/import-colleague-prompts.py`) faz `--build` (offline, sem rede) e `--push` (só POST). O app não é tocado.

**Tech Stack:** Python 3.13 (stdlib + pytest 9), Node 20 (só para um teste de contrato contra `src/lib/exportUtils.js`), PocketBase REST.

**Design:** `docs/plans/009-import-prompts-colega.md` — leia antes de começar.

## Global Constraints

- **Nenhuma mudança em `src/`, `api/` ou `deploy/`.** Este plano é 100% dado. Nenhum deploy.
- **Determinismo total.** Zero `random`, zero `datetime.now()` dentro da lógica. Escolhas variáveis (hashtags, templates de legenda) são por índice: `POOL[i % len(POOL)]`. Rodar `--build` duas vezes tem que gerar um `draft.json` byte-idêntico — é isso que garante que staging e prod recebem exatamente a mesma coisa.
- **O `draft.json` não guarda id de PocketBase.** Guarda `page_archetype` (texto). Os ids de página/persona/owner são resolvidos no `--push` contra o PB alvo, porque **staging e prod têm ids diferentes**.
- **Invariante do fatiamento:** os spans devolvidos por `slice_video()` cobrem `[0, len(prompt))` sem buracos e sem sobreposição, e concatenados devolvem o prompt original caractere por caractere. Um prompt que não satisfaça isso é **rejeitado**, nunca "consertado".
- **Data de início: `2026-08-01`.** Vídeo: 40/dia (8 páginas × 5 slots), 1500 itens → 01/08 a 07/09. Imagem: 32/dia (8 páginas × 4 slots foto), 500 itens → 01/08 a 16/08.
- **Chave de rollback:** vídeo → `notes = "import:colega-2026-07-31"`. Imagem → `code` com prefixo `IMG-C-` (a coleção `image_prompts` **não tem** campo `notes`).
- **Estilo dos scripts:** siga `scripts/import-image-scenes.py` — `argparse`, `urllib.request`, `--dry-run`/`--commit`, auth via `PB_SUPERUSER_EMAIL`/`PB_SUPERUSER_PASSWORD`, `User-Agent` de browser quando a URL contém `readclarito.com`, aborta se o primeiro POST for rejeitado.
- **Rodar os testes:** `python3 -m pytest scripts/__tests__ -q` a partir da raiz do repo.

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `scripts/colleague_import/__init__.py` | vazio (marca o pacote) |
| `scripts/colleague_import/parser.py` | ler os 4 `.md` → 2000 itens crus |
| `scripts/colleague_import/slicer.py` | fatiar o prompt de vídeo em spans + invariante |
| `scripts/colleague_import/captions.py` | espelho dos templates de legenda do motor + montagem da legenda |
| `scripts/colleague_import/router.py` | afinidade cena→arquétipo e tom da fala→slot (funções puras de preferência) |
| `scripts/colleague_import/scheduler.py` | atribuição gulosa com cota: item → (página, slot, data) |
| `scripts/colleague_import/builder.py` | montar `final_prompt` em markdown + payloads das duas coleções |
| `scripts/import-colleague-prompts.py` | CLI `--build` / `--push` |
| `scripts/__tests__/conftest.py` | põe `scripts/` no `sys.path` |
| `scripts/__tests__/test_*.py` | pytest, um arquivo por módulo |
| `docs/plans/009-import-colega.draft.json` | saída do `--build`, commitada |

---

### Task 1: Parser dos 4 arquivos

**Files:**
- Create: `scripts/colleague_import/__init__.py` (vazio)
- Create: `scripts/colleague_import/parser.py`
- Create: `scripts/__tests__/conftest.py`
- Test: `scripts/__tests__/test_parser.py`

**Interfaces:**
- Produces: `FILES: list[tuple[str, str, str]]` (file_key, filename, kind) · `parse_file(text: str, file_key: str, kind: str) -> list[dict]` · `parse_all(docs_dir: str) -> list[dict]`. Cada item é `{'file_key': str, 'kind': 'video'|'image', 'n': int, 'code': str, 'tag': str, 'fala': str, 'prompt': str}`.

- [ ] **Step 1: Escrever o teste que falha**

```python
# scripts/__tests__/conftest.py
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
```

```python
# scripts/__tests__/test_parser.py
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
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `python3 -m pytest scripts/__tests__/test_parser.py -q`
Expected: FAIL com `ModuleNotFoundError: No module named 'colleague_import'`

- [ ] **Step 3: Implementar**

```python
# scripts/colleague_import/parser.py
"""
Lê os 4 arquivos de prompts cedidos pelo colega (docs/COPIAR_*.md) e devolve
itens crus. Nenhuma transformação de conteúdo acontece aqui — só extração.

Formato dos arquivos (verificado nos 2000 itens):
    [PROMPT 001]                      <- ou "[PROMPT 001] — [❤️ CONEXÃO]"
    💬 FALA DE 7S: "..."              <- só nos arquivos de vídeo
    🎨 PROMPT: <parágrafo em inglês>  <- sempre, sempre em uma linha só
"""
import os
import re

# (file_key, nome do arquivo, kind). O file_key vira prefixo do código e escolhe
# a variante de âncoras no slicer — cada arquivo veio de um template diferente.
FILES = [
    ('campeoes',    'COPIAR_500_PROMPTS_VIDEO_CAMPEOES_SEM_MAO_2026-07-25.md',          'video'),
    ('atletico',    'COPIAR_500_PROMPTS_VIDEO_CLOSEUP_ATLETICO_ROMANTICO_2026-07-24.md', 'video'),
    ('concorrente', 'COPIAR_500_PROMPTS_VIDEO_CONCORRENTE_FALAS_2026-07-26.md',         'video'),
    ('imagem',      'COPIAR_500_PROMPTS_IMAGEM_VIRAL_FE_CORACAO_2026-07-13.md',         'image'),
]

_ITEM_RE = re.compile(r'^\[PROMPT (\d+)\](?:\s*—\s*\[(.+?)\])?\s*$', re.M)
_FALA_RE = re.compile(r'^💬 FALA DE 7S:\s*(.+)$', re.M)
_PROMPT_RE = re.compile(r'^🎨 PROMPT:\s*(.+)$', re.M)


def _unquote(s):
    """Remove só o par de aspas mais externo — as falas têm aspas internas
    (Comenta "AMÉN") que precisam sobreviver."""
    s = s.strip()
    if len(s) >= 2 and s[0] == '"' and s[-1] == '"':
        s = s[1:-1]
    return s.strip()


def parse_file(text, file_key, kind):
    items = []
    matches = list(_ITEM_RE.finditer(text))
    for i, m in enumerate(matches):
        body = text[m.end():matches[i + 1].start() if i + 1 < len(matches) else len(text)]
        n = int(m.group(1))
        pm = _PROMPT_RE.search(body)
        if not pm:
            raise ValueError(f'{file_key} #{n:03d}: bloco 🎨 PROMPT ausente')
        fm = _FALA_RE.search(body)
        if kind == 'video' and not fm:
            raise ValueError(f'{file_key} #{n:03d}: bloco 💬 FALA DE 7S ausente')
        items.append({
            'file_key': file_key,
            'kind': kind,
            'n': n,
            'code': f'COL-{file_key[:4].upper()}-{n:03d}',
            'tag': (m.group(2) or '').strip(),
            'fala': _unquote(fm.group(1)) if fm else '',
            'prompt': pm.group(1).strip(),
        })
    return items


def parse_all(docs_dir):
    items = []
    for file_key, filename, kind in FILES:
        path = os.path.join(docs_dir, filename)
        with open(path, encoding='utf-8') as fh:
            batch = parse_file(fh.read(), file_key, kind)
        if len(batch) != 500:
            raise ValueError(f'{filename}: esperados 500 itens, achei {len(batch)}')
        items.extend(batch)
    return items
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `python3 -m pytest scripts/__tests__/test_parser.py -q`
Expected: PASS (4 testes)

- [ ] **Step 5: Commit**

```bash
git add scripts/colleague_import/__init__.py scripts/colleague_import/parser.py scripts/__tests__/conftest.py scripts/__tests__/test_parser.py
git commit -m "feat(import): parser dos 4 arquivos de prompts do colega (009)"
```

---

### Task 2: Slicer dos prompts de vídeo

**Files:**
- Create: `scripts/colleague_import/slicer.py`
- Test: `scripts/__tests__/test_slicer.py`

**Interfaces:**
- Consumes: `parse_all()` da Task 1.
- Produces: `SliceError(Exception)` · `slice_video(prompt: str, file_key: str) -> list[tuple[int, int, str]]` (spans `(start, end, block_name)` em ordem, cobrindo o prompt inteiro; `block_name` ∈ `persona|cenario|wardrobe|technical|negative`) · `blocks_from_spans(prompt: str, spans) -> dict[str, str]` (junta os spans de cada bloco com `' '` e apara espaço e vírgula final).

As âncoras abaixo foram medidas nos 1500 prompts de vídeo — cada uma aparece em 500/500 do seu arquivo. `atletico` usa um template diferente dos outros dois.

- [ ] **Step 1: Escrever o teste que falha**

```python
# scripts/__tests__/test_slicer.py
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
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `python3 -m pytest scripts/__tests__/test_slicer.py -q`
Expected: FAIL com `ModuleNotFoundError: No module named 'colleague_import.slicer'`

- [ ] **Step 3: Implementar**

```python
# scripts/colleague_import/slicer.py
"""
Fatia o parágrafo monolítico do colega nos blocos do padrão da casa.

NÃO reescreve nada: devolve SPANS (índices) do texto original. Concatenar os
spans na ordem devolve o prompt caractere por caractere — é isso que a
invariante testa. Um bloco pode ter mais de um span, porque no original o
"negative" aparece no meio (a regra de fundo sem texto) e de novo no fim.

As âncoras abaixo foram medidas: cada uma aparece em 500/500 dos prompts do
seu arquivo. `atletico` veio de um template diferente de `campeoes`/`concorrente`.
"""
import re


class SliceError(Exception):
    pass


# Cada âncora marca o INÍCIO de um span novo. O texto antes da primeira âncora
# é a persona. A ordem da lista é a ordem em que elas aparecem no prompt.
_ANCHORS = {
    'campeoes': [
        (re.compile(r'CRITICAL MANDATORY RULE'), 'technical'),
        (re.compile(r'He is wearing\b'), 'wardrobe'),
        (re.compile(r'Shallow depth of field'), 'technical'),
        (re.compile(r'The background has absolutely NO'), 'negative'),
        (re.compile(r'He speaks naturally'), 'technical'),
        (re.compile(r'Never CGI\.'), 'negative'),
    ],
    'atletico': [
        (re.compile(r'The shot stays tightly'), 'technical'),
        (re.compile(r'Wearing\b'), 'wardrobe'),
        (re.compile(r'Intimate close-up framing'), 'technical'),
        (re.compile(r'The background has absolutely NO'), 'negative'),
        (re.compile(r'He is speaking naturally'), 'technical'),
        (re.compile(r'Never CGI,'), 'negative'),
    ],
}
_ANCHORS['concorrente'] = _ANCHORS['campeoes']

# Onde cortar a frase "wearing X, <lugar>" entre roupa e cenário.
#  - campeoes/concorrente: a roupa tem vírgulas, então o corte é na vírgula
#    seguida de uma palavra de lugar/postura (500/500).
#  - atletico: o trecho tem exatamente UMA vírgula (500/500), então corta nela.
_PLACE_WORDS = (
    r'(?=(?:seated|standing|leaning|sitting|resting|reclining|walking|in |at |on |'
    r'by |near |inside|outside|overlooking|beside|against|surrounded|with the)\b)'
)
_SPLIT_RE = {
    'campeoes': re.compile(r',\s+' + _PLACE_WORDS),
    'concorrente': re.compile(r',\s+' + _PLACE_WORDS),
    'atletico': re.compile(r',\s+'),
}


def slice_video(prompt, file_key):
    anchors = _ANCHORS.get(file_key)
    if anchors is None:
        raise SliceError(f'file_key sem âncoras definidas: {file_key}')

    cuts = [(0, 'persona')]
    for rx, block in anchors:
        m = rx.search(prompt)
        if not m:
            raise SliceError(f'âncora ausente ({file_key}): {rx.pattern}')
        if m.start() <= cuts[-1][0]:
            raise SliceError(f'âncoras fora de ordem ({file_key}): {rx.pattern}')
        cuts.append((m.start(), block))

    # Separa wardrobe|cenario dentro do span da roupa.
    w = next(i for i, (_, b) in enumerate(cuts) if b == 'wardrobe')
    w_start = cuts[w][0]
    w_end = cuts[w + 1][0]
    sp = _SPLIT_RE[file_key].search(prompt, w_start, w_end)
    if not sp:
        raise SliceError(f'corte roupa/cenário não encontrado ({file_key})')
    # +1 deixa a vírgula no fim da roupa; blocks_from_spans a apara na renderização.
    cuts.insert(w + 1, (sp.start() + 1, 'cenario'))

    return [(start, cuts[i + 1][0] if i + 1 < len(cuts) else len(prompt), block)
            for i, (start, block) in enumerate(cuts)]


def blocks_from_spans(prompt, spans):
    out = {}
    for start, end, block in spans:
        piece = prompt[start:end].strip().rstrip(',').strip()
        out[block] = f'{out[block]} {piece}'.strip() if block in out else piece
    return out
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `python3 -m pytest scripts/__tests__/test_slicer.py -q`
Expected: PASS (5 testes). O último deve reportar 1500 prompts sem nenhuma falha.

- [ ] **Step 5: Commit**

```bash
git add scripts/colleague_import/slicer.py scripts/__tests__/test_slicer.py
git commit -m "feat(import): slicer com invariante de remontagem, 1500/1500 (009)"
```

---

### Task 3: Legendas

**Files:**
- Create: `scripts/colleague_import/captions.py`
- Test: `scripts/__tests__/test_captions.py`

**Interfaces:**
- Produces: `HASHTAG_SETS: list[str]` · `CAPTION_TEMPLATES: dict[str, list[dict]]` · `caption_from_fala(fala: str, idx: int) -> str` · `caption_from_templates(category: str, idx: int) -> str`

Decisão D-2: a legenda de vídeo é a fala do colega + hashtags (a fala já traz o CTA campeão). As 500 imagens não têm fala, então caem nos templates do motor. `HASHTAG_SETS` e `CAPTION_TEMPLATES` são **espelho** de `src/lib/promptEngine.js` — o teste de drift falha se o JS mudar.

- [ ] **Step 1: Escrever o teste que falha**

```python
# scripts/__tests__/test_captions.py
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
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `python3 -m pytest scripts/__tests__/test_captions.py -q`
Expected: FAIL com `ModuleNotFoundError: No module named 'colleague_import.captions'`

- [ ] **Step 3: Implementar**

Copie os valores **literalmente** de `src/lib/promptEngine.js` (`captionTemplates`, linhas ~23-80, e `hashtagSets`, linhas ~82-91). Não reescreva, não traduza, não "melhore" — os testes de drift comparam string por string.

```python
# scripts/colleague_import/captions.py
"""
Montagem das legendas dos prompts importados.

D-2: legenda de VÍDEO = a fala do colega + hashtags (a fala já traz gancho e
CTA de palavra-chave, que é o padrão dessas páginas). As 500 IMAGENS não têm
fala, então usam os templates do motor.

CAPTION_TEMPLATES e HASHTAG_SETS são espelho de src/lib/promptEngine.js.
Não edite aqui sem editar lá — test_captions.py quebra se divergirem.
"""

HASHTAG_SETS = [
    # ... copiar as 8 strings de hashtagSets, na mesma ordem ...
]

CAPTION_TEMPLATES = {
    'conexão emocional': [
        {'hook': '...', 'cta': '...'},
        # ... copiar as 6 entradas ...
    ],
    # ... 'curiosidade', 'romance', 'sedução leve', 'vulnerabilidade',
    #     'nostalgia', 'pergunta direta' ...
}

_DEFAULT_CATEGORY = 'conexão emocional'
_SEPARATOR = '\n\n.\n.\n.\n'


def caption_from_fala(fala, idx):
    return f'{fala.strip()}{_SEPARATOR}{HASHTAG_SETS[idx % len(HASHTAG_SETS)]}'


def caption_from_templates(category, idx):
    pool = CAPTION_TEMPLATES.get(category) or CAPTION_TEMPLATES[_DEFAULT_CATEGORY]
    t = pool[idx % len(pool)]
    return f"{t['hook']}\n\n{t['cta']}{_SEPARATOR}{HASHTAG_SETS[idx % len(HASHTAG_SETS)]}"
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `python3 -m pytest scripts/__tests__/test_captions.py -q`
Expected: PASS (6 testes)

- [ ] **Step 5: Commit**

```bash
git add scripts/colleague_import/captions.py scripts/__tests__/test_captions.py
git commit -m "feat(import): legendas (fala+hashtags p/ vídeo, templates p/ imagem) (009)"
```

---

### Task 4: Roteamento — afinidade de cena e tom da fala

**Files:**
- Create: `scripts/colleague_import/router.py`
- Test: `scripts/__tests__/test_router.py`

**Interfaces:**
- Produces: `ARCHETYPES: list[str]` (os 8, em ordem fixa) · `ARCHETYPE_CUES: dict[str, re.Pattern]` · `SLOTS: list[str]` (`['08:00','11:00','14:00','17:00','20:00']`) · `affinity(scene_text: str) -> list[str]` (arquétipos que casam, na ordem de `ARCHETYPES`; `[]` se nenhum) · `slot_preference(fala: str, tag: str) -> list[str]` (slots do mais pro menos preferido, **sempre os 5**, nunca vazio).

Cobertura medida nos 2000 prompts: 601 (30%) casam com pelo menos um arquétipo, sendo **493 em `magnata`** — muito acima da cota dele (~187 no período). Os outros 1399 não têm pista nenhuma (cenas genéricas: janela, varanda, jardim, sala). Ou seja: a afinidade é um empurrãozinho, não uma classificação. O scheduler (Task 5) é quem resolve o excesso.

- [ ] **Step 1: Escrever o teste que falha**

```python
# scripts/__tests__/test_router.py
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
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `python3 -m pytest scripts/__tests__/test_router.py -q`
Expected: FAIL com `ModuleNotFoundError: No module named 'colleague_import.router'`

- [ ] **Step 3: Implementar**

```python
# scripts/colleague_import/router.py
"""
Preferências de roteamento — funções PURAS que só opinam. Quem decide de fato,
respeitando as cotas, é o scheduler.

D-3: o texto do prompt não é tocado; a afinidade só escolhe a página cujo
arquétipo combina com a cena descrita.
"""
import re

# Ordem canônica — usada para desempate determinístico em toda a pipeline.
ARCHETYPES = ['magnata', 'medico', 'vinhateiro', 'escritor',
              'chef', 'musico', 'carpinteiro', 'arquiteto']

ARCHETYPE_CUES = {
    'magnata': re.compile(
        r'penthouse|yacht|resort|infinity pool|luxury|upscale|skyline|chesterfield|'
        r'private (?:lounge|club|jet)|first-class|marina', re.I),
    'medico': re.compile(r'\bclinic|hospital|scrubs|medical|stethoscope|consult', re.I),
    'vinhateiro': re.compile(r'vineyard|winery|wine cellar|barrel', re.I),
    'escritor': re.compile(
        r'\blibrar|\bstudy\b|bookshel|\bbooks\b|manuscript|writing desk|typewriter|journal', re.I),
    'chef': re.compile(r'\bkitchen|restaurant|\bchef\b|cooking|culinary|bistro', re.I),
    'musico': re.compile(r'\bpiano|guitar|recording studio|vinyl|\bmusic', re.I),
    'carpinteiro': re.compile(r'workshop|woodwork|sawdust|carpent|workbench', re.I),
    'arquiteto': re.compile(r'drafting|blueprint|architect|atelier|\bloft\b|drawing board', re.I),
}

SLOTS = ['08:00', '11:00', '14:00', '17:00', '20:00']

# Pistas de tom → slot preferido. A ordem desta lista é a prioridade de teste.
_TONE_CUES = [
    ('20:00', re.compile(r'🔥|provoca|mirada|calma|tensión|deseo|piel|prohibid', re.I)),
    ('11:00', re.compile(r'¿|\bdime\b|responde|pregunta', re.I)),
    ('08:00', re.compile(r'\bDios\b|\bfe\b|perdón|gratitud|bendi|amén|oración', re.I)),
    ('14:00', re.compile(r'recuerd|extraño|aprendí|pasado|años', re.I)),
    ('17:00', re.compile(r'amor|corazón|te quiero|contigo', re.I)),
]


def affinity(scene_text):
    return [a for a in ARCHETYPES if ARCHETYPE_CUES[a].search(scene_text or '')]


def slot_preference(fala, tag):
    text = f'{tag} {fala}'
    prefs = []
    for slot, rx in _TONE_CUES:
        if rx.search(text) and slot not in prefs:
            prefs.append(slot)
    # completa com o resto, na ordem canônica, para nunca devolver lista parcial
    prefs.extend(s for s in SLOTS if s not in prefs)
    return prefs
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `python3 -m pytest scripts/__tests__/test_router.py -q`
Expected: PASS (8 testes)

- [ ] **Step 5: Commit**

```bash
git add scripts/colleague_import/router.py scripts/__tests__/test_router.py
git commit -m "feat(import): roteamento por afinidade de cena e tom da fala (009)"
```

---

### Task 5: Agendador com cotas

**Files:**
- Create: `scripts/colleague_import/scheduler.py`
- Test: `scripts/__tests__/test_scheduler.py`

**Interfaces:**
- Consumes: `affinity()`, `slot_preference()`, `ARCHETYPES`, `SLOTS` da Task 4.
- Produces: `START_DATE = '2026-08-01'` · `schedule_videos(items: list[dict]) -> list[dict]` · `schedule_images(items: list[dict]) -> list[dict]`. Cada um devolve os itens **com** as chaves novas `page_archetype: str`, `slot: str` (só vídeo), `date: str` (`YYYY-MM-DD`), `seq: int` (sequência dentro do slot, sempre 1 aqui).

Regras: 8 arquétipos × 5 slots = 40 vídeos/dia; 8 × 4 = 32 imagens/dia. Cada (arquétipo, slot, dia) recebe **no máximo 1** vídeo. O guloso percorre primeiro os itens com afinidade (menos ambíguos antes), coloca cada um na primeira vaga do arquétipo preferido no slot preferido; o que sobrar vai pra vaga livre mais antiga, em ordem canônica.

- [ ] **Step 1: Escrever o teste que falha**

```python
# scripts/__tests__/test_scheduler.py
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
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `python3 -m pytest scripts/__tests__/test_scheduler.py -q`
Expected: FAIL com `ModuleNotFoundError: No module named 'colleague_import.scheduler'`

- [ ] **Step 3: Implementar**

```python
# scripts/colleague_import/scheduler.py
"""
Atribui (página, slot, dia) a cada item, respeitando cota fixa por página.

A afinidade é preferência, não regra: cada arquétipo tem exatamente 1 vaga por
slot por dia. Itens com afinidade rara (chef, carpinteiro…) são colocados
primeiro, porque quase não competem; `magnata` é o mais disputado (493
candidatos para ~187 vagas) e o excedente escorre para as vagas livres.
"""
import datetime

from .router import ARCHETYPES, SLOTS, affinity, slot_preference

START_DATE = '2026-08-01'
IMAGE_SLOTS_PER_DAY = 4  # os 4 slots `photo`; o slot 19:30 `quote` não recebe nada deste lote


def _date_at(offset):
    d = datetime.date.fromisoformat(START_DATE) + datetime.timedelta(days=offset)
    return d.isoformat()


def _ordered(items):
    """Menos ambíguos primeiro (1 afinidade antes de 2, antes de nenhuma);
    empate pelo código, que é único e estável → determinismo."""
    def key(it):
        n = len(affinity(it['prompt']))
        return (0 if n == 1 else 1 if n > 1 else 2, it['code'])
    return sorted(items, key=key)


def schedule_videos(items):
    # vagas[(arquetipo, slot)] = próximo dia livre (offset)
    vagas = {(a, s): 0 for a in ARCHETYPES for s in SLOTS}
    out = []
    for item in _ordered(items):
        prefer_arch = affinity(item['prompt']) or []
        prefer_slot = slot_preference(item['fala'], item['tag'])
        # candidatas em ordem de preferência: arquétipo preferido × slot preferido,
        # depois todo o resto; desempate pelo dia mais cedo, depois ordem canônica.
        candidatas = (
            [(a, s) for a in prefer_arch for s in prefer_slot] +
            [(a, s) for a in ARCHETYPES for s in prefer_slot]
        )
        vistas = set()
        melhor = None
        for cand in candidatas:
            if cand in vistas:
                continue
            vistas.add(cand)
            dia = vagas[cand]
            if melhor is None or dia < melhor[0]:
                melhor = (dia, cand)
            if melhor[0] == 0:
                break  # não dá pra fazer melhor que o primeiro dia livre
        dia, (arch, slot) = melhor
        vagas[(arch, slot)] = dia + 1
        out.append({**item, 'page_archetype': arch, 'slot': slot,
                    'date': _date_at(dia), 'seq': 1})
    return out


def schedule_images(items):
    vagas = {(a, i): 0 for a in ARCHETYPES for i in range(IMAGE_SLOTS_PER_DAY)}
    out = []
    for item in _ordered(items):
        prefer_arch = affinity(item['prompt']) or ARCHETYPES
        candidatas = ([(a, i) for a in prefer_arch for i in range(IMAGE_SLOTS_PER_DAY)] +
                      [(a, i) for a in ARCHETYPES for i in range(IMAGE_SLOTS_PER_DAY)])
        vistas = set()
        melhor = None
        for cand in candidatas:
            if cand in vistas:
                continue
            vistas.add(cand)
            dia = vagas[cand]
            if melhor is None or dia < melhor[0]:
                melhor = (dia, cand)
            if melhor[0] == 0:
                break
        dia, cand = melhor
        vagas[cand] = dia + 1
        out.append({**item, 'page_archetype': cand[0], 'date': _date_at(dia), 'seq': 1})
    return out
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `python3 -m pytest scripts/__tests__/test_scheduler.py -q`
Expected: PASS (7 testes). Se `test_quarenta_por_dia_menos_o_ultimo` falhar por a carga não fechar exatamente 40/dia, o guloso está deixando vaga para trás — conserte a escolha de `melhor` (menor dia vence), não o teste.

- [ ] **Step 5: Commit**

```bash
git add scripts/colleague_import/scheduler.py scripts/__tests__/test_scheduler.py
git commit -m "feat(import): agendador com cota por página/slot/dia (009)"
```

---

### Task 6: Builder do `final_prompt` e dos payloads

**Files:**
- Create: `scripts/colleague_import/builder.py`
- Test: `scripts/__tests__/test_builder.py`

**Interfaces:**
- Consumes: `blocks_from_spans`/`slice_video` (Task 2), `caption_from_fala`/`caption_from_templates` (Task 3).
- Produces: `build_final_prompt(item: dict, blocks: dict) -> str` · `build_video_record(item: dict, idx: int) -> dict` · `build_image_record(item: dict, idx: int) -> dict` · `IMPORT_TAG = 'import:colega-2026-07-31'`.

`build_video_record` devolve o registro **sem ids** (`page_archetype` em vez de `page_id`) — a resolução acontece no push. Formato do `final_prompt`: seções unidas por `\n\n`, exatamente como `buildPrompt()` faz em `src/lib/promptEngine.js:162-186`, senão `parsePromptBlocks()` não acha os blocos e o `JSON-vídeos` sai vazio.

- [ ] **Step 1: Escrever o teste que falha**

```python
# scripts/__tests__/test_builder.py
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
    r = build_video_record(ITEM, 0)
    assert r['post_slot'] == '08:00#1'
    assert r['production_date'] == '2026-08-01'
    assert r['status'] == 'pending'
    assert r['notes'] == IMPORT_TAG
    assert r['page_archetype'] == 'magnata'
    assert 'page_id' not in r, 'ids são resolvidos no push, não no build'
    assert r['caption'].startswith('Comenta "AMÉN" si confías.')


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
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `python3 -m pytest scripts/__tests__/test_builder.py -q`
Expected: FAIL com `ModuleNotFoundError: No module named 'colleague_import.builder'`

- [ ] **Step 3: Implementar**

```python
# scripts/colleague_import/builder.py
"""
Monta o final_prompt no formato do padrão da casa e os registros que vão pro PB.

O formato replica buildPrompt() (src/lib/promptEngine.js): seções unidas por
'\\n\\n', com os mesmos rótulos. parsePromptBlocks() (src/lib/exportUtils.js)
depende disso para preencher o JSON-vídeos.

Nenhum id de PocketBase aqui: o registro sai com `page_archetype`, e o push
resolve para page_id/persona_id/owner no ambiente alvo.
"""
from .captions import caption_from_fala, caption_from_templates

IMPORT_TAG = 'import:colega-2026-07-31'


def _title(item, blocks):
    """Título curto para o cabeçalho: as primeiras palavras do cenário."""
    cena = ' '.join((blocks.get('cenario') or '').split()[:6]).rstrip('.,')
    return cena or item['code']


def build_final_prompt(item, blocks):
    sections = [
        f"# Prompt Veo3 — {item['code']} | {_title(item, blocks)}",
        f"**persona_id:** {item['code']}\n**tipo:** solo",
        f"**persona:** {blocks['persona']}",
        f"**cenario:** {blocks['cenario']}",
        f"**wardrobe:** {blocks['wardrobe']}",
        '**idioma:** Español',
        f"**fala:**\n\"{item['fala']}\"",
        f"---\n\n**technical_specifications:**\n{blocks['technical']}",
        f"---\n\n**negative_rules:** {blocks['negative']}",
    ]
    return '\n\n'.join(sections)


def build_video_record(item, idx, blocks=None):
    blocks = blocks or {}
    return {
        'page_archetype': item['page_archetype'],
        'final_prompt': build_final_prompt(item, blocks) if blocks else '',
        'caption': caption_from_fala(item['fala'], idx),
        'post_slot': f"{item['slot']}#{item['seq']}",
        'production_date': item['date'],
        'status': 'pending',
        'notes': IMPORT_TAG,
        '_code': item['code'],
    }


def build_image_record(item, idx):
    return {
        'page_archetype': item['page_archetype'],
        'code': f"IMG-C-{item['n']:03d}",
        'title': item['code'],
        'persona_code': item['code'],
        'image_kind': 'photo',
        'prompt': f"# Prompt de Imagem — {item['code']} (photo)\n\n{item['prompt']}",
        'caption': caption_from_templates('conexão emocional', idx),
        'production_date': item['date'],
        'status': 'generated',
        '_code': item['code'],
    }
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `python3 -m pytest scripts/__tests__/test_builder.py -q`
Expected: PASS (5 testes). O teste de contrato precisa do `node` no PATH e roda com `cwd` na raiz do repo.

- [ ] **Step 5: Commit**

```bash
git add scripts/colleague_import/builder.py scripts/__tests__/test_builder.py
git commit -m "feat(import): builder do final_prompt + payloads, com teste de contrato vs parsePromptBlocks (009)"
```

---

### Task 7: CLI `--build`

**Files:**
- Create: `scripts/import-colleague-prompts.py`
- Test: `scripts/__tests__/test_cli_build.py`

**Interfaces:**
- Consumes: todos os módulos anteriores.
- Produces: `docs/plans/009-import-colega.draft.json` com o formato `{"generated_at_tag": IMPORT_TAG, "videos": [...], "images": [...]}` · função `build_draft(docs_dir: str) -> dict` importável pelo teste.

- [ ] **Step 1: Escrever o teste que falha**

```python
# scripts/__tests__/test_cli_build.py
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


def test_todo_video_tem_final_prompt_com_os_blocos():
    draft = _load().build_draft(os.path.join(ROOT, 'docs'))
    for r in draft['videos']:
        for marker in ('**persona:**', '**cenario:**', '**wardrobe:**', '**fala:**',
                       '**technical_specifications:**', '**negative_rules:**'):
            assert marker in r['final_prompt'], f"{r['_code']} sem {marker}"


def test_nenhum_id_de_pocketbase_vaza_pro_draft():
    draft = _load().build_draft(os.path.join(ROOT, 'docs'))
    for r in draft['videos'] + draft['images']:
        assert 'page_id' not in r and 'persona_id' not in r and 'owner' not in r


def test_build_e_reproduzivel():
    mod = _load()
    a = json.dumps(mod.build_draft(os.path.join(ROOT, 'docs')), sort_keys=True)
    b = json.dumps(mod.build_draft(os.path.join(ROOT, 'docs')), sort_keys=True)
    assert a == b
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `python3 -m pytest scripts/__tests__/test_cli_build.py -q`
Expected: FAIL com `FileNotFoundError` no caminho do CLI

- [ ] **Step 3: Implementar**

```python
#!/usr/bin/env python3
"""
import-colleague-prompts.py — leva os 2000 prompts de docs/COPIAR_*.md para o PB.

Duas fases, separadas por um arquivo revisável:

  # 1) offline, sem rede — gera e confere o draft
  python3 scripts/import-colleague-prompts.py --build

  # 2) escreve no PB (staging primeiro!)
  source ~/.secrets/pb-superuser-staging.env
  python3 scripts/import-colleague-prompts.py --push \\
      --pb-url https://staging-prompt-factory-pb.readclarito.com

Plano: docs/plans/009-import-prompts-colega.plan.md
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from colleague_import.builder import IMPORT_TAG, build_image_record, build_video_record
from colleague_import.parser import parse_all
from colleague_import.scheduler import schedule_images, schedule_videos
from colleague_import.slicer import blocks_from_spans, slice_video

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DOCS = os.path.join(ROOT, 'docs')
DEFAULT_DRAFT = os.path.join(ROOT, 'docs', 'plans', '009-import-colega.draft.json')


def build_draft(docs_dir):
    items = parse_all(docs_dir)
    videos = schedule_videos([i for i in items if i['kind'] == 'video'])
    images = schedule_images([i for i in items if i['kind'] == 'image'])

    video_records = []
    for idx, item in enumerate(sorted(videos, key=lambda x: x['code'])):
        blocks = blocks_from_spans(item['prompt'], slice_video(item['prompt'], item['file_key']))
        video_records.append(build_video_record(item, idx, blocks))

    image_records = [build_image_record(item, idx)
                     for idx, item in enumerate(sorted(images, key=lambda x: x['code']))]

    return {'generated_at_tag': IMPORT_TAG, 'videos': video_records, 'images': image_records}


def report(draft):
    import collections
    v, i = draft['videos'], draft['images']
    print(f"vídeos: {len(v)} | imagens: {len(i)}")
    for label, rows in (('vídeo', v), ('imagem', i)):
        por_dia = collections.Counter(r['production_date'] for r in rows)
        dias = sorted(por_dia)
        print(f"  {label}: {dias[0]} → {dias[-1]} ({len(dias)} dias, "
              f"{por_dia[dias[0]]}/dia, último {por_dia[dias[-1]]})")
        por_pag = collections.Counter(r['page_archetype'] for r in rows)
        print(f"    por página: {dict(sorted(por_pag.items()))}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--build', action='store_true')
    ap.add_argument('--push', action='store_true')
    ap.add_argument('--docs', default=DEFAULT_DOCS)
    ap.add_argument('--draft', default=DEFAULT_DRAFT)
    args, _ = ap.parse_known_args()

    if args.build or not args.push:
        draft = build_draft(args.docs)
        with open(args.draft, 'w', encoding='utf-8') as fh:
            json.dump(draft, fh, ensure_ascii=False, indent=1)
        print(f'draft escrito em {args.draft}')
        report(draft)


if __name__ == '__main__':
    main()
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `python3 -m pytest scripts/__tests__/test_cli_build.py -q && python3 scripts/import-colleague-prompts.py --build`
Expected: PASS (4 testes) + o relatório mostrando `vídeo: 2026-08-01 → 2026-09-07 (38 dias, 40/dia, último 20)` e `imagem: 2026-08-01 → 2026-08-16 (16 dias, 32/dia, último 20)`.

- [ ] **Step 5: Commit**

```bash
git add scripts/import-colleague-prompts.py scripts/__tests__/test_cli_build.py docs/plans/009-import-colega.draft.json
git commit -m "feat(import): CLI --build + draft.json dos 2000 prompts (009)"
```

---

### Task 8: CLI `--push`

**Files:**
- Modify: `scripts/import-colleague-prompts.py`
- Test: `scripts/__tests__/test_cli_push.py`

**Interfaces:**
- Produces: `resolve_pages(pb_url, token, use_ua) -> dict[str, dict]` (arquétipo → `{'page_id', 'persona_id', 'owner'}`) · `to_payload(record, page) -> dict` (troca `page_archetype` pelos ids e tira as chaves `_*`).

Resolução no push, não no build: staging e prod têm ids diferentes. O mapeamento é `personas.archetype` → `pages.persona_id` → página. Se algum dos 8 arquétipos não resolver, aborta antes de escrever qualquer coisa.

- [ ] **Step 1: Escrever o teste que falha**

```python
# scripts/__tests__/test_cli_push.py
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


PAGE = {'page_id': 'PG1', 'persona_id': 'PS1', 'owner': 'OW1'}


def test_to_payload_troca_arquetipo_por_ids():
    mod = _load()
    rec = {'page_archetype': 'magnata', 'final_prompt': 'X', 'caption': 'Y',
           'post_slot': '08:00#1', 'production_date': '2026-08-01',
           'status': 'pending', 'notes': 'tag', '_code': 'COL-CAMP-001'}
    p = mod.to_payload(rec, PAGE)
    assert p['page_id'] == 'PG1' and p['persona_id'] == 'PS1' and p['owner'] == 'OW1'
    assert 'page_archetype' not in p
    assert not any(k.startswith('_') for k in p)
    assert p['final_prompt'] == 'X'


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
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `python3 -m pytest scripts/__tests__/test_cli_push.py -q`
Expected: FAIL com `AttributeError: module 'cli' has no attribute 'to_payload'`

- [ ] **Step 3: Implementar**

Acrescente ao `scripts/import-colleague-prompts.py` (o `http()` e o bloco de auth são cópia
fiel de `scripts/import-image-scenes.py` — mesma assinatura, mesmo tratamento de `--ua`):

```python
import urllib.error
import urllib.request

from colleague_import.router import ARCHETYPES

UA = ('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')


def http(pb_url, path, token=None, data=None, use_ua=False):
    headers = {}
    if use_ua:
        headers['User-Agent'] = UA
    if token:
        headers['Authorization'] = token
    body = None
    if data is not None:
        headers['Content-Type'] = 'application/json'
        body = json.dumps(data).encode()
    req = urllib.request.Request(pb_url.rstrip('/') + path, data=body,
                                 headers=headers, method='POST' if body else 'GET')
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def resolve_pages(pb_url, token, use_ua):
    """arquétipo → {page_id, persona_id, owner}, resolvido no ambiente alvo."""
    personas = http(pb_url, '/api/collections/personas/records?perPage=200'
                            '&fields=id,archetype,status', token=token, use_ua=use_ua)
    by_persona = {p['id']: p.get('archetype') for p in personas.get('items', [])}
    pages = http(pb_url, '/api/collections/pages/records?perPage=200'
                         '&fields=id,page_name,persona_id,owner,status',
                 token=token, use_ua=use_ua)
    out = {}
    for pg in pages.get('items', []):
        if pg.get('status') != 'active':
            continue
        arch = by_persona.get(pg.get('persona_id'))
        if arch in ARCHETYPES and arch not in out:
            out[arch] = {'page_id': pg['id'], 'persona_id': pg['persona_id'],
                         'owner': pg['owner']}
    faltando = [a for a in ARCHETYPES if a not in out]
    if faltando:
        sys.exit(f'arquétipos sem página ativa no alvo: {faltando} — abortando antes de escrever')
    return out


def to_payload(record, page):
    payload = {k: v for k, v in record.items()
               if not k.startswith('_') and k != 'page_archetype'}
    payload['page_id'] = page['page_id']
    payload['owner'] = page['owner']
    if 'final_prompt' in payload:          # vídeo
        payload['persona_id'] = page['persona_id']
    return payload


def push(draft, pb_url, identity, password, limit_date=None):
    use_ua = 'readclarito.com' in pb_url
    auth = http(pb_url, '/api/collections/_superusers/auth-with-password',
                data={'identity': identity, 'password': password}, use_ua=use_ua)
    token = auth['token']
    print(f'auth OK em {pb_url}')
    pages = resolve_pages(pb_url, token, use_ua)
    print(f'{len(pages)} páginas resolvidas: {sorted(pages)}')

    plano = [('generated_prompts', draft['videos']), ('image_prompts', draft['images'])]
    for collection, records in plano:
        rows = [r for r in records
                if not limit_date or r['production_date'] == limit_date]
        print(f'\n{collection}: {len(rows)} registros')
        criados, primeiro = 0, True
        for r in rows:
            payload = to_payload(r, pages[r['page_archetype']])
            try:
                http(pb_url, f'/api/collections/{collection}/records',
                     token=token, data=payload, use_ua=use_ua)
                criados += 1
            except urllib.error.HTTPError as e:
                msg = e.read().decode()[:300]
                print(f"  ! {r['_code']}: HTTP {e.code} {msg}")
                if primeiro:
                    sys.exit(f'primeiro POST rejeitado — abortando antes de import parcial\n{msg}')
            primeiro = False
            if criados % 100 == 0:
                print(f'  ... {criados}')
        print(f'  criados: {criados}')
```

E no `main()`, depois do bloco de `--build`:

```python
    ap.add_argument('--pb-url', default='https://staging-prompt-factory-pb.readclarito.com')
    ap.add_argument('--only-date', default=None,
                    help='escreve só um dia — use para o smoke em staging')
    # (mova estes add_argument para junto dos outros, antes do parse)

    if args.push:
        identity = os.environ.get('PB_SUPERUSER_EMAIL')
        password = os.environ.get('PB_SUPERUSER_PASSWORD')
        if not identity or not password:
            sys.exit('faltam PB_SUPERUSER_EMAIL/PB_SUPERUSER_PASSWORD no ambiente')
        with open(args.draft, encoding='utf-8') as fh:
            draft = json.load(fh)
        push(draft, args.pb_url, identity, password, args.only_date)
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `python3 -m pytest scripts/__tests__ -q`
Expected: PASS (todos os testes de todas as tasks)

- [ ] **Step 5: Commit**

```bash
git add scripts/import-colleague-prompts.py scripts/__tests__/test_cli_push.py
git commit -m "feat(import): CLI --push com resolução de páginas por arquétipo (009)"
```

---

### Task 9: Rodar em staging e verificar um dia inteiro

**Files:** nenhum (execução + verificação)

- [ ] **Step 1: Escrever só o dia 01/08 no staging**

```bash
set -a; . ~/.secrets/pb-superuser-staging.env; set +a
python3 scripts/import-colleague-prompts.py --push \
  --pb-url https://staging-prompt-factory-pb.readclarito.com \
  --only-date 2026-08-01
```

Expected: `generated_prompts: 40 registros / criados: 40` e `image_prompts: 32 registros / criados: 32`.

- [ ] **Step 2: Conferir que o JSON-vídeos sai completo**

Rode o `parsePromptBlocks` real sobre o que foi gravado — é o teste que pega
falha de fatiamento em dado de verdade, não em fixture:

```bash
set -a; . ~/.secrets/pb-superuser-staging.env; set +a
PB=https://staging-prompt-factory-pb.readclarito.com
TOK=$(curl -s -X POST "$PB/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$PB_SUPERUSER_EMAIL\",\"password\":\"$PB_SUPERUSER_PASSWORD\"}" \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
curl -s "$PB/api/collections/generated_prompts/records?perPage=50&filter=(notes~'import:colega')" \
  -H "Authorization: $TOK" -o /tmp/dia1.json
node -e "
import('./src/lib/exportUtils.js').then(m => {
  const rows = require('fs').readFileSync('/tmp/dia1.json','utf8')
  const items = JSON.parse(rows).items
  let vazios = 0
  for (const it of items) {
    const b = m.parsePromptBlocks(it.final_prompt)
    if (Object.values(b).some(v => !v)) { vazios++; console.log('VAZIO:', it.id, JSON.stringify(b)) }
  }
  console.log(items.length + ' registros, ' + vazios + ' com bloco vazio')
})
"
```

Expected: `40 registros, 0 com bloco vazio`. Qualquer bloco vazio = pare e volte pra Task 2.

- [ ] **Step 3: Baixar os 3 arquivos pela UI e conferir de olho**

Abra `https://staging-prompt-factory.readclarito.com/prompt-factory/`, vá na Fila de
Produção, filtre a data `2026-08-01` e baixe os três. Confira:
- `videos-2026-08-01.md` — cada bloco começa com `código: c_<id>` e tem `# 08:00 - Prompt 1`
- `legenda-2026-08-01.json` — 40 linhas com `caption` e `title` preenchidos
- `videos-2026-08-01.json` — 40 objetos, os 8 campos preenchidos em todos

- [ ] **Step 4: Comparar 3 prompts com o arquivo original**

Pegue 3 `codigo` do `videos-2026-08-01.json`, ache o item correspondente pelo
`persona_id` do `final_prompt` (é o `COL-*-NNN`) no `.md` do colega e confirme
que o texto é o mesmo, só reorganizado em blocos.

- [ ] **Step 5: Escrever o resto do staging**

⚠️ Nenhuma das duas coleções tem índice único, então rodar `--push` sem `--only-date`
**recriaria** os 40 vídeos + 32 imagens do dia 1. Apague o dia 1 primeiro:

```bash
# apaga o que o Step 1 escreveu, para o push completo não duplicar
python3 - <<'PY'
import json, os, urllib.request
PB = 'https://staging-prompt-factory-pb.readclarito.com'
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/124.0 Safari/537.36'}
def req(path, method='GET', token=None, data=None):
    h = dict(UA)
    if token: h['Authorization'] = token
    body = None
    if data is not None:
        h['Content-Type'] = 'application/json'; body = json.dumps(data).encode()
    r = urllib.request.Request(PB + path, data=body, headers=h, method=method)
    with urllib.request.urlopen(r, timeout=30) as resp:
        raw = resp.read()
        return json.loads(raw) if raw else None
tok = req('/api/collections/_superusers/auth-with-password', 'POST', data={
    'identity': os.environ['PB_SUPERUSER_EMAIL'],
    'password': os.environ['PB_SUPERUSER_PASSWORD']})['token']
for coll, filtro in (('generated_prompts', "(notes~'import:colega-2026-07-31')"),
                     ('image_prompts', "(code~'IMG-C-')")):
    n = 0
    while True:
        res = req(f'/api/collections/{coll}/records?perPage=200&fields=id&filter={filtro}', token=tok)
        if not res['items']: break
        for it in res['items']:
            req(f'/api/collections/{coll}/records/{it["id"]}', 'DELETE', token=tok); n += 1
    print(coll, 'apagados:', n)
PY

python3 scripts/import-colleague-prompts.py --push \
  --pb-url https://staging-prompt-factory-pb.readclarito.com
```

Expected: `generated_prompts: criados 1500` e `image_prompts: criados 500`.

- [ ] **Step 6: Checkpoint com o Alex**

Pare aqui. Mostre os 3 arquivos do dia 01/08 e espere aprovação antes do prod.

---

### Task 10: Promover para produção

**Files:** nenhum (execução)

- [ ] **Step 1: Ter o comando de rollback pronto ANTES de escrever**

```bash
# apaga tudo que este import criou (vídeo + imagem) — guarde este comando
set -a; . ~/.secrets/pb-superuser-prod.env; set +a
PB=https://prompt-factory-pb.readclarito.com
TOK=$(curl -s -X POST "$PB/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"$PB_SUPERUSER_EMAIL\",\"password\":\"$PB_SUPERUSER_PASSWORD\"}" \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
# vídeo:  filter=(notes~'import:colega-2026-07-31')
# imagem: filter=(code~'IMG-C-')
```

- [ ] **Step 2: Confirmar que o prod ainda não tem nada agendado a partir de 01/08**

```bash
curl -s "$PB/api/collections/generated_prompts/records?perPage=1&filter=(production_date>='2026-08-01')" \
  -H "Authorization: $TOK" | python3 -c 'import sys,json;print("já agendados:",json.load(sys.stdin)["totalItems"])'
```

Expected: `já agendados: 0`. Se não for 0, pare e reveja as datas com o Alex.

- [ ] **Step 3: Escrever o dia 1 em prod e conferir**

```bash
python3 scripts/import-colleague-prompts.py --push \
  --pb-url https://prompt-factory-pb.readclarito.com --only-date 2026-08-01
```

Repita o Step 2 da Task 9 apontando pro prod. Expected: `40 registros, 0 com bloco vazio`.

- [ ] **Step 4: Escrever o restante**

```bash
python3 scripts/import-colleague-prompts.py --push \
  --pb-url https://prompt-factory-pb.readclarito.com
```

⚠️ Isso reescreve o dia 1 (não há índice único). Ou apague o dia 1 antes, ou rode
por data. Confirme os totais no fim: `generated_prompts` +1500, `image_prompts` +500.

- [ ] **Step 5: Atualizar o HANDOFF e commitar**

Acrescente uma linha em `docs/plans/HANDOFF.md` (seção "O que está no ar" e a tabela
de threads) registrando: 2000 prompts do colega importados, período 01/08→07/09 (vídeo)
e 01/08→16/08 (imagem), chave de rollback, e que o app não foi tocado.

```bash
git add docs/plans/HANDOFF.md
git commit -m "docs(plans): 009 (import dos prompts do colega) LIVE prod+staging"
```

---

## Auto-revisão do plano

**Cobertura do design:** parse (T1) · fatiamento com invariante (T2) · legenda D-2 (T3) · roteamento por afinidade D-3 (T4) · agendamento 40/dia e 32/dia D-4/D-5 (T5) · gravação nas duas coleções com chaves de rollback (T6-T8) · staging antes do prod (T9-T10). Todos os itens da seção "Verificação" do design têm task.

**Riscos que o plano deixa explícitos:**
- Nenhuma das duas coleções tem índice único, então `--push` rodado duas vezes **duplica**. Tasks 9 e 10 avisam nos passos afetados. Se isso incomodar na execução, adicione um passo de dedup por `notes`/`code` antes do POST.
- O teste de contrato da Task 6 depende do `node` no PATH.
- A afinidade cobre 30% dos itens e `magnata` está 2,6× sobrescrito — está medido e documentado na Task 4; o resultado esperado é balanceamento, não classificação perfeita.
