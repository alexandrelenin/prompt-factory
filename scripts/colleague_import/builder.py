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
        # o plano dizia 'pending', que NÃO existe no select da coleção
        # (generated/video_ready/posted/rejected) — o POST seria rejeitado.
        # 'generated' é o estado inicial que o motor também usa.
        'status': 'generated',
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
