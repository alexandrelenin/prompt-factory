"""
Montagem das legendas dos prompts importados.

D-2: legenda de VÍDEO = a fala do colega + hashtags (a fala já traz gancho e
CTA de palavra-chave, que é o padrão dessas páginas). As 500 IMAGENS não têm
fala, então usam os templates do motor.

CAPTION_TEMPLATES e HASHTAG_SETS são espelho de src/lib/promptEngine.js.
Não edite aqui sem editar lá — test_captions.py quebra se divergirem.
"""
import re

HASHTAG_SETS = [
    '#silverfox #hombremaduro #amorverdadero #romantico #mujerfuerte',
    '#silverfox #parati #amorreal #hombredeverdad #fyp',
    '#silverfox #romanticismo #maduro #conexion #viral',
    '#silverfox #lovequotes #hombremaduro #mujeresreales #foryou',
    '#silverfox #caballero #amormaduro #sentimientos #reels',
    '#silverfox #frasesbonitas #hombrereal #amorpropio #tendencia',
    '#silverfox #seduccion #madurez #elegancia #fypシ',
    '#silverfox #reflexiones #amorincondicional #hombredevalor #explorepage',
]

CAPTION_TEMPLATES = {
    'conexão emocional': [
        {'hook': 'El amor real no se busca… se siente. 🖤', 'cta': '¿Alguna vez sentiste esto? Comenta tu historia 👇'},
        {'hook': 'Hay conexiones que no se explican… solo se viven. ✨', 'cta': 'Etiqueta a alguien que te hace sentir así.'},
        {'hook': 'No todos entienden este sentimiento… pero tú sí. 💫', 'cta': '¿Verdad o mentira? Dime en los comentarios.'},
        {'hook': 'Cuando el corazón habla, las palabras sobran. 🤍', 'cta': 'Comenta un ❤️ si crees en las conexiones reales.'},
        {'hook': 'Esto es para ti… sí, para ti que estás leyendo. 🖤', 'cta': '¿Te identificas? Comenta "yo" 👇'},
        {'hook': 'Las mejores cosas de la vida no se compran… se sienten. 💭', 'cta': 'Comparte con alguien que necesita escuchar esto.'},
    ],
    'curiosidade': [
        {'hook': 'Hay algo que necesito decirte… 👀', 'cta': 'Comenta "dime" y te lo cuento en el próximo video.'},
        {'hook': 'No todos están listos para escuchar esto… 🔥', 'cta': '¿Tú sí? Déjame saber en los comentarios.'},
        {'hook': 'Esto que voy a decirte cambia todo… 💬', 'cta': 'Guarda este video y mañana te cuento más. 📌'},
        {'hook': 'Tengo una pregunta para ti… y quiero la verdad. 👇', 'cta': 'Responde con honestidad en los comentarios.'},
        {'hook': '¿Estás lista para escuchar algo diferente? 🎯', 'cta': 'Comenta "lista" si quieres saber más.'},
        {'hook': 'Solo los que entienden esto van a reaccionar… 🤫', 'cta': 'Comparte si te llegó al corazón.'},
    ],
    'romance': [
        {'hook': 'El romance no murió… solo cambió de dirección. 🌹', 'cta': '¿Crees que aún existen hombres así? Comenta 👇'},
        {'hook': 'Esto es lo que una mujer de verdad merece escuchar. 💐', 'cta': 'Etiqueta a esa amiga que necesita esto hoy.'},
        {'hook': 'Si el amor fuera un lugar… sería aquí, contigo. 🤍', 'cta': '¿Dónde sería tu lugar ideal? Comenta.'},
        {'hook': 'No es un cuento de hadas… es lo que siento de verdad. 🖤', 'cta': 'Comenta "real" si crees en el amor auténtico.'},
        {'hook': 'Hay palabras que cambian todo cuando vienen del corazón. 💫', 'cta': '¿Qué es lo más bonito que te han dicho? Comenta.'},
        {'hook': 'Un hombre que ama de verdad… no se cansa de demostrarlo. 🌙', 'cta': '¿Estás de acuerdo? Dime tu opinión 👇'},
    ],
    'sedução leve': [
        {'hook': 'Hay miradas que dicen más que mil palabras… 🔥', 'cta': '¿Alguna vez sentiste esa tensión? Comenta 👇'},
        {'hook': 'Lo prohibido siempre atrae más… ¿verdad? 😏', 'cta': 'Comenta un 🔥 si sentiste algo viendo esto.'},
        {'hook': 'No necesito tocarte para que sientas algo… 🖤', 'cta': '¿Te llegó? Dime qué sentiste.'},
        {'hook': 'Esto no es para cualquiera… es para ti. 🤫', 'cta': 'Guarda este video en tu colección secreta 📌'},
        {'hook': 'La atracción real no se finge… se siente. 💫', 'cta': '¿Crees en la química a primera vista? Comenta.'},
    ],
    'vulnerabilidade': [
        {'hook': 'Ser fuerte no significa no sentir… 🤍', 'cta': '¿Tú también escondes lo que sientes? Comenta.'},
        {'hook': 'La vulnerabilidad de un hombre real es su mayor fortaleza. 💭', 'cta': '¿Estás de acuerdo o no? Dime tu opinión 👇'},
        {'hook': 'No siempre tenemos que estar bien… y eso está bien. 🖤', 'cta': 'Escribe algo bonito para alguien que lo necesita hoy.'},
        {'hook': 'Detrás de cada hombre fuerte hay batallas que nadie vio. ✊', 'cta': 'Comenta un 🤍 si respetas a los que siguen adelante.'},
        {'hook': 'La honestidad emocional es la nueva masculinidad. 💬', 'cta': '¿Prefieres un hombre vulnerable o uno que finge ser fuerte? Comenta A o B.'},
    ],
    'nostalgia': [
        {'hook': 'Hay recuerdos que duelen bonito… 🌅', 'cta': '¿Cuál es el tuyo? Cuéntame en los comentarios.'},
        {'hook': 'El pasado enseña, el presente duele, el futuro promete. 💭', 'cta': 'Comenta "adelante" si ya dejaste ir lo que no era para ti.'},
        {'hook': 'A veces extrañamos lo que nunca tuvimos… 🤍', 'cta': '¿Te pasa? Dime que no soy el único.'},
        {'hook': 'Los mejores capítulos aún no están escritos. 📖', 'cta': 'Guarda esto para recordarlo cuando lo necesites 📌'},
    ],
    'pergunta direta': [
        {'hook': 'Necesito tu opinión honesta… 🎯', 'cta': 'Responde en los comentarios, leo todos 👇'},
        {'hook': 'Esto que voy a preguntarte dice mucho de ti… 👀', 'cta': 'No tengas miedo de responder. Comenta.'},
        {'hook': 'Tu respuesta me va a sorprender… estoy seguro. 💬', 'cta': 'Comenta y te respondo personalmente.'},
        {'hook': 'Una pregunta simple… pero la respuesta lo cambia todo. 🔥', 'cta': 'Dime la tuya sin pensarlo mucho 👇'},
        {'hook': 'Quiero conocerte mejor… y esto es el primer paso. ✨', 'cta': 'Responde y mañana te hago otra pregunta.'},
    ],
}

