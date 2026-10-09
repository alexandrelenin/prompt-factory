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

# Campos físicos da persona, na ordem de personaAppearance() (src/shared/personaText.js).
_APPEARANCE_FIELDS = ('appearance', 'hair', 'beard', 'eyes', 'body', 'skin_texture')


def persona_appearance(persona):
    """Espelho de personaAppearance() do motor: os 6 campos físicos juntos,
    ignorando os vazios. Mesmo texto que o prompt do motor e o JSON-vídeos usam."""
    return ' '.join(v for v in (persona.get(f) for f in _APPEARANCE_FIELDS) if v)


def _title(item, blocks):
    """Título curto para o cabeçalho: as primeiras palavras do cenário."""
    cena = ' '.join((blocks.get('cenario') or '').split()[:6]).rstrip('.,')
    return cena or item['code']


def build_final_prompt(item, blocks, persona=None):
    """Remonta o prompt no formato da casa.

    Com `persona` (decisão do Alex em 2026-08-02), o bloco de aparência é o da
    PERSONA DA PÁGINA, não o do colega: cada página tem um rosto só, que é do
    que o Flow/@character depende — 1500 homens diferentes quebrariam isso. O
    resto (cena, roupa, fala, técnica) continua sendo o texto do colega, intacto.
    O negative do colega ganha as regras de identidade da persona no fim.
    Sem `persona`, cai no texto do colega (é o que os testes de unidade usam)."""
    aparencia = persona_appearance(persona) if persona else blocks['persona']
    negativo = blocks['negative']
    if persona and persona.get('negative_rules'):
        negativo = f"{negativo} {persona['negative_rules'].strip()}"
    sections = [
        f"# Prompt Veo3 — {item['code']} | {_title(item, blocks)}",
        f"**persona_id:** {item['code']}\n**tipo:** solo",
        f"**persona:** {aparencia}",
        f"**cenario:** {blocks['cenario']}",
        f"**wardrobe:** {blocks['wardrobe']}",
        '**idioma:** Español',
        f"**fala:**\n\"{item['fala']}\"",
        f"---\n\n**technical_specifications:**\n{blocks['technical']}",
        f"---\n\n**negative_rules:** {negativo}",
    ]
    return '\n\n'.join(sections)


def build_video_record(item, idx, blocks):
    """O registro sai SEM `final_prompt`: ele é montado no push, quando a persona
    da página do ambiente alvo é conhecida. O draft guarda as fatias em `_blocks`
    (o `_` marca campo de trabalho, que `to_payload` remove antes do POST)."""
    return {
        'page_archetype': item['page_archetype'],
        '_blocks': blocks,
        '_fala': item['fala'],
        'caption': caption_from_fala(item['fala'], idx, item['slot']),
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
