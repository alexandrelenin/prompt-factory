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