_DEFAULT_CATEGORY = 'conexão emocional'
_SEPARATOR = '\n\n.\n.\n.\n'

# Categorias de emoção de cada slot (as mesmas cadastradas em posting_slots).
_SLOT_CATEGORIES = {
    '08:00': ('conexão emocional', 'vulnerabilidade'),
    '11:00': ('curiosidade', 'pergunta direta'),
    '14:00': ('conexão emocional', 'romance', 'nostalgia'),
    '17:00': ('romance', 'sedução leve'),
    '20:00': ('sedução leve', 'romance'),
}

_QUESTION_RE = re.compile(r'¿[^?]*\?')


def _cta_pool(slot):
    """CTAs em PERGUNTA das categorias do slot.

    Só pergunta porque o `title` do Reel (JSON-legenda) é extraído do primeiro
    "¿…?" da legenda — sem isso ele cai nas 4 primeiras palavras da fala, que
    era o caso de 1381 dos 1500 antes desta correção.
    """
    ctas = [t['cta']
            for cat in _SLOT_CATEGORIES.get(slot, (_DEFAULT_CATEGORY,))
            for t in CAPTION_TEMPLATES.get(cat, ())
            if _QUESTION_RE.search(t['cta'])]
    return ctas or [t['cta'] for cat in CAPTION_TEMPLATES.values() for t in cat
                    if _QUESTION_RE.search(t['cta'])]


def caption_from_fala(fala, idx, slot=None):
    """Fala do colega (que já traz o CTA de palavra-chave) + um CTA em pergunta
    do motor + hashtags. O CTA entra por índice, então o resultado é estável."""
    pool = _cta_pool(slot)
    cta = pool[idx % len(pool)]
    return f'{fala.strip()}\n\n{cta}{_SEPARATOR}{HASHTAG_SETS[idx % len(HASHTAG_SETS)]}'


def caption_from_templates(category, idx):
    pool = CAPTION_TEMPLATES.get(category) or CAPTION_TEMPLATES[_DEFAULT_CATEGORY]
    t = pool[idx % len(pool)]
    return f"{t['hook']}\n\n{t['cta']}{_SEPARATOR}{HASHTAG_SETS[idx % len(HASHTAG_SETS)]}"
