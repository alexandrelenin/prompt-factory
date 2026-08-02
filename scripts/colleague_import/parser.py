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
    ('campeoes',    'COPIAR_500_PROMPTS_VIDEO_CAMPEOES_SEM_MAO_2026-07-25.md',           'video'),
    ('atletico',    'COPIAR_500_PROMPTS_VIDEO_CLOSEUP_ATLETICO_ROMANTICO_2026-07-24.md', 'video'),
    ('concorrente', 'COPIAR_500_PROMPTS_VIDEO_CONCORRENTE_FALAS_2026-07-26.md',          'video'),
    ('imagem',      'COPIAR_500_PROMPTS_IMAGEM_VIRAL_FE_CORACAO_2026-07-13.md',          'image'),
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
