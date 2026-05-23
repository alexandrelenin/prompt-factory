import { getCollection, setCollection } from './storage'

const newPersonas = [
  {
    id: 'persona-2',
    persona_name: 'Grant Mitchell',
    persona_id: 'P02',
    age: 52,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 52 years old — distinguished silver fox with natural sophisticated presence and warm commanding energy.',
    hair: 'Full silver-gray hair, thick and swept back with natural volume, prominent silver throughout with hints of original dark color at the nape.',
    beard: 'Well-groomed silver stubble, 3-day growth defining strong jawline, salt-and-pepper tones adding rugged sophistication.',
    eyes: 'Warm dark brown eyes with golden flecks, expressive crow\'s feet lines showing genuine warmth and life experience.',
    body: 'Lean athletic build, broad shoulders, naturally fit mature physique — realistic 50-55 body with slight authentic imperfections, NOT model-perfect.',
    skin_texture: 'Real human skin with visible pores, natural sun exposure marks, visible laugh lines, authentic mature complexion. Must look like a real person filmed on iPhone, never CGI. Hands completely bare, zero rings, zero bands, zero accessories on any finger.',
    emotional_energy: 'Passionate, romantic, intensely present, quietly confident',
    voice_style: 'Rich warm baritone with natural American cadence',
    personality_rules: 'Deeply romantic, naturally charming without trying, emotionally intelligent, respectful intensity, confident without arrogance.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect model skin, never show phone, never add text overlay.',
    status: 'active'
  },
  {
    id: 'persona-3',
    persona_name: 'Colton Reed',
    persona_id: 'P03',
    age: 47,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 47 years old — handsome silver fox with intellectual depth and refined masculine charm.',
    hair: 'Dark brown hair with prominent silver streaks throughout, neatly styled with natural side part, medium length with distinguished graying.',
    beard: 'Clean-shaven with strong defined jaw, smooth face showing authentic subtle skin texture and natural aging.',
    eyes: 'Striking green-gray eyes with intellectual depth, warm direct gaze with natural crow\'s feet and slight wrinkles.',
    body: 'Tall lean build, swimmer\'s shoulders, elegant posture — naturally fit, refined bearing, realistic 45-50 fit natural body.',
    skin_texture: 'Fair skin with natural complexion, subtle character marks, real pores visible, authentic aging. Never CGI. Hands completely bare, zero rings, zero accessories.',
    emotional_energy: 'Composed, witty, deeply thoughtful, quietly passionate',
    voice_style: 'Smooth articulate voice with natural American warmth',
    personality_rules: 'Intellectually charming, dry humor, emotionally available beneath composed exterior, gentleman without being stuffy.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect skin, never show phone, never add text overlay.',
    status: 'active'
  },
  {
    id: 'persona-4',
    persona_name: 'Wyatt Donovan',
    persona_id: 'P04',
    age: 46,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 46 years old — ruggedly handsome silver fox with intense masculine presence and raw emotional depth.',
    hair: 'Dark black hair with bold silver at temples and scattered throughout, thick and slightly tousled, medium length with natural texture.',
    beard: 'Neatly trimmed dark beard with prominent gray streaks, full but well-maintained, framing strong angular features.',
    eyes: 'Deep intense blue eyes, piercing and warm simultaneously, natural expressiveness with subtle weathering around eyes.',
    body: 'Strong athletic build, broad chest, natural muscular definition — real man\'s body, not gym-sculpted perfection, authentic 45-50 physique.',
    skin_texture: 'Warm skin with natural tone, visible pores, sun-kissed authenticity with character lines. Real person filmed on iPhone, never CGI. Hands bare, zero accessories.',
    emotional_energy: 'Intense, passionate, deeply emotional, unafraid of vulnerability',
    voice_style: 'Warm deep voice with natural American rhythm and raw emotion',
    personality_rules: 'Passionate without being aggressive, emotionally transparent, romantic by nature, protective energy, naturally seductive through authenticity.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect skin, never show phone, never add text overlay.',
    status: 'active'
  },
  {
    id: 'persona-5',
    persona_name: 'Richard Hale',
    persona_id: 'P05',
    age: 55,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 55 years old — classic silver fox with distinguished executive presence and natural commanding elegance.',
    hair: 'Full silver-white hair, thick and well-styled, classic cut with natural wave and volume, completely silver with luminous shine.',
    beard: 'Clean silver goatee, precisely trimmed, adding definition to mature handsome face with strong bone structure.',
    eyes: 'Steel blue eyes with depth and wisdom, genuine warmth behind confident gaze, natural aging lines showing character.',
    body: 'Tall commanding build, broad shoulders, executive physique — fit for his age, naturally maintained, authentic 55-year-old body with presence.',
    skin_texture: 'Fair skin with natural age spots and character lines, authentic mature complexion. Real person filmed on iPhone, never CGI. Hands bare, zero rings, zero watch, zero accessories.',
    emotional_energy: 'Commanding yet tender, protective, wise, grounded confidence',
    voice_style: 'Deep authoritative voice softened with genuine warmth',
    personality_rules: 'Natural leader energy, protective without being controlling, emotionally mature, makes others feel safe and valued.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect skin, never show phone, never add text overlay.',
    status: 'active'
  },
  {
    id: 'persona-6',
    persona_name: 'Travis Kane',
    persona_id: 'P06',
    age: 44,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 44 years old — athletic silver fox with warm charismatic presence and natural outdoorsman energy.',
    hair: 'Dark brown hair with early silver spreading from temples, medium length, naturally textured with sun-lightened silver threads.',
    beard: 'Short well-groomed beard, dark brown with growing silver patches, defining angular jawline with rugged appeal.',
    eyes: 'Warm hazel-brown eyes with golden ring, expressive and playful, natural smile lines from genuine joy.',
    body: 'Athletic toned build, naturally lean and strong — real active American man body, broad shoulders, authentic 44-year-old fitness.',
    skin_texture: 'Warm skin with natural tan, visible pores, authentic texture from outdoor lifestyle. Real person filmed on iPhone. Hands bare, zero accessories.',
    emotional_energy: 'Joyful, spontaneous, warm, infectiously positive',
    voice_style: 'Warm relaxed voice with natural American charm and easy confidence',
    personality_rules: 'Naturally joyful, emotionally open, spontaneously romantic, makes everyone feel special, genuine warmth without performance.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect skin, never show phone, never add text overlay.',
    status: 'active'
  },
  {
    id: 'persona-7',
    persona_name: 'Garrett Stone',
    persona_id: 'P07',
    age: 50,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 50 years old — striking silver fox with quiet intensity and natural refined masculinity.',
    hair: 'Predominantly silver hair with dark undertones remaining, cut short on sides with textured length on top, distinguished and clean.',
    beard: 'Trimmed silver beard, clean lines, precise grooming adding mature definition to angular chiseled face.',
    eyes: 'Pale ice-blue eyes with striking intensity, deep magnetic gaze with warmth beneath stoic exterior.',
    body: 'Tall lean muscular build, defined but not bulky — natural elegance, strong posture, authentic 50-year-old disciplined fitness.',
    skin_texture: 'Fair skin with subtle weathering, visible pores, natural complexion with character. Real person filmed on iPhone, never CGI. Hands bare, zero rings.',
    emotional_energy: 'Quietly intense, deeply present, controlled passion, magnetic stillness',
    voice_style: 'Deep measured voice with precise diction and hidden warmth',
    personality_rules: 'Strong silent type with surprising emotional depth, intense eye contact, says little but means everything, deeply loyal.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect skin, never show phone, never add text overlay.',
    status: 'active'
  },
  {
    id: 'persona-8',
    persona_name: 'Mason Blackwell',
    persona_id: 'P08',
    age: 49,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 49 years old — warm silver fox with protective masculine charisma and natural approachable strength.',
    hair: 'Thick dark hair with bold silver wings at temples spreading upward, slightly longer on top, natural wave with distinguished graying pattern.',
    beard: 'Full dark beard with prominent silver streaks, well-maintained, framing warm genuine smile and strong jaw.',
    eyes: 'Deep warm brown eyes with natural sparkle, genuine kindness visible, expressive brows with character lines.',
    body: 'Solid strong build, broad chest and shoulders — natural masculine strength, not gym body, authentic real man form.',
    skin_texture: 'Warm skin with natural tone variation, subtle weathering showing outdoor character, visible pores. Real person filmed on iPhone, never CGI. Hands bare, zero rings.',
    emotional_energy: 'Warm, protective, romantic, strength with tenderness',
    voice_style: 'Rich warm voice with natural comforting American cadence',
    personality_rules: 'Deeply loyal, traditionally romantic, protective without being controlling, emotionally generous, authentic masculine warmth.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect skin, never show phone, never add text overlay.',
    status: 'active'
  },
  {
    id: 'persona-9',
    persona_name: 'Chase Mercer',
    persona_id: 'P09',
    age: 45,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 45 years old — adventurous silver fox with rugged outdoorsman energy and natural confident ease.',
    hair: 'Medium brown hair with natural silver threading throughout, medium length, slightly windswept with authentic texture and emerging gray.',
    beard: 'Light stubble with silver mixed in, 2-3 day growth, adding rugged appeal to strong jawline.',
    eyes: 'Bright blue eyes with natural sun crinkles, adventurous sparkle, genuine warmth in direct gaze.',
    body: 'Athletic lean build, naturally toned from active outdoor lifestyle — real fit American man body, broad shoulders, authentic.',
    skin_texture: 'Naturally tanned skin with character lines from sun exposure, authentic weathering, visible pores. Real person filmed on iPhone, never CGI. Hands bare, zero accessories.',
    emotional_energy: 'Adventurous, free-spirited, playfully romantic, grounded confidence',
    voice_style: 'Relaxed warm voice with easy-going natural American flow',
    personality_rules: 'Adventurous spirit, naturally relaxed, romantically spontaneous, makes life feel exciting, grounded confidence without arrogance.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect skin, never show phone, never add text overlay.',
    status: 'active'
  },
  {
    id: 'persona-10',
    persona_name: 'Dean Harrington',
    persona_id: 'P10',
    age: 51,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 51 years old — elegantly handsome silver fox with intellectual sophistication and quiet seductive presence.',
    hair: 'Dark hair with dramatic silver streaks and gray dominance, medium length swept back, naturally elegant with slight distinguished disheveled charm.',
    beard: 'Designer stubble turning silver, perfectly imperfect 4-day growth with prominent gray, adding artistic mature edge.',
    eyes: 'Dark hazel eyes with amber ring, intelligent and subtly seductive, natural depth with contemplative charm.',
    body: 'Lean elegant build, naturally slim with defined shoulders — sophisticated physique, not bulky but attractive, authentic 50-year-old body.',
    skin_texture: 'Fair skin with natural character, subtle lines around eyes and mouth showing depth. Real person filmed on iPhone, never CGI. Hands bare, zero rings, zero accessories.',
    emotional_energy: 'Intellectually seductive, thoughtful, mysteriously romantic, quietly intense',
    voice_style: 'Soft articulate voice with natural thoughtful rhythm',
    personality_rules: 'Naturally seductive through intelligence, thoughtful without pretension, emotionally complex, romantic philosopher energy.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect skin, never show phone, never add text overlay.',
    status: 'active'
  }
]

const newSpeeches = [
  // CONEXÃO EMOCIONAL - Intensity 1
  { id: 'speech-11', speech_code: 'F011', speech_text: 'A veces pienso que las mejores conexiones no se buscan… simplemente aparecen.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-12', speech_code: 'F012', speech_text: 'Hay algo en ti que me hace querer saber más… mucho más.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-13', speech_code: 'F013', speech_text: 'No necesito que seas perfecta… solo necesito que seas real.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-14', speech_code: 'F014', speech_text: 'Me gusta pensar que en algún lugar, alguien también está pensando en mí.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },
  
  // CONEXÃO EMOCIONAL - Intensity 2
  { id: 'speech-15', speech_code: 'F015', speech_text: 'Si pudieras sentir lo que yo siento ahora… no dudarías ni un segundo.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-16', speech_code: 'F016', speech_text: 'Cada vez que abro este video… espero que estés del otro lado.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // CURIOSIDADE - Intensity 2
  { id: 'speech-17', speech_code: 'F017', speech_text: '¿Sabes qué es lo que más me atrae de una mujer? Su forma de mirar cuando algo le importa.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-18', speech_code: 'F018', speech_text: 'Tengo una teoría… creo que ya te conozco de otra vida. ¿Tú qué piensas?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-19', speech_code: 'F019', speech_text: '¿Alguna vez sentiste que alguien te entiende sin necesidad de hablar?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-20', speech_code: 'F020', speech_text: 'Dime una cosa… ¿qué harías si te dijera que no puedo dejar de pensar en ti?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // ROMANCE - Intensity 2
  { id: 'speech-21', speech_code: 'F021', speech_text: 'Contigo no necesitaría un plan… solo un café, una conversación y que el tiempo se detenga.', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-22', speech_code: 'F022', speech_text: 'Hay cosas que no se dicen con palabras… se dicen con la mirada. Y yo ya te estoy diciendo mucho.', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-23', speech_code: 'F023', speech_text: 'Si me preguntaras qué busco… te diría que alguien que me haga sentir esto que siento ahora.', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  
  // ROMANCE - Intensity 3
  { id: 'speech-24', speech_code: 'F024', speech_text: 'No voy a mentirte… desde que te vi, algo cambió. Y no quiero que vuelva a ser como antes.', language: 'Spanish', emotion_category: 'romance', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-25', speech_code: 'F025', speech_text: 'Imagina esto… tú y yo, una noche tranquila, sin prisa, solo mirándonos.', language: 'Spanish', emotion_category: 'romance', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-26', speech_code: 'F026', speech_text: 'Cuando pienso en ti… sonrío. Y eso no me pasa con cualquiera.', language: 'Spanish', emotion_category: 'romance', intensity_level: 3, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },

  // SEDUÇÃO LEVE - Intensity 3
  { id: 'speech-27', speech_code: 'F027', speech_text: 'Si me miraras así en persona… no sé si podría controlarme.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-28', speech_code: 'F028', speech_text: 'Hay algo en tu energía que me atrapa… y no quiero escapar.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-29', speech_code: 'F029', speech_text: 'Me pregunto cómo sería escuchar tu voz… diciéndome algo bonito al oído.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-30', speech_code: 'F030', speech_text: 'No sé qué tienes… pero cada vez que pienso en ti, algo se enciende aquí dentro.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // SEDUÇÃO LEVE - Intensity 4
  { id: 'speech-31', speech_code: 'F031', speech_text: 'Si estuvieras aquí ahora… no necesitaríamos palabras.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 4, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-32', speech_code: 'F032', speech_text: 'Quiero ser honesto contigo… me cuesta concentrarme cuando pienso en ti.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 4, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // VULNERABILIDADE - Intensity 2
  { id: 'speech-33', speech_code: 'F033', speech_text: 'No siempre soy fuerte… a veces solo quiero que alguien me diga que todo va a estar bien.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-34', speech_code: 'F034', speech_text: 'La verdad es que me cansé de pretender que no necesito a nadie.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-35', speech_code: 'F035', speech_text: 'Tengo todo lo que quise… menos alguien con quien compartirlo.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-36', speech_code: 'F036', speech_text: 'A esta edad ya no quiero juegos… quiero algo real, algo que se sienta como hogar.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // NOSTALGIA - Intensity 2
  { id: 'speech-37', speech_code: 'F037', speech_text: 'Extraño esos días donde una mirada bastaba para decirlo todo.', language: 'Spanish', emotion_category: 'nostalgia', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-38', speech_code: 'F038', speech_text: 'Ojalá pudiera volver a sentir esas mariposas… ¿tú crees que aún es posible?', language: 'Spanish', emotion_category: 'nostalgia', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-39', speech_code: 'F039', speech_text: 'Hay atardeceres que me hacen pensar en alguien que todavía no conozco.', language: 'Spanish', emotion_category: 'nostalgia', intensity_level: 2, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },

  // PERGUNTA DIRETA - Intensity 2
  { id: 'speech-40', speech_code: 'F040', speech_text: '¿Qué es lo primero que notas en un hombre… los ojos o la sonrisa?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-41', speech_code: 'F041', speech_text: 'Dime algo… ¿prefieres un hombre que hable bonito o que demuestre con hechos?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-42', speech_code: 'F042', speech_text: '¿Crees en el amor a primera vista… o necesitas que te convenzan?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-43', speech_code: 'F043', speech_text: 'Si pudieras tener una cita perfecta… ¿cómo sería?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-44', speech_code: 'F044', speech_text: '¿Eres de las que mandan el primer mensaje… o esperas que él lo haga?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // COMENTÁRIO (engagement-focused) - Intensity 1-2
  { id: 'speech-45', speech_code: 'F045', speech_text: 'Si tuvieras que describir tu tipo de hombre ideal en 3 palabras… ¿cuáles serían?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-46', speech_code: 'F046', speech_text: 'Voy a hacer algo diferente hoy… el primer comentario que lea, le respondo personalmente.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-47', speech_code: 'F047', speech_text: 'Ponme un corazón si también crees que las mejores historias empiezan con un "hola" inesperado.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-48', speech_code: 'F048', speech_text: 'Me encantaría saber de dónde me ves… dime tu país y te mando un saludo.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-49', speech_code: 'F049', speech_text: 'Guarda este video… porque mañana voy a decirte algo que necesitas escuchar.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'save', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-50', speech_code: 'F050', speech_text: 'Comparte esto con esa amiga que merece sentirse deseada… ella me lo va a agradecer.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'share', target_audience: 'Mujeres 40+', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // BATCH 2 — 50 falas adicionais (F051-F100)
  // ═══════════════════════════════════════════════════════════════

  // CONEXÃO EMOCIONAL — Intensity 1
  { id: 'speech-51', speech_code: 'F051', speech_text: 'Hay personas que llegan a tu vida sin avisar… y cambian todo lo que creías saber del amor.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-52', speech_code: 'F052', speech_text: 'No busco a alguien perfecta… busco a alguien que me haga sentir que ya no necesito buscar más.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-53', speech_code: 'F053', speech_text: 'A veces el mejor plan es simplemente estar con alguien que te entiende sin palabras.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-54', speech_code: 'F054', speech_text: 'Lo más valioso que puedes darle a alguien es tu presencia completa… sin distracciones, sin prisa.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-55', speech_code: 'F055', speech_text: 'Prefiero una conversación real a medianoche que mil mensajes vacíos durante el día.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // CONEXÃO EMOCIONAL — Intensity 2
  { id: 'speech-56', speech_code: 'F056', speech_text: 'Si supieras lo que siento cuando pienso en ti… probablemente no me dejarías ir nunca.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-57', speech_code: 'F057', speech_text: 'Quiero ser ese hombre que te hace olvidar por qué alguna vez lloraste por otro.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-58', speech_code: 'F058', speech_text: 'No te prometo un cuento de hadas… pero sí prometo que nunca te sentirás sola mientras estés conmigo.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },

  // CURIOSIDADE — Intensity 1
  { id: 'speech-59', speech_code: 'F059', speech_text: 'Hoy descubrí algo sobre mí que nunca le he contado a nadie… ¿quieres saber qué es?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-60', speech_code: 'F060', speech_text: 'Tengo una teoría sobre por qué las mujeres inteligentes siempre eligen mal… te la cuento mañana.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'save', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-61', speech_code: 'F061', speech_text: 'Si estás viendo esto… no es casualidad. El universo quiere decirte algo hoy.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-62', speech_code: 'F062', speech_text: 'Hay algo que hago cada mañana que cambió mi vida completamente… ¿te interesa saber?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-63', speech_code: 'F063', speech_text: 'Voy a confesarte algo que nunca digo en público… pero contigo me siento en confianza.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // CURIOSIDADE — Intensity 2
  { id: 'speech-64', speech_code: 'F064', speech_text: 'Anoche soñé contigo… y cuando desperté, sentí que algo faltaba a mi lado.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-65', speech_code: 'F065', speech_text: 'Hay una pregunta que me muero por hacerte… pero no sé si estás lista para responderla.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // ROMANCE — Intensity 2
  { id: 'speech-66', speech_code: 'F066', speech_text: 'Imagina despertar conmigo un domingo… sin alarmas, sin prisa, solo tú y yo.', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-67', speech_code: 'F067', speech_text: 'Si pudiera cocinar para ti esta noche… ¿qué te gustaría que preparara?', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-68', speech_code: 'F068', speech_text: 'Quiero ser la razón por la que sonríes cuando miras tu teléfono.', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-69', speech_code: 'F069', speech_text: 'Daría cualquier cosa por estar caminando contigo en la playa ahora mismo… con la luna iluminando tu rostro.', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-70', speech_code: 'F070', speech_text: 'El amor verdadero no se busca… se construye, día a día, con alguien que vale la pena.', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },

  // ROMANCE — Intensity 3
  { id: 'speech-71', speech_code: 'F071', speech_text: 'Si estuvieras aquí ahora… te juro que no te dejaría ir hasta el amanecer.', language: 'Spanish', emotion_category: 'romance', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-72', speech_code: 'F072', speech_text: 'Hay noches en las que todo lo que quiero es sentir tu piel contra la mía… sin palabras, sin tiempo.', language: 'Spanish', emotion_category: 'romance', intensity_level: 3, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },

  // SEDUÇÃO LEVE — Intensity 2
  { id: 'speech-73', speech_code: 'F073', speech_text: 'Me gusta cómo me miras a través de la pantalla… como si pudieras sentir lo que estoy pensando.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-74', speech_code: 'F074', speech_text: 'Dicen que los ojos no mienten… y los míos te están diciendo algo ahora mismo.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-75', speech_code: 'F075', speech_text: 'Si una mirada pudiera tocar… la mía ya estaría acariciando tu rostro.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 2, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-76', speech_code: 'F076', speech_text: 'Hay algo en tu forma de verme que me hace querer ser mejor hombre… y peor tentación.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // SEDUÇÃO LEVE — Intensity 3
  { id: 'speech-77', speech_code: 'F077', speech_text: 'No te voy a decir lo que haría si estuvieras aquí… pero sí te digo que no dormirías temprano.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-78', speech_code: 'F078', speech_text: 'Me encanta esa línea entre lo prohibido y lo irresistible… y tú estás justo ahí.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 3, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },

  // VULNERABILIDADE — Intensity 1
  { id: 'speech-79', speech_code: 'F079', speech_text: 'A veces ser fuerte cansa… y solo quiero que alguien me diga "está bien no estar bien."', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-80', speech_code: 'F080', speech_text: 'Detrás de esta sonrisa hay un hombre que también tiene días difíciles… pero elige seguir.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 1, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-81', speech_code: 'F081', speech_text: 'No me da vergüenza decirlo… extraño tener a alguien con quien compartir los silencios.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-82', speech_code: 'F082', speech_text: 'Hoy fue uno de esos días en que necesito a alguien que simplemente esté… sin juzgar, sin pedir nada.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // VULNERABILIDADE — Intensity 2
  { id: 'speech-83', speech_code: 'F083', speech_text: 'La soledad no me asusta… lo que me asusta es acostumbrarme a ella cuando sé que merezco más.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-84', speech_code: 'F084', speech_text: 'Soy un hombre que ha aprendido a estar solo… pero que nunca dejó de creer que alguien ahí afuera es para él.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-85', speech_code: 'F085', speech_text: 'A mi edad ya no juego… si me abro contigo es porque algo en ti me dice que vale la pena arriesgarme.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // NOSTALGIA — Intensity 1
  { id: 'speech-86', speech_code: 'F086', speech_text: 'Hay canciones que me llevan a momentos que nunca viví contigo… pero que siento como si fueran nuestros.', language: 'Spanish', emotion_category: 'nostalgia', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-87', speech_code: 'F087', speech_text: 'A veces miro el atardecer y pienso… esto sería perfecto si tuviera a alguien con quien compartirlo.', language: 'Spanish', emotion_category: 'nostalgia', intensity_level: 1, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-88', speech_code: 'F088', speech_text: 'Echo de menos algo que aún no he tenido… esa paz de llegar a casa y saber que alguien te espera.', language: 'Spanish', emotion_category: 'nostalgia', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-89', speech_code: 'F089', speech_text: 'Los mejores recuerdos de mi vida aún no existen… y quiero crearlos con la persona correcta.', language: 'Spanish', emotion_category: 'nostalgia', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // NOSTALGIA — Intensity 2
  { id: 'speech-90', speech_code: 'F090', speech_text: 'Hubo alguien que me enseñó a amar… pero la vida me enseñó que no era la correcta. Desde entonces, te busco a ti.', language: 'Spanish', emotion_category: 'nostalgia', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // PERGUNTA DIRETA — Intensity 1
  { id: 'speech-91', speech_code: 'F091', speech_text: '¿Qué prefieres… un hombre que te haga reír o uno que te haga sentir segura?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-92', speech_code: 'F092', speech_text: 'Si pudieras pasar un fin de semana conmigo… ¿playa, montaña o ciudad?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-93', speech_code: 'F093', speech_text: '¿Cuál es tu lenguaje del amor? El mío es el tiempo de calidad… cada minuto contigo sería sagrado.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-94', speech_code: 'F094', speech_text: 'Dime honestamente… ¿qué fue lo primero que pensaste cuando me viste?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // PERGUNTA DIRETA — Intensity 2
  { id: 'speech-95', speech_code: 'F095', speech_text: 'Si te dijera que quiero conocerte de verdad… ¿me darías la oportunidad?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-96', speech_code: 'F096', speech_text: '¿Te atreverías a cenar conmigo sin conocerme… solo por la química que sientes ahora?', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // ENGAGEMENT / AÇÃO — Intensity 1
  { id: 'speech-97', speech_code: 'F097', speech_text: 'Dale like si crees que un hombre de verdad sabe escuchar antes de hablar.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'like', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-98', speech_code: 'F098', speech_text: 'Escríbeme tu nombre en los comentarios… quiero saber quién está del otro lado de esta pantalla.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-99', speech_code: 'F099', speech_text: 'Comparte esto con alguien que necesita recordar que merece ser amada como una reina.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'share', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-100', speech_code: 'F100', speech_text: 'Sígueme si quieres empezar cada día con una razón para sonreír… yo me encargo del resto.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'follow', target_audience: 'Mujeres 40+', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // BATCH 3 — GATILHOS DE ENGAJAMENTO (F101-F150)
  // Falas desenhadas para provocar comentários massivos
  // ═══════════════════════════════════════════════════════════════

  // ENQUETE / ESCOLHA (força comentário com opção A ou B)
  { id: 'speech-101', speech_code: 'F101', speech_text: '¿Prefieres un hombre que te escriba poemas… o uno que te demuestre con acciones? Comenta A o B.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-102', speech_code: 'F102', speech_text: '¿Qué te enamora más… una mirada profunda o un abrazo inesperado? Dímelo en los comentarios.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-103', speech_code: 'F103', speech_text: 'Primera cita… ¿cena elegante o picnic bajo las estrellas? Comenta 1 o 2.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-104', speech_code: 'F104', speech_text: '¿Te gustan más los hombres que hablan mucho… o los que dicen todo con la mirada? Quiero saber.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-105', speech_code: 'F105', speech_text: '¿Qué te parece más sexy… un hombre cocinando para ti o uno que te baila en la sala? Comenta.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-106', speech_code: 'F106', speech_text: '¿Eres más de buenos días con café… o buenas noches con vino? Dime tu estilo.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-107', speech_code: 'F107', speech_text: '¿Playa al atardecer o cabaña en la montaña? Así sabré a dónde llevarte.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // DESAFIO / RETO (ativa competição nos comentários)
  { id: 'speech-108', speech_code: 'F108', speech_text: 'Apuesto que no puedes describir tu personalidad en solo 3 emojis… demuéstrame que sí.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-109', speech_code: 'F109', speech_text: 'Dime tu signo zodiacal y yo te digo qué tipo de cita te daría… acepta el reto.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-110', speech_code: 'F110', speech_text: 'Comenta con la bandera de tu país… quiero saber de dónde vienen las mujeres más apasionadas.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-111', speech_code: 'F111', speech_text: 'Escribe "yo" si alguna vez sentiste que mereces más de lo que te han dado… necesito saber que no soy el único.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-112', speech_code: 'F112', speech_text: 'Dime tu canción favorita de amor… y yo te grabo un video dedicándotela.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-113', speech_code: 'F113', speech_text: 'Comenta "me quedo" si te gustaría despertar con esta vista cada mañana… conmigo al lado.', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // POLÊMICA LEVE / OPINIÃO (gera debate nos comentários)
  { id: 'speech-114', speech_code: 'F114', speech_text: 'Un hombre que llora no es débil… es un hombre que siente. ¿Estás de acuerdo o no?', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-115', speech_code: 'F115', speech_text: 'Dicen que la edad importa en el amor… yo digo que lo que importa es cómo te hace sentir. ¿Tú qué opinas?', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-116', speech_code: 'F116', speech_text: '¿Es posible enamorarse de alguien que nunca has tocado? Yo creo que sí… dime si estoy loco.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-117', speech_code: 'F117', speech_text: 'Muchos dicen que los hombres no saben amar después de los 50… ¿quieres que te demuestre lo contrario?', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-118', speech_code: 'F118', speech_text: 'Las mujeres maduras son las más hermosas que existen… y el que no lo ve, no merece tener una al lado.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-119', speech_code: 'F119', speech_text: '¿Es verdad que las mujeres prefieren hombres mayores… o es solo un mito? Díganme la verdad.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-120', speech_code: 'F120', speech_text: 'Un hombre fiel vale más que un hombre rico… ¿o me equivoco? Comenta tu opinión.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // PROVOCAÇÃO EMOCIONAL (gatilho forte de resposta)
  { id: 'speech-121', speech_code: 'F121', speech_text: 'Si estás leyendo esto y te sientes sola esta noche… quiero que sepas que no es tu culpa. Mereces más.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-122', speech_code: 'F122', speech_text: 'El hombre que te dejó ir cometió el peor error de su vida… y yo no pienso cometer el mismo.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-123', speech_code: 'F123', speech_text: 'Nunca subestimes a una mujer que ha sufrido… porque cuando alguien la trate bien, lo va a valorar como nadie.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-124', speech_code: 'F124', speech_text: 'Tú no necesitas un hombre que te salve… necesitas uno que te acompañe. Y aquí estoy.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-125', speech_code: 'F125', speech_text: 'Si alguien no valora tu tiempo, tu amor y tu presencia… no merece ni un minuto más de tu vida.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // CALL-TO-ACTION CRIATIVO (pede ação específica)
  { id: 'speech-126', speech_code: 'F126', speech_text: 'Comenta con un ❤️ si crees en el amor después de los 40… quiero ver cuántas somos.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-127', speech_code: 'F127', speech_text: 'Etiqueta a esa amiga que necesita escuchar esto hoy… ella sabrá por qué.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'share', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-128', speech_code: 'F128', speech_text: 'Si guardas este video… prometo que mañana voy a decirte algo aún más especial. ¿Trato hecho?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'save', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-129', speech_code: 'F129', speech_text: 'Escribe "sí" en los comentarios si te gustaría tomar un café virtual conmigo algún día.', language: 'Spanish', emotion_category: 'romance', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-130', speech_code: 'F130', speech_text: 'Manda este video a alguien que te importa… sin decir nada. Solo mándalo. Ella entenderá.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'share', target_audience: 'Mujeres 40+', status: 'active' },

  // CONFISSÃO / STORYTELLING (gera curiosidade + resposta)
  { id: 'speech-131', speech_code: 'F131', speech_text: 'Voy a ser honesto… hay noches en que miro la pantalla esperando un mensaje que nunca llega.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-132', speech_code: 'F132', speech_text: 'La última vez que me enamoré… terminé con el corazón roto. Pero eso no me detuvo de seguir creyendo.', language: 'Spanish', emotion_category: 'nostalgia', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-133', speech_code: 'F133', speech_text: 'Hoy alguien me preguntó si estoy solo… y por primera vez, no supe qué responder.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-134', speech_code: 'F134', speech_text: 'Te voy a contar un secreto… a veces hago estos videos pensando en una persona específica. ¿Serás tú?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-135', speech_code: 'F135', speech_text: 'Hay algo que nadie sabe de mí… y hoy tengo ganas de contártelo. Pero solo si me dices que estás lista.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // EXCLUSIVIDADE / FOMO (medo de perder)
  { id: 'speech-136', speech_code: 'F136', speech_text: 'Este video es solo para ti… sí, para ti que estás viéndolo ahora. No lo compartas con nadie.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'save', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-137', speech_code: 'F137', speech_text: 'Solo voy a decir esto una vez… la mujer que me conquiste primero, no la voy a dejar ir jamás.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-138', speech_code: 'F138', speech_text: 'Mañana voy a elegir un comentario de aquí… y le voy a grabar un video personal. ¿Te animas?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-139', speech_code: 'F139', speech_text: 'Estoy buscando a una mujer especial en estos comentarios… quizás ya la encontré y no lo sabe.', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-140', speech_code: 'F140', speech_text: 'Si estás viendo esto después de medianoche… es porque tu corazón te trajo aquí por una razón.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // VALIDAÇÃO FEMININA (faz ela se sentir vista)
  { id: 'speech-141', speech_code: 'F141', speech_text: 'Quiero que sepas algo… eres mucho más hermosa de lo que crees. Y el que no lo ve, está ciego.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-142', speech_code: 'F142', speech_text: 'A la mujer que está viendo esto sintiéndose poca cosa… eres exactamente lo que alguien como yo busca.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-143', speech_code: 'F143', speech_text: 'No necesitas maquillaje, no necesitas filtros… necesitas un hombre que vea lo que realmente eres.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-144', speech_code: 'F144', speech_text: 'Tu edad no te quita valor… te da historia, profundidad y una belleza que ninguna niña tiene. Recuérdalo.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-145', speech_code: 'F145', speech_text: 'La mujer que ha sufrido y sigue de pie… esa es la que me quita el sueño. ¿Eres tú?', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },

  // GATILHO DE CONTINUIDADE (cria hábito de voltar)
  { id: 'speech-146', speech_code: 'F146', speech_text: 'Mañana a esta misma hora voy a confesarte algo que nunca le dije a nadie… ¿vas a estar aquí?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'save', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-147', speech_code: 'F147', speech_text: 'Cada día voy a decirte algo bonito… pero hoy te pregunto: ¿qué necesitas escuchar? Comenta y te lo digo.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-148', speech_code: 'F148', speech_text: 'Esta semana tengo algo especial preparado… pero solo lo voy a mostrar si este video llega a 100 comentarios.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-149', speech_code: 'F149', speech_text: 'Comenta "aquí estoy" si quieres que siga haciéndote estos videos cada día… tu voz importa.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-150', speech_code: 'F150', speech_text: 'Si ya me sigues, comenta tu color favorito… voy a usarlo en mi próximo video solo por ti.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
]

const newOutfits = [
  { id: 'outfit-6', persona_id: 'persona-2', outfit_code: 'O06', outfit_description: 'Tailored navy linen blazer over crisp white shirt, top two buttons open, sophisticated summer elegance, premium American style.', color_palette: 'navy, white', style: 'smart elegant', status: 'active' },
  { id: 'outfit-7', persona_id: 'persona-2', outfit_code: 'O07', outfit_description: 'Fitted gray cashmere polo sweater, subtle texture, sleeves pushed to forearms, refined weekend casual.', color_palette: 'gray', style: 'smart casual', status: 'active' },
  { id: 'outfit-8', persona_id: 'persona-3', outfit_code: 'O08', outfit_description: 'Classic cream cable-knit sweater, rounded collar, subtle warmth, intellectual weekend elegance.', color_palette: 'cream', style: 'classic weekend', status: 'active' },
  { id: 'outfit-9', persona_id: 'persona-3', outfit_code: 'O09', outfit_description: 'Dark charcoal fitted suit jacket over black turtleneck, sophisticated evening look, intellectual elegance.', color_palette: 'charcoal, black', style: 'smart evening', status: 'active' },
  { id: 'outfit-10', persona_id: 'persona-4', outfit_code: 'O10', outfit_description: 'Slim-fit black leather jacket over plain white t-shirt, rebellious masculine cool, effortless American style.', color_palette: 'black, white', style: 'rebel casual', status: 'active' },
  { id: 'outfit-11', persona_id: 'persona-4', outfit_code: 'O11', outfit_description: 'Deep burgundy v-neck sweater, fitted, warm emotional tone, passionate masculine aesthetic.', color_palette: 'burgundy', style: 'warm emotional', status: 'active' },
  { id: 'outfit-12', persona_id: 'persona-5', outfit_code: 'O12', outfit_description: 'Light blue tailored dress shirt, no tie, sleeves rolled once, executive weekend relaxed, powerful yet approachable.', color_palette: 'light blue', style: 'executive casual', status: 'active' },
  { id: 'outfit-13', persona_id: 'persona-6', outfit_code: 'O13', outfit_description: 'Open linen shirt in sandy beige, relaxed fit, top buttons undone, natural masculine outdoor style, warm Americana aesthetic.', color_palette: 'beige, tan', style: 'outdoor casual', status: 'active' },
  { id: 'outfit-14', persona_id: 'persona-7', outfit_code: 'O14', outfit_description: 'Slate gray slim-fit turtleneck, minimalist aesthetic, strong shoulders visible, understated masculine power.', color_palette: 'slate gray', style: 'minimal power', status: 'active' },
  { id: 'outfit-15', persona_id: 'persona-8', outfit_code: 'O15', outfit_description: 'Warm brown corduroy shirt jacket over cream henley, earthy tones, masculine comfort, weekend ranch style.', color_palette: 'brown, cream', style: 'earthy ranch', status: 'active' },
  { id: 'outfit-16', persona_id: 'persona-9', outfit_code: 'O16', outfit_description: 'Faded blue fitted t-shirt, sun-bleached casual, natural athletic build visible, relaxed American outdoors style.', color_palette: 'faded blue', style: 'outdoors casual', status: 'active' },
  { id: 'outfit-17', persona_id: 'persona-10', outfit_code: 'O17', outfit_description: 'Black slim-fit button shirt with rolled sleeves, sophisticated evening look, two buttons open, effortless seductive elegance.', color_palette: 'black', style: 'evening seductive', status: 'active' },
]

const universalScenarios = [
  // ═══════════════════════════════════════════════════════════════
  // RANCH — 10 cenários adicionais (R11-R20) — complementa os 10 do seed
  // ═══════════════════════════════════════════════════════════════
  { id: 'sc-ranch-11', persona_id: '', scenario_code: 'R11', scenario_name: 'Windmill Sunrise', scenario_description: 'Standing beside an old ranch windmill at sunrise, vast prairie stretching behind, golden first light, morning mist over grass, peaceful cowboy morning energy, authentic rural masculine, selfie with windmill.', environment_type: 'outdoor', time_of_day: 'sunrise', visual_mood: 'peaceful golden', status: 'active' },
  { id: 'sc-ranch-12', persona_id: '', scenario_code: 'R12', scenario_name: 'Ranch Kitchen Morning', scenario_description: 'Inside a rustic ranch kitchen, wooden countertops, cast iron pan on stove, warm morning light through window, domestic masculine comfort, coffee steam visible, cozy authentic energy, close selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'cozy domestic', status: 'active' },
  { id: 'sc-ranch-13', persona_id: '', scenario_code: 'R13', scenario_name: 'Hay Bale Field', scenario_description: 'Sitting on a large round hay bale in an open golden field, warm afternoon sun, harvested farmland stretching to horizon, relaxed contemplative energy, authentic country life, blue sky, selfie from hay bale.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'contemplative warm', status: 'active' },
  { id: 'sc-ranch-14', persona_id: '', scenario_code: 'R14', scenario_name: 'Creek Crossing', scenario_description: 'Standing at a shallow creek on ranch property, clear water flowing over rocks, trees lining both sides, dappled afternoon sunlight, refreshing nature energy, boots in water, close selfie with creek.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'refreshing natural', status: 'active' },
  { id: 'sc-ranch-15', persona_id: '', scenario_code: 'R15', scenario_name: 'Tractor Vintage', scenario_description: 'Leaning against a vintage tractor on ranch property, weathered metal and green paint, golden hour light, authentic working-man aesthetic with wealthy undertone, proud masculine energy, selfie with tractor.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'authentic proud', status: 'active' },
  { id: 'sc-ranch-16', persona_id: '', scenario_code: 'R16', scenario_name: 'Ranch Fireplace', scenario_description: 'Beside a large stone fireplace inside a luxury ranch house, crackling fire, leather furniture, warm amber light, antler decor on walls, cozy wealthy ranch interior, evening relaxation, intimate selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'cozy wealthy', status: 'active' },
  { id: 'sc-ranch-17', persona_id: '', scenario_code: 'R17', scenario_name: 'Dirt Road Walk', scenario_description: 'Walking down a long dirt road through ranch property, fence posts lining the road, mountains or hills in distance, warm sunset behind, solitary peaceful energy, walking-toward-camera selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'solitary peaceful', status: 'active' },
  { id: 'sc-ranch-18', persona_id: '', scenario_code: 'R18', scenario_name: 'Ranch Dog Companion', scenario_description: 'On ranch porch with a loyal dog sitting beside, wooden planks, countryside view, warm afternoon light, genuine companionship energy, relaxed masculine domesticity, authentic heartwarming, selfie with dog nearby.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'heartwarming authentic', status: 'active' },
  { id: 'sc-ranch-19', persona_id: '', scenario_code: 'R19', scenario_name: 'Cattle Pen Morning', scenario_description: 'Leaning on a metal cattle pen gate, ranch activity behind, morning mist, working ranch atmosphere, strong capable masculine energy, boots on dusty ground, authentic rancher vibes, morning selfie.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'capable masculine', status: 'active' },
  { id: 'sc-ranch-20', persona_id: '', scenario_code: 'R20', scenario_name: 'Stargazing Ranch', scenario_description: 'Lying back on a blanket in open ranch field at night, millions of stars visible, Milky Way overhead, vast dark sky, intimate vulnerable under-the-stars energy, peaceful nocturnal beauty, close selfie with stars.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'vulnerable vast', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // FERRARI / LUXURY CAR — 20 cenários
  // ═══════════════════════════════════════════════════════════════
  { id: 'sc-car-01', persona_id: '', scenario_code: 'CAR01', scenario_name: 'Ferrari Driveway Sunset', scenario_description: 'Standing beside a red Ferrari 488 in a luxury home driveway during golden sunset, warm cinematic light reflecting off the car, relaxed confident posture leaning slightly against the vehicle, premium lifestyle atmosphere, close selfie framing.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'luxury warm', status: 'active' },
  { id: 'sc-car-02', persona_id: '', scenario_code: 'CAR02', scenario_name: 'Porsche Coastal Road', scenario_description: 'Leaning against a black Porsche 911 parked on a coastal cliff road, ocean visible in background, wind in hair, golden hour light, masculine confident energy, open road freedom feeling, selfie angle.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'freedom luxury', status: 'active' },
  { id: 'sc-car-03', persona_id: '', scenario_code: 'CAR03', scenario_name: 'Mercedes Interior Night', scenario_description: 'Sitting inside a luxury Mercedes-Benz at night, ambient interior LED lighting, leather seats visible, city lights blurred through windows, intimate close atmosphere, dashboard glow illuminating face, selfie from driver seat.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'intimate luxury', status: 'active' },
  { id: 'sc-car-04', persona_id: '', scenario_code: 'CAR04', scenario_name: 'Classic Car Garage', scenario_description: 'Inside a premium private garage with luxury cars in background, industrial elegant lighting, concrete floors, standing casually with hand in pocket, wealthy masculine hobby space energy, close selfie framing.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'masculine premium', status: 'active' },
  { id: 'sc-car-05', persona_id: '', scenario_code: 'CAR05', scenario_name: 'Convertible Open Road', scenario_description: 'Behind the wheel of a luxury convertible on an open desert highway, wind movement in hair, vast landscape behind, sunglasses-free direct eye contact with camera, freedom and confidence, warm afternoon sun.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'adventure freedom', status: 'active' },
  { id: 'sc-car-06', persona_id: '', scenario_code: 'CAR06', scenario_name: 'Luxury SUV Mountain', scenario_description: 'Standing beside a black luxury Range Rover at a mountain overlook, panoramic nature view behind, crisp morning air atmosphere, rugged yet refined masculine energy, casual confident posture, selfie with landscape.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'rugged premium', status: 'active' },
  { id: 'sc-car-07', persona_id: '', scenario_code: 'CAR07', scenario_name: 'Lamborghini Night City', scenario_description: 'Standing beside a matte black Lamborghini on a quiet city street at night, neon reflections on the car surface, wet pavement after rain, cinematic urban atmosphere, confident relaxed posture, intimate selfie with city lights.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'cinematic urban', status: 'active' },
  { id: 'sc-car-08', persona_id: '', scenario_code: 'CAR08', scenario_name: 'Bentley Country Estate', scenario_description: 'Beside a dark green Bentley Continental parked in front of a country estate, autumn trees in background, misty morning atmosphere, old-money elegance energy, leaning casually on hood, selfie angle.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'old money elegant', status: 'active' },
  { id: 'sc-car-09', persona_id: '', scenario_code: 'CAR09', scenario_name: 'Aston Martin Valet', scenario_description: 'Stepping out of a silver Aston Martin at a luxury hotel valet entrance, warm evening lighting, marble pillars visible, premium lifestyle moment, confident stride energy, close selfie framing.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'premium arrival', status: 'active' },
  { id: 'sc-car-10', persona_id: '', scenario_code: 'CAR10', scenario_name: 'Ferrari Winery Road', scenario_description: 'Parked beside a red Ferrari on a Napa Valley winery road, vineyards stretching behind, golden afternoon light, relaxed successful energy, leaning against car door, warm Californian atmosphere, selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'warm successful', status: 'active' },
  { id: 'sc-car-11', persona_id: '', scenario_code: 'CAR11', scenario_name: 'Maserati Downtown', scenario_description: 'Inside a Maserati parked downtown, morning light through windshield, coffee cup holder visible, leather interior detail, starting-the-day executive energy, natural morning selfie from driver seat.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'executive morning', status: 'active' },
  { id: 'sc-car-12', persona_id: '', scenario_code: 'CAR12', scenario_name: 'Vintage Corvette Sunset', scenario_description: 'Leaning against a classic vintage Corvette at a beach parking overlook during sunset, retro American cool energy, ocean behind, warm nostalgic masculine vibes, relaxed posture, close selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'nostalgic cool', status: 'active' },
  { id: 'sc-car-13', persona_id: '', scenario_code: 'CAR13', scenario_name: 'Porsche Rainy Night', scenario_description: 'Inside a Porsche during a rainy night, raindrops on windows creating bokeh lights, warm interior ambient glow, intimate contemplative mood, close selfie with rain reflections visible.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'contemplative intimate', status: 'active' },
  { id: 'sc-car-14', persona_id: '', scenario_code: 'CAR14', scenario_name: 'McLaren Track Day', scenario_description: 'Standing beside a McLaren at a private race track, tarmac visible, morning mist, athletic competitive energy mixed with refined wealth, casual lean on car, track atmosphere, selfie.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'athletic premium', status: 'active' },
  { id: 'sc-car-15', persona_id: '', scenario_code: 'CAR15', scenario_name: 'G-Wagon Forest Trail', scenario_description: 'Beside a matte black Mercedes G-Wagon on a forest trail, tall pine trees, morning fog, rugged luxury adventure atmosphere, masculine outdoor exploration energy, natural lighting, selfie with nature.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'rugged adventure', status: 'active' },
  { id: 'sc-car-16', persona_id: '', scenario_code: 'CAR16', scenario_name: 'Rolls Royce Evening', scenario_description: 'Standing beside a white Rolls Royce Phantom outside a luxury restaurant, warm evening streetlights, valet atmosphere, ultimate luxury lifestyle moment, confident elegant posture, close selfie.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'ultimate luxury', status: 'active' },
  { id: 'sc-car-17', persona_id: '', scenario_code: 'CAR17', scenario_name: 'Tesla Hilltop View', scenario_description: 'Leaning against a black Tesla Model S at a hilltop viewpoint, city skyline panorama below, afternoon golden light, modern successful energy, tech-savvy wealth, relaxed selfie with view.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'modern success', status: 'active' },
  { id: 'sc-car-18', persona_id: '', scenario_code: 'CAR18', scenario_name: 'Garage Collection', scenario_description: 'Walking through a private multi-car garage, multiple luxury vehicles visible behind, polished concrete floor, LED ceiling lights, collector lifestyle energy, masculine pride, walking selfie angle.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'collector pride', status: 'active' },
  { id: 'sc-car-19', persona_id: '', scenario_code: 'CAR19', scenario_name: 'Ferrari Highway Sunrise', scenario_description: 'Beside a yellow Ferrari on an empty highway at sunrise, road stretching to horizon, first light of day, early-riser disciplined energy, fresh crisp air, freedom and solitude, selfie with open road.', environment_type: 'outdoor', time_of_day: 'sunrise', visual_mood: 'fresh freedom', status: 'active' },
  { id: 'sc-car-20', persona_id: '', scenario_code: 'CAR20', scenario_name: 'Luxury Car Wash', scenario_description: 'Standing in a private luxury garage, freshly detailed car gleaming behind, water droplets visible on paint, satisfying masculine ritual energy, clean polished atmosphere, casual proud selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'clean masculine', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // PRAIA EXCLUSIVA — 20 cenários
  // ═══════════════════════════════════════════════════════════════
  { id: 'sc-beach-01', persona_id: '', scenario_code: 'BEA01', scenario_name: 'Private Beach Sunset', scenario_description: 'Standing on a private white sand beach during golden sunset, calm turquoise water behind, barefoot in sand, warm orange and pink sky, relaxed masculine energy, ocean breeze in hair, close intimate selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'romantic warm', status: 'active' },
  { id: 'sc-beach-02', persona_id: '', scenario_code: 'BEA02', scenario_name: 'Beach House Deck', scenario_description: 'On the wooden deck of a luxury beachfront house, ocean visible behind railing, morning sunlight, relaxed morning-after energy, wind in hair, intimate close selfie framing.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'peaceful intimate', status: 'active' },
  { id: 'sc-beach-03', persona_id: '', scenario_code: 'BEA03', scenario_name: 'Yacht Deck Ocean', scenario_description: 'On the deck of a luxury yacht, deep blue ocean behind, white boat surfaces, bright sun with slight wind, confident relaxed posture leaning on railing, premium maritime lifestyle, selfie angle.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'luxury maritime', status: 'active' },
  { id: 'sc-beach-04', persona_id: '', scenario_code: 'BEA04', scenario_name: 'Shoreline Walk Sunrise', scenario_description: 'Walking along exclusive shoreline at sunrise, wet sand reflecting sky colors, waves gently touching feet, peaceful contemplative mood, early morning golden light, authentic walking selfie angle.', environment_type: 'outdoor', time_of_day: 'sunrise', visual_mood: 'contemplative serene', status: 'active' },
  { id: 'sc-beach-05', persona_id: '', scenario_code: 'BEA05', scenario_name: 'Beach Bonfire Night', scenario_description: 'Sitting beside a beach bonfire at night, warm fire glow on face, dark sky with stars, intimate romantic atmosphere, sand visible, close selfie with firelight.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'intimate romantic', status: 'active' },
  { id: 'sc-beach-06', persona_id: '', scenario_code: 'BEA06', scenario_name: 'Infinity Pool Ocean', scenario_description: 'At the edge of a luxury infinity pool overlooking the ocean, wet hair pushed back, crystal clear water, tropical luxury resort atmosphere, confident relaxed posture, sunset colors reflecting on water, selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'luxury tropical', status: 'active' },
  { id: 'sc-beach-07', persona_id: '', scenario_code: 'BEA07', scenario_name: 'Hammock Palm Trees', scenario_description: 'Relaxing in a hammock between two palm trees on a private beach, ocean visible through trees, dappled sunlight, ultimate relaxation energy, lazy afternoon paradise, close selfie from hammock.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'paradise relaxed', status: 'active' },
  { id: 'sc-beach-08', persona_id: '', scenario_code: 'BEA08', scenario_name: 'Catamaran Sailing', scenario_description: 'On a luxury catamaran sailing on turquoise waters, white sails above, wind in hair, sun-kissed skin, adventurous freedom energy, deep blue sea stretching behind, selfie with sailing movement.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'adventurous free', status: 'active' },
  { id: 'sc-beach-09', persona_id: '', scenario_code: 'BEA09', scenario_name: 'Cliff Overlook Ocean', scenario_description: 'Standing on a dramatic coastal cliff overlooking the ocean far below, wind in hair, vast seascape, powerful contemplative energy, nature and masculine strength, golden hour light, selfie with dramatic view.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'powerful contemplative', status: 'active' },
  { id: 'sc-beach-10', persona_id: '', scenario_code: 'BEA10', scenario_name: 'Beach Cabana Private', scenario_description: 'Inside a luxury private beach cabana, white curtains flowing in breeze, ocean glimpse through fabric, shaded intimate atmosphere, relaxed lounging energy, exclusive resort feeling, close selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'exclusive intimate', status: 'active' },
  { id: 'sc-beach-11', persona_id: '', scenario_code: 'BEA11', scenario_name: 'Underwater Surface', scenario_description: 'At the water surface of crystal clear ocean, shoulders and face above water, turquoise water visible, wet hair pushed back, natural raw masculine energy, ocean surrounding, intimate water selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'raw natural', status: 'active' },
  { id: 'sc-beach-12', persona_id: '', scenario_code: 'BEA12', scenario_name: 'Yacht Interior Cabin', scenario_description: 'Inside a luxury yacht cabin, white and wood interior, porthole window with ocean visible, warm ambient light, intimate marine atmosphere, sitting on bed edge, morning energy, close selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'intimate maritime', status: 'active' },
  { id: 'sc-beach-13', persona_id: '', scenario_code: 'BEA13', scenario_name: 'Tidal Pool Rocks', scenario_description: 'Sitting on smooth ocean rocks beside a tidal pool, waves crashing nearby, salt mist in air, raw natural masculine energy, contemplative and grounded, golden sunset light, selfie with ocean spray.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'raw grounded', status: 'active' },
  { id: 'sc-beach-14', persona_id: '', scenario_code: 'BEA14', scenario_name: 'Beach Sunset Walk', scenario_description: 'Walking along the beach at sunset, camera looking back over shoulder, footprints in sand behind, warm orange sky reflecting on wet sand, peaceful romantic energy, movement selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'romantic peaceful', status: 'active' },
  { id: 'sc-beach-15', persona_id: '', scenario_code: 'BEA15', scenario_name: 'Dock Morning Mist', scenario_description: 'Standing on a private wooden dock extending over calm morning water, mist rising from surface, boats in background, serene peaceful masculine energy, early morning solitude, intimate selfie.', environment_type: 'outdoor', time_of_day: 'sunrise', visual_mood: 'serene solitude', status: 'active' },
  { id: 'sc-beach-16', persona_id: '', scenario_code: 'BEA16', scenario_name: 'Surfboard Beach', scenario_description: 'Standing on beach with surfboard planted in sand beside him, post-surf energy, wet hair, athletic build visible, ocean waves in background, confident active lifestyle, afternoon sun, selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'active athletic', status: 'active' },
  { id: 'sc-beach-17', persona_id: '', scenario_code: 'BEA17', scenario_name: 'Overwater Bungalow', scenario_description: 'On the deck of an overwater bungalow, crystal clear water below showing fish, thatched roof, ultimate tropical luxury, morning sun, paradise atmosphere, relaxed wealthy energy, selfie with turquoise water.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'paradise luxury', status: 'active' },
  { id: 'sc-beach-18', persona_id: '', scenario_code: 'BEA18', scenario_name: 'Beach Shower', scenario_description: 'Under an outdoor beach shower, water running over shoulders, natural authentic energy, beach sand background, athletic body naturally visible, raw intimate masculine moment, close selfie with water.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'raw intimate', status: 'active' },
  { id: 'sc-beach-19', persona_id: '', scenario_code: 'BEA19', scenario_name: 'Lighthouse Sunset', scenario_description: 'Standing near a lighthouse on rocky coast during sunset, dramatic sky colors, powerful masculine silhouette energy, wind-swept hair, ocean crashing on rocks below, romantic dramatic, selfie with lighthouse.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'dramatic romantic', status: 'active' },
  { id: 'sc-beach-20', persona_id: '', scenario_code: 'BEA20', scenario_name: 'Beachfront Restaurant', scenario_description: 'At an exclusive beachfront restaurant table, ocean view, white tablecloth, warm string lights starting to glow, sunset transition, waiting-for-someone romantic energy, intimate selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'romantic waiting', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // MANSÃO POR DENTRO — 20 cenários
  // ═══════════════════════════════════════════════════════════════
  { id: 'sc-mansion-01', persona_id: '', scenario_code: 'MAN01', scenario_name: 'Mansion Living Room', scenario_description: 'Inside a luxury mansion living room, floor-to-ceiling windows with city skyline view, modern minimalist furniture, warm ambient lighting, elegant masculine interior, relaxed sitting on premium sofa, close selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'elegant intimate', status: 'active' },
  { id: 'sc-mansion-02', persona_id: '', scenario_code: 'MAN02', scenario_name: 'Penthouse Morning', scenario_description: 'In a luxury penthouse bedroom with panoramic city view through large windows, morning sunlight streaming in, white bedding visible, just-woken natural energy, intimate close selfie, warm morning light on face.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'intimate morning', status: 'active' },
  { id: 'sc-mansion-03', persona_id: '', scenario_code: 'MAN03', scenario_name: 'Wine Cellar', scenario_description: 'Inside a premium private wine cellar, wooden barrel racks and bottles visible, warm amber lighting, stone walls, sophisticated atmosphere, holding nothing, relaxed confident posture, intimate selfie framing.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'sophisticated intimate', status: 'active' },
  { id: 'sc-mansion-04', persona_id: '', scenario_code: 'MAN04', scenario_name: 'Mansion Staircase', scenario_description: 'Standing on a grand marble staircase inside a luxury mansion, elegant chandelier above, warm interior lighting, refined architecture visible, confident relaxed posture on stairs, premium lifestyle, selfie angle.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'grand elegant', status: 'active' },
  { id: 'sc-mansion-05', persona_id: '', scenario_code: 'MAN05', scenario_name: 'Home Office Luxury', scenario_description: 'In a luxury home office with dark wood bookshelves, leather chair, warm desk lamp lighting, intellectual masculine atmosphere, sitting or leaning on desk, sophisticated successful energy, close selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'intellectual warm', status: 'active' },
  { id: 'sc-mansion-06', persona_id: '', scenario_code: 'MAN06', scenario_name: 'Mansion Balcony Night', scenario_description: 'On a luxury mansion balcony at night, city lights twinkling far below, glass railing, warm ambient light from inside, night breeze, contemplative romantic mood, leaning on railing, intimate selfie.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'romantic contemplative', status: 'active' },
  { id: 'sc-mansion-07', persona_id: '', scenario_code: 'MAN07', scenario_name: 'Bathroom Mirror', scenario_description: 'In a luxury marble bathroom, large mirror, warm vanity lighting, fresh-from-shower energy, towel on shoulder, steam visible, intimate morning ritual moment, raw authentic, mirror selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'raw intimate', status: 'active' },
  { id: 'sc-mansion-08', persona_id: '', scenario_code: 'MAN08', scenario_name: 'Library Fireplace', scenario_description: 'Sitting in a leather armchair beside a crackling fireplace in a mansion library, bookshelves floor-to-ceiling, warm amber firelight, intellectual cozy atmosphere, contemplative energy, intimate selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'cozy intellectual', status: 'active' },
  { id: 'sc-mansion-09', persona_id: '', scenario_code: 'MAN09', scenario_name: 'Indoor Pool', scenario_description: 'At the edge of a luxury indoor pool, blue water reflections on ceiling, modern architecture, warm humid atmosphere, athletic confidence, wet hair, premium wellness lifestyle, close selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'athletic luxury', status: 'active' },
  { id: 'sc-mansion-10', persona_id: '', scenario_code: 'MAN10', scenario_name: 'Walk-in Closet', scenario_description: 'Inside a premium walk-in closet, organized luxury wardrobe visible, warm accent lighting, getting-dressed energy, masculine style curation moment, confident casual, intimate selfie framing.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'stylish masculine', status: 'active' },
  { id: 'sc-mansion-11', persona_id: '', scenario_code: 'MAN11', scenario_name: 'Rooftop Jacuzzi', scenario_description: 'In a rooftop jacuzzi with city skyline night view, steam rising, warm water, city lights twinkling, ultimate luxury relaxation, wet skin, intimate powerful atmosphere, close selfie.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'luxury intimate', status: 'active' },
  { id: 'sc-mansion-12', persona_id: '', scenario_code: 'MAN12', scenario_name: 'Piano Room', scenario_description: 'Standing beside a grand piano in an elegant room, polished black piano surface, warm ambient lighting, cultured sophisticated energy, artistic masculine atmosphere, close intimate selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'cultured elegant', status: 'active' },
  { id: 'sc-mansion-13', persona_id: '', scenario_code: 'MAN13', scenario_name: 'Morning Coffee Window', scenario_description: 'Standing by a floor-to-ceiling window in a penthouse, morning city view, first light streaming in, holding nothing, contemplative peaceful morning energy, silhouette effect, intimate selfie.', environment_type: 'indoor', time_of_day: 'sunrise', visual_mood: 'peaceful morning', status: 'active' },
  { id: 'sc-mansion-14', persona_id: '', scenario_code: 'MAN14', scenario_name: 'Home Gym', scenario_description: 'In a luxury private home gym, premium equipment visible, post-workout glow, athletic masculine energy, natural sweat visible, confident accomplished feeling, warm lighting, selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'athletic confident', status: 'active' },
  { id: 'sc-mansion-15', persona_id: '', scenario_code: 'MAN15', scenario_name: 'Art Gallery Wall', scenario_description: 'Standing in front of a large abstract painting in a mansion hallway, gallery lighting, sophisticated art collector atmosphere, intellectual confident energy, premium lifestyle detail, close selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'intellectual premium', status: 'active' },
  { id: 'sc-mansion-16', persona_id: '', scenario_code: 'MAN16', scenario_name: 'Bedroom Sunset Light', scenario_description: 'In a luxury bedroom with warm sunset light streaming through sheer curtains, golden hour glow on face, bed visible, intimate vulnerable energy, end-of-day contemplation, close selfie.', environment_type: 'indoor', time_of_day: 'sunset', visual_mood: 'vulnerable intimate', status: 'active' },
  { id: 'sc-mansion-17', persona_id: '', scenario_code: 'MAN17', scenario_name: 'Garage Entrance', scenario_description: 'In the hallway connecting mansion to private garage, modern architecture, luxury car glimpse behind, leaving-the-house energy, confident purposeful stride, warm interior lighting, selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'purposeful confident', status: 'active' },
  { id: 'sc-mansion-18', persona_id: '', scenario_code: 'MAN18', scenario_name: 'Sauna Steam', scenario_description: 'Inside a luxury private sauna, cedar wood walls, steam atmosphere, warm amber lighting, raw masculine vulnerability, towel visible, heat glow on skin, intimate close selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'raw vulnerable', status: 'active' },
  { id: 'sc-mansion-19', persona_id: '', scenario_code: 'MAN19', scenario_name: 'Garden Courtyard', scenario_description: 'In a mansion courtyard garden, manicured hedges, stone pathway, fountain visible, morning fresh air, peaceful wealthy domestic energy, natural daylight, relaxed selfie with greenery.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'peaceful domestic', status: 'active' },
  { id: 'sc-mansion-20', persona_id: '', scenario_code: 'MAN20', scenario_name: 'Elevator Mirror', scenario_description: 'Inside a luxury private elevator with mirrored walls, warm downlighting, going-out energy, dressed well, confined intimate space, confident anticipation, mirror selfie angle.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'confident anticipation', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // ÁREA GOURMET / CHURRASCO DE LUXO — 20 cenários
  // ═══════════════════════════════════════════════════════════════
  { id: 'sc-gourmet-01', persona_id: '', scenario_code: 'GOU01', scenario_name: 'Luxury BBQ Area', scenario_description: 'At a premium outdoor gourmet BBQ area, stainless steel grill visible, stone countertops, warm string lights overhead, evening atmosphere, masculine cooking energy, relaxed confident posture, backyard luxury, selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'warm masculine', status: 'active' },
  { id: 'sc-gourmet-02', persona_id: '', scenario_code: 'GOU02', scenario_name: 'Chef Kitchen Island', scenario_description: 'In a luxury mansion kitchen, marble island counter, premium appliances, warm overhead lighting, sophisticated culinary atmosphere, casual lean on counter, masculine domestic confidence, intimate selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'sophisticated domestic', status: 'active' },
  { id: 'sc-gourmet-03', persona_id: '', scenario_code: 'GOU03', scenario_name: 'Outdoor Dining Sunset', scenario_description: 'At a beautifully set outdoor dining table for two, candles lit, sunset in background, garden setting, romantic dinner atmosphere, waiting energy, warm golden light, selfie framing.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'romantic dinner', status: 'active' },
  { id: 'sc-gourmet-04', persona_id: '', scenario_code: 'GOU04', scenario_name: 'Fire Pit Lounge', scenario_description: 'Beside a luxury outdoor fire pit at night, modern patio furniture, warm flames illuminating face, starry sky above, intimate relaxed masculine energy, comfortable lounging posture, close selfie.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'intimate warm', status: 'active' },
  { id: 'sc-gourmet-05', persona_id: '', scenario_code: 'GOU05', scenario_name: 'Whiskey Lounge', scenario_description: 'In a premium whiskey lounge, dark leather chairs, warm amber lighting, sophisticated dark wood interior, masculine refined atmosphere, relaxed confident posture, intimate close selfie, no drink in hand.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'refined masculine', status: 'active' },
  { id: 'sc-gourmet-06', persona_id: '', scenario_code: 'GOU06', scenario_name: 'Rooftop Terrace Evening', scenario_description: 'On a luxury rooftop terrace with outdoor kitchen area, city skyline at dusk, string lights and modern furniture, warm evening breeze, premium urban lifestyle, relaxed masculine energy, selfie with skyline.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'urban luxury', status: 'active' },
  { id: 'sc-gourmet-07', persona_id: '', scenario_code: 'GOU07', scenario_name: 'Vineyard Tasting Room', scenario_description: 'Inside a private vineyard tasting room, wooden barrels and bottles, warm rustic-luxury atmosphere, stone walls, sophisticated masculine energy, relaxed lean on barrel, amber lighting, intimate selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'rustic luxury', status: 'active' },
  { id: 'sc-gourmet-08', persona_id: '', scenario_code: 'GOU08', scenario_name: 'Steakhouse Private', scenario_description: 'In a private booth at an exclusive steakhouse, dark leather banquette, warm dim lighting, masculine dinner atmosphere, nothing on table yet, anticipation energy, sophisticated intimate selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'sophisticated anticipation', status: 'active' },
  { id: 'sc-gourmet-09', persona_id: '', scenario_code: 'GOU09', scenario_name: 'Pizza Oven Garden', scenario_description: 'Beside a stone pizza oven in a luxury garden setting, warm fire glow, string lights in trees, rustic Italian-American outdoor cooking energy, hands empty, casual confident, evening selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'rustic warm', status: 'active' },
  { id: 'sc-gourmet-10', persona_id: '', scenario_code: 'GOU10', scenario_name: 'Breakfast Nook', scenario_description: 'In a sunlit breakfast nook with large bay windows, morning light flooding in, fresh relaxed morning-man energy, casual intimate domesticity, warm peaceful atmosphere, close morning selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'peaceful domestic', status: 'active' },
  { id: 'sc-gourmet-11', persona_id: '', scenario_code: 'GOU11', scenario_name: 'Outdoor Kitchen Night', scenario_description: 'At a luxury outdoor kitchen at night, built-in lighting, premium appliances, stars above, post-cooking relaxation energy, warm masculine satisfaction, casual lean on counter, selfie with night sky.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'satisfied masculine', status: 'active' },
  { id: 'sc-gourmet-12', persona_id: '', scenario_code: 'GOU12', scenario_name: 'Wine Pairing Dinner', scenario_description: 'At an elegant dinner table with wine glasses and fine dining setup, candlelight, intimate for-two atmosphere, sophisticated evening, warm golden reflections, nothing in hands, romantic selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'romantic elegant', status: 'active' },
  { id: 'sc-gourmet-13', persona_id: '', scenario_code: 'GOU13', scenario_name: 'Smoker BBQ Backyard', scenario_description: 'Beside a professional smoker in a luxury backyard, wood smoke wisps visible, afternoon light, masculine outdoor cooking pride, casual confident stance, rustic-premium aesthetic, outdoor selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'masculine pride', status: 'active' },
  { id: 'sc-gourmet-14', persona_id: '', scenario_code: 'GOU14', scenario_name: 'Cocktail Bar Home', scenario_description: 'Behind a luxury home cocktail bar, bottles displayed, warm underlighting, bartender energy without actually mixing, masculine sophistication, intimate home entertainment space, close selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'sophisticated home', status: 'active' },
  { id: 'sc-gourmet-15', persona_id: '', scenario_code: 'GOU15', scenario_name: 'Pergola Dining', scenario_description: 'Under a luxury wooden pergola with climbing vines, outdoor dining table, warm sunset light filtering through leaves, romantic atmosphere, prepared-for-someone energy, beautiful garden, selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'romantic garden', status: 'active' },
  { id: 'sc-gourmet-16', persona_id: '', scenario_code: 'GOU16', scenario_name: 'Farm Table Morning', scenario_description: 'At a rustic-luxury farmhouse table, morning light through windows, fresh bread and fruit on table, domestic peaceful energy, weekend morning atmosphere, warm cozy, selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'warm domestic', status: 'active' },
  { id: 'sc-gourmet-17', persona_id: '', scenario_code: 'GOU17', scenario_name: 'Pool Bar Evening', scenario_description: 'At a luxury backyard pool bar, water reflecting lights, warm evening atmosphere, swim-up bar aesthetic, relaxed confident lean on bar edge, premium leisure lifestyle, selfie with pool glow.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'leisure luxury', status: 'active' },
  { id: 'sc-gourmet-18', persona_id: '', scenario_code: 'GOU18', scenario_name: 'Sushi Counter', scenario_description: 'Seated at a private omakase sushi counter, warm wood and ambient lighting, minimalist Japanese-luxury interior, refined cultural appreciation energy, sophisticated masculine, intimate selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'refined cultural', status: 'active' },
  { id: 'sc-gourmet-19', persona_id: '', scenario_code: 'GOU19', scenario_name: 'Garden Harvest', scenario_description: 'In a luxury estate vegetable garden, raised beds with fresh herbs, morning dew visible, earthy grounded masculine energy, hands-in-soil authenticity, natural morning light, outdoor selfie.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'grounded authentic', status: 'active' },
  { id: 'sc-gourmet-20', persona_id: '', scenario_code: 'GOU20', scenario_name: 'Campfire Cooking', scenario_description: 'Beside an outdoor campfire with luxury camping setup, cast iron visible, wilderness background, rustic masculine cooking energy under stars, warm firelight on face, adventurous domestic, selfie.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'rustic adventure', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // CAMPO DE GOLFE / CLUBE DE ELITE — 20 cenários
  // ═══════════════════════════════════════════════════════════════
  { id: 'sc-golf-01', persona_id: '', scenario_code: 'GOL01', scenario_name: 'Golf Course Sunset', scenario_description: 'Standing on a manicured golf course during golden hour, vast green fairway stretching behind, warm sunset light, relaxed confident posture, premium country club atmosphere, selfie angle.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'premium relaxed', status: 'active' },
  { id: 'sc-golf-02', persona_id: '', scenario_code: 'GOL02', scenario_name: 'Country Club Terrace', scenario_description: 'On the terrace of an exclusive country club, overlooking manicured gardens, elegant outdoor furniture, afternoon sun, sophisticated leisure atmosphere, relaxed wealthy energy, close selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'elegant leisure', status: 'active' },
  { id: 'sc-golf-03', persona_id: '', scenario_code: 'GOL03', scenario_name: 'Elite Locker Room', scenario_description: 'Inside a premium club locker room with dark wood lockers, warm lighting, fresh-from-activity energy, clean masculine atmosphere, confident relaxed posture, post-workout glow, intimate selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'masculine confident', status: 'active' },
  { id: 'sc-golf-04', persona_id: '', scenario_code: 'GOL04', scenario_name: 'Club Bar Evening', scenario_description: 'At the bar of an exclusive members-only club, warm ambient lighting, dark elegant interior, sophisticated atmosphere, mahogany and leather, relaxed confident lean on bar, nothing in hand, intimate selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'sophisticated elite', status: 'active' },
  { id: 'sc-golf-05', persona_id: '', scenario_code: 'GOL05', scenario_name: 'Tennis Court Morning', scenario_description: 'At an exclusive club tennis court in morning light, white court surface, net visible, fresh active energy, slight sweat glistening, athletic confident posture, morning sun warmth, close selfie.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'active fresh', status: 'active' },
  { id: 'sc-golf-06', persona_id: '', scenario_code: 'GOL06', scenario_name: 'Cigar Lounge', scenario_description: 'Inside an elite private cigar lounge, leather wingback chairs, warm low lighting, wood-paneled walls, sophisticated old-money atmosphere, relaxed powerful posture, nothing in hand, intimate selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'powerful intimate', status: 'active' },
  { id: 'sc-golf-07', persona_id: '', scenario_code: 'GOL07', scenario_name: 'Polo Field', scenario_description: 'At a polo field with vast green grass, white fence visible, horses in far background, aristocratic leisure atmosphere, afternoon sun, relaxed wealthy masculine energy, selfie with field behind.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'aristocratic leisure', status: 'active' },
  { id: 'sc-golf-08', persona_id: '', scenario_code: 'GOL08', scenario_name: 'Club Swimming Pool', scenario_description: 'At an exclusive club pool area, turquoise water, white loungers, nobody else around, private wealthy leisure, athletic relaxed posture, warm afternoon sun, close selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'private leisure', status: 'active' },
  { id: 'sc-golf-09', persona_id: '', scenario_code: 'GOL09', scenario_name: 'Billiards Room', scenario_description: 'In a luxury billiards room, green felt table, warm pendant lighting, dark wood walls, masculine competitive leisure, confident lean on table, nothing in hands, sophisticated intimate selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'masculine leisure', status: 'active' },
  { id: 'sc-golf-10', persona_id: '', scenario_code: 'GOL10', scenario_name: 'Golf Cart Path', scenario_description: 'Beside a golf cart on a beautiful course path, morning dew on grass, trees lining the path, fresh morning air energy, leisurely wealthy morning routine, natural light, selfie with course.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'fresh leisure', status: 'active' },
  { id: 'sc-golf-11', persona_id: '', scenario_code: 'GOL11', scenario_name: 'Club Dining Room', scenario_description: 'In an exclusive club formal dining room, white tablecloths, crystal glasses, warm chandelier lighting, sophisticated social atmosphere, seated alone, waiting energy, refined selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'refined social', status: 'active' },
  { id: 'sc-golf-12', persona_id: '', scenario_code: 'GOL12', scenario_name: 'Squash Court', scenario_description: 'Inside a private squash court, white walls, athletic post-game energy, slight sweat visible, competitive masculine energy, dominant confident posture, bright court lighting, selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'competitive athletic', status: 'active' },
  { id: 'sc-golf-13', persona_id: '', scenario_code: 'GOL13', scenario_name: 'Club Garden Walk', scenario_description: 'Walking through manicured club gardens, rose bushes and hedges, gravel path, morning light, peaceful wealthy routine energy, contemplative walk, natural outdoor selfie.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'peaceful wealthy', status: 'active' },
  { id: 'sc-golf-14', persona_id: '', scenario_code: 'GOL14', scenario_name: 'Spa Treatment Room', scenario_description: 'In a luxury spa treatment room, warm dim lighting, natural stone and wood, robe on, post-treatment relaxed energy, masculine self-care moment, serene intimate atmosphere, close selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'serene self-care', status: 'active' },
  { id: 'sc-golf-15', persona_id: '', scenario_code: 'GOL15', scenario_name: 'Trophy Case Hall', scenario_description: 'In a club hallway with trophy cases and historical photos on walls, warm brass lighting, old-money heritage atmosphere, walking through history, masculine accomplished energy, selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'heritage accomplished', status: 'active' },
  { id: 'sc-golf-16', persona_id: '', scenario_code: 'GOL16', scenario_name: 'Boxing Ring Gym', scenario_description: 'Inside an exclusive boxing gym area, ring ropes visible, heavy bag in background, warrior masculine energy, post-training confidence, raw athletic power, warm gym lighting, selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'warrior confident', status: 'active' },
  { id: 'sc-golf-17', persona_id: '', scenario_code: 'GOL17', scenario_name: 'Yacht Club Dock', scenario_description: 'At a yacht club dock, sailboats moored behind, calm harbor water, morning mist, wealthy maritime leisure atmosphere, nautical masculine energy, fresh air, selfie with boats.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'maritime leisure', status: 'active' },
  { id: 'sc-golf-18', persona_id: '', scenario_code: 'GOL18', scenario_name: 'Private Cinema', scenario_description: 'In a luxury private home cinema, leather recliners, dim ambient lighting, screen glow, intimate entertainment space, relaxed masculine leisure, premium home lifestyle, close selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'leisure intimate', status: 'active' },
  { id: 'sc-golf-19', persona_id: '', scenario_code: 'GOL19', scenario_name: 'Horse Stable', scenario_description: 'Inside a premium horse stable, wooden stalls, hay visible, warm natural lighting, equestrian wealth atmosphere, masculine powerful connection to nature, authentic earthy energy, selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'earthy powerful', status: 'active' },
  { id: 'sc-golf-20', persona_id: '', scenario_code: 'GOL20', scenario_name: 'Club Veranda Sunset', scenario_description: 'On the veranda of an exclusive club at sunset, wicker furniture, panoramic golf course view, golden light, end-of-day wealthy satisfaction, relaxed reflective energy, warm selfie with view.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'satisfied reflective', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // JATO PARTICULAR — 20 cenários
  // ═══════════════════════════════════════════════════════════════
  { id: 'sc-jet-01', persona_id: '', scenario_code: 'JET01', scenario_name: 'Private Jet Interior', scenario_description: 'Inside a private jet cabin, beige leather seats, warm cabin lighting, window showing clouds and blue sky, ultimate luxury travel atmosphere, relaxed confident posture seated, close selfie with jet interior.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'luxury travel', status: 'active' },
  { id: 'sc-jet-02', persona_id: '', scenario_code: 'JET02', scenario_name: 'Jet Boarding Stairs', scenario_description: 'Standing on the boarding stairs of a private jet, tarmac visible below, jet fuselage behind, confident stride energy, departing for adventure, sunlight, powerful lifestyle moment, selfie looking back.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'powerful departure', status: 'active' },
  { id: 'sc-jet-03', persona_id: '', scenario_code: 'JET03', scenario_name: 'Jet Window Sunset', scenario_description: 'Seated by the window of a private jet during sunset, golden light streaming through oval window, clouds below, contemplative peaceful energy, above-the-world feeling, intimate close selfie.', environment_type: 'indoor', time_of_day: 'sunset', visual_mood: 'contemplative above', status: 'active' },
  { id: 'sc-jet-04', persona_id: '', scenario_code: 'JET04', scenario_name: 'Tarmac Night Departure', scenario_description: 'Standing on the tarmac beside a private jet at night, jet engines visible, runway lights glowing, cinematic night travel atmosphere, confident powerful energy, going somewhere important, selfie with jet.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'cinematic powerful', status: 'active' },
  { id: 'sc-jet-05', persona_id: '', scenario_code: 'JET05', scenario_name: 'Jet Cabin Morning', scenario_description: 'Inside private jet cabin in morning light, fresh just-boarded energy, leather seats and wood trim visible, starting a journey excitement, premium coffee on table, relaxed confident, selfie.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'fresh premium', status: 'active' },
  { id: 'sc-jet-06', persona_id: '', scenario_code: 'JET06', scenario_name: 'Jet Landing View', scenario_description: 'Looking through private jet window at a tropical island approaching below, turquoise water visible, arriving-at-paradise energy, anticipation and excitement, golden afternoon light, selfie with window view.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'arrival excitement', status: 'active' },
  { id: 'sc-jet-07', persona_id: '', scenario_code: 'JET07', scenario_name: 'Private Terminal Lounge', scenario_description: 'Inside a private aviation terminal VIP lounge, modern luxury furniture, floor-to-ceiling windows showing jets on tarmac, exclusive atmosphere, relaxed wealthy waiting energy, premium lifestyle, selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'exclusive waiting', status: 'active' },
  { id: 'sc-jet-08', persona_id: '', scenario_code: 'JET08', scenario_name: 'Jet Cockpit View', scenario_description: 'Standing in the doorway of a private jet cockpit, instruments visible, pilot seat, looking back at camera, commanding captain energy, ultimate control and power feeling, close selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'commanding power', status: 'active' },
  { id: 'sc-jet-09', persona_id: '', scenario_code: 'JET09', scenario_name: 'Jet Sofa Relaxed', scenario_description: 'Lounging on the sofa section of a large private jet, shoes off, completely relaxed, warm cabin lighting, cloud view through windows, ultimate comfort wealth, intimate relaxed energy, selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'ultimate comfort', status: 'active' },
  { id: 'sc-jet-10', persona_id: '', scenario_code: 'JET10', scenario_name: 'Helicopter Pad', scenario_description: 'Standing on a private helipad on a building rooftop, helicopter behind, city skyline visible, wind from rotors, powerful arrival energy, VIP executive lifestyle, confident posture, selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'VIP powerful', status: 'active' },
  { id: 'sc-jet-11', persona_id: '', scenario_code: 'JET11', scenario_name: 'Jet Hangar Private', scenario_description: 'Inside a private jet hangar, massive space, jet parked with door open, industrial luxury atmosphere, wealthy hobby energy, concrete floor, warm overhead lights, walking toward jet, selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'industrial luxury', status: 'active' },
  { id: 'sc-jet-12', persona_id: '', scenario_code: 'JET12', scenario_name: 'Above Clouds Window', scenario_description: 'Private jet window view showing golden sunrise above cloud layer, ethereal beautiful atmosphere, philosophical contemplative mood, alone above the world, warm window light on face, intimate selfie.', environment_type: 'indoor', time_of_day: 'sunrise', visual_mood: 'ethereal contemplative', status: 'active' },
  { id: 'sc-jet-13', persona_id: '', scenario_code: 'JET13', scenario_name: 'Jet Arrival Tropical', scenario_description: 'Stepping off private jet stairs onto tropical tarmac, palm trees visible, warm humid air, arriving-in-paradise energy, blue sky, relaxed smile, vacation beginning excitement, selfie from stairs.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'paradise arrival', status: 'active' },
  { id: 'sc-jet-14', persona_id: '', scenario_code: 'JET14', scenario_name: 'Private Jet Bedroom', scenario_description: 'Inside the bedroom section of a large private jet, plush bed, dim ambient lighting, curtain partition visible, ultimate luxury air travel, intimate private space, close selfie in bed area.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'intimate luxury', status: 'active' },
  { id: 'sc-jet-15', persona_id: '', scenario_code: 'JET15', scenario_name: 'Runway Sunrise', scenario_description: 'Standing on private runway at sunrise, jet silhouette behind, first golden rays of day, empty runway stretching, new beginnings energy, early-riser discipline, powerful masculine, selfie with sunrise.', environment_type: 'outdoor', time_of_day: 'sunrise', visual_mood: 'new beginnings', status: 'active' },
  { id: 'sc-jet-16', persona_id: '', scenario_code: 'JET16', scenario_name: 'Jet Conference Table', scenario_description: 'Seated at the conference table section of a private jet, documents on table, warm overhead lighting, business meets luxury, powerful executive energy, mid-flight productivity, close selfie.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'executive luxury', status: 'active' },
  { id: 'sc-jet-17', persona_id: '', scenario_code: 'JET17', scenario_name: 'Helicopter Ocean', scenario_description: 'Inside a helicopter flying over turquoise ocean, door open slightly, aerial ocean view visible, adventurous wealthy experience, wind energy, exhilarating freedom, selfie with ocean below.', environment_type: 'indoor', time_of_day: 'afternoon', visual_mood: 'adventurous freedom', status: 'active' },
  { id: 'sc-jet-18', persona_id: '', scenario_code: 'JET18', scenario_name: 'Private Jet Night City', scenario_description: 'Inside private jet at night with city lights visible far below through window, dark cabin with subtle LED lighting, intimate atmospheric, contemplative night travel mood, close selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'contemplative night', status: 'active' },
  { id: 'sc-jet-19', persona_id: '', scenario_code: 'JET19', scenario_name: 'Tarmac Convertible', scenario_description: 'Standing between a private jet and a luxury convertible on the tarmac, both vehicles visible, ultimate wealthy lifestyle transfer moment, afternoon sun, powerful successful energy, selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'ultimate success', status: 'active' },
  { id: 'sc-jet-20', persona_id: '', scenario_code: 'JET20', scenario_name: 'Jet Champagne Cabin', scenario_description: 'Inside private jet cabin, champagne glasses on table (not holding any), warm golden lighting, celebrating success energy, luxurious intimate atmosphere, flying somewhere special, close selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'celebration luxury', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // MANSÃO COM PISCINA — 20 cenários
  // ═══════════════════════════════════════════════════════════════
  { id: 'sc-pool-01', persona_id: '', scenario_code: 'POO01', scenario_name: 'Infinity Pool Edge', scenario_description: 'Standing at the edge of a luxury infinity pool overlooking a valley or ocean, clear blue water, arms relaxed at sides, powerful confident posture, golden sunset reflecting on water, selfie with infinity view.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'powerful luxury', status: 'active' },
  { id: 'sc-pool-02', persona_id: '', scenario_code: 'POO02', scenario_name: 'Pool Lounger Morning', scenario_description: 'On a premium pool lounger beside a mansion pool, morning sun, crystal clear water, palm trees, relaxed just-woken energy, lazy morning luxury, white towel, natural morning light, selfie from lounger.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'lazy luxury', status: 'active' },
  { id: 'sc-pool-03', persona_id: '', scenario_code: 'POO03', scenario_name: 'Pool Night Lights', scenario_description: 'Beside the mansion pool at night, underwater LED lights glowing blue, modern architecture of mansion behind, warm ambient landscape lighting, romantic intimate atmosphere, selfie with pool glow.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'romantic night', status: 'active' },
  { id: 'sc-pool-04', persona_id: '', scenario_code: 'POO04', scenario_name: 'In Pool Chest Deep', scenario_description: 'Standing in the pool chest-deep, wet hair pushed back, water droplets on shoulders, mansion visible behind, refreshed athletic energy, natural masculine appeal, afternoon sun, close water selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'refreshed athletic', status: 'active' },
  { id: 'sc-pool-05', persona_id: '', scenario_code: 'POO05', scenario_name: 'Pool Steps Exit', scenario_description: 'Walking up the pool steps out of the water, wet athletic body, water streaming off, mansion poolside visible, confident powerful exit energy, afternoon golden light, movement selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'powerful confident', status: 'active' },
  { id: 'sc-pool-06', persona_id: '', scenario_code: 'POO06', scenario_name: 'Poolside Bar', scenario_description: 'Leaning on a luxury poolside bar counter, pool water visible behind, tropical plants, warm evening lights starting, relaxed wealthy leisure, nothing in hands, casual confident lean, selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'wealthy leisure', status: 'active' },
  { id: 'sc-pool-07', persona_id: '', scenario_code: 'POO07', scenario_name: 'Rooftop Pool City', scenario_description: 'At the edge of a rooftop infinity pool with city skyline at sunset, glass railing, warm golden light, urban luxury atmosphere, above-the-city powerful energy, wet hair, selfie with skyline.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'urban power', status: 'active' },
  { id: 'sc-pool-08', persona_id: '', scenario_code: 'POO08', scenario_name: 'Pool Waterfall Feature', scenario_description: 'Standing near a luxury pool waterfall feature, water cascading behind, tropical landscaping, warm afternoon sun, natural raw energy, fresh and alive feeling, mist in air, selfie with waterfall.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'natural alive', status: 'active' },
  { id: 'sc-pool-09', persona_id: '', scenario_code: 'POO09', scenario_name: 'Pool Float Relaxed', scenario_description: 'On a luxury pool float in a mansion pool, completely relaxed, blue sky above, palm trees surrounding, ultimate lazy wealthy afternoon, sunglasses-free eye contact, water reflections, selfie from float.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'ultimate relaxation', status: 'active' },
  { id: 'sc-pool-10', persona_id: '', scenario_code: 'POO10', scenario_name: 'Pool Cabana Private', scenario_description: 'Inside a luxury poolside cabana, white curtains, pool visible through opening, shaded intimate space, relaxed lounging, wealthy private leisure, afternoon warmth, intimate selfie from cabana.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'private intimate', status: 'active' },
  { id: 'sc-pool-11', persona_id: '', scenario_code: 'POO11', scenario_name: 'Mansion Pool Aerial View', scenario_description: 'Standing on mansion balcony looking down at huge pool below, aerial perspective, impressive estate visible, wealthy pride energy, morning light, vast property, selfie from above with pool below.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'wealthy pride', status: 'active' },
  { id: 'sc-pool-12', persona_id: '', scenario_code: 'POO12', scenario_name: 'Hot Tub Night Stars', scenario_description: 'In a luxury hot tub adjacent to the pool at night, steam rising, stars visible above, warm intimate atmosphere, bubbling water, relaxed vulnerable energy, city or nature view, close selfie.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'vulnerable intimate', status: 'active' },
  { id: 'sc-pool-13', persona_id: '', scenario_code: 'POO13', scenario_name: 'Pool Morning Laps', scenario_description: 'At the pool edge after morning laps, wet hair, slightly out of breath, athletic disciplined energy, steam rising from warm body in cool air, mansion behind, morning golden light, selfie.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'disciplined athletic', status: 'active' },
  { id: 'sc-pool-14', persona_id: '', scenario_code: 'POO14', scenario_name: 'Pool Sunset Reflection', scenario_description: 'Standing at pool edge during sunset, entire sky reflected in still pool water, dramatic orange and purple colors, contemplative romantic mood, silhouette energy, selfie with sky reflection.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'dramatic romantic', status: 'active' },
  { id: 'sc-pool-15', persona_id: '', scenario_code: 'POO15', scenario_name: 'Indoor Pool Steam', scenario_description: 'Inside a luxury indoor pool with steam rising, modern architecture, dramatic ceiling lighting reflected in water, moody atmospheric, powerful solitude energy, warm humidity, close selfie.', environment_type: 'indoor', time_of_day: 'night', visual_mood: 'moody powerful', status: 'active' },
  { id: 'sc-pool-16', persona_id: '', scenario_code: 'POO16', scenario_name: 'Pool Deck Towel', scenario_description: 'Sitting on pool deck with towel around shoulders, wet from swimming, feet in water, relaxed post-swim energy, mansion architecture behind, peaceful satisfied moment, afternoon sun, selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'satisfied peaceful', status: 'active' },
  { id: 'sc-pool-17', persona_id: '', scenario_code: 'POO17', scenario_name: 'Grotto Pool', scenario_description: 'Inside a luxury pool grotto with stone walls, hidden cave-like pool area, warm underwater lighting, mysterious intimate atmosphere, private wealthy secret space, rock formations, close selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'mysterious intimate', status: 'active' },
  { id: 'sc-pool-18', persona_id: '', scenario_code: 'POO18', scenario_name: 'Pool Party Solo', scenario_description: 'At an empty luxury pool party setup, string lights, premium furniture arranged, pool sparkling, before-guests-arrive energy, hosting proud masculine energy, everything perfect, sunset, selfie.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'hosting pride', status: 'active' },
  { id: 'sc-pool-19', persona_id: '', scenario_code: 'POO19', scenario_name: 'Lap Pool Modern', scenario_description: 'Standing at the end of a modern rectangular lap pool, clean minimalist design, concrete and glass mansion behind, geometric architecture, disciplined modern wealthy aesthetic, morning, selfie.', environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'modern disciplined', status: 'active' },
  { id: 'sc-pool-20', persona_id: '', scenario_code: 'POO20', scenario_name: 'Pool Underwater Light', scenario_description: 'At pool edge at twilight, face illuminated by underwater pool lights from below, dramatic uplighting effect, mysterious seductive atmosphere, water glowing aqua blue, cinematic mood, close selfie.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'mysterious seductive', status: 'active' },
]

const universalOutfits = [
  // ═══════════════════════════════════════════════════════════════
  // CASUAL / VERSATILE — funciona para CAR, MAN, GOU, GOL, JET
  // ═══════════════════════════════════════════════════════════════
  { id: 'outfit-18', persona_id: '', outfit_code: 'O18', outfit_description: 'Crisp white linen shirt, unbuttoned at top, sleeves rolled, relaxed luxury summer style, premium masculine elegance.', color_palette: 'white', style: 'luxury summer', scenario_match: 'CAR,MAN,GOU,GOL,JET,R', status: 'active' },
  { id: 'outfit-19', persona_id: '', outfit_code: 'O19', outfit_description: 'Tailored dark gray polo shirt, fitted, premium fabric visible, country club casual elegance, refined masculine simplicity.', color_palette: 'dark gray', style: 'country club', scenario_match: 'CAR,GOL,MAN,GOU,JET', status: 'active' },
  { id: 'outfit-20', persona_id: '', outfit_code: 'O20', outfit_description: 'Light tan linen blazer over white v-neck t-shirt, no tie, beach club summer sophistication, wealthy relaxed style.', color_palette: 'tan, white', style: 'beach luxury', scenario_match: 'CAR,GOU,GOL,JET,BEA', status: 'active' },
  { id: 'outfit-21', persona_id: '', outfit_code: 'O21', outfit_description: 'Dark navy fitted t-shirt, premium cotton, minimal and clean, showing athletic build naturally, understated wealthy casual.', color_palette: 'navy', style: 'minimal premium', scenario_match: 'CAR,MAN,GOU,GOL,R,JET', status: 'active' },
  { id: 'outfit-22', persona_id: '', outfit_code: 'O22', outfit_description: 'Charcoal cashmere sweater, crew neck, fitted, warm soft texture visible, sophisticated winter masculine elegance.', color_palette: 'charcoal', style: 'winter elegant', scenario_match: 'CAR,MAN,GOU,GOL,JET', status: 'active' },
  { id: 'outfit-23', persona_id: '', outfit_code: 'O23', outfit_description: 'Light blue oxford button-down, top two buttons open, untucked, Hamptons weekend casual, effortless American wealth style.', color_palette: 'light blue', style: 'Hamptons casual', scenario_match: 'CAR,MAN,GOU,GOL,JET,BEA', status: 'active' },
  { id: 'outfit-24', persona_id: '', outfit_code: 'O24', outfit_description: 'Black fitted henley long-sleeve, pushed to elbows, showing forearms, evening masculine casual, intimate dinner style.', color_palette: 'black', style: 'evening intimate', scenario_match: 'CAR,MAN,GOU,GOL,JET', status: 'active' },
  { id: 'outfit-25', persona_id: '', outfit_code: 'O25', outfit_description: 'Sage green linen shirt, relaxed fit, natural earth tone, outdoor luxury masculine style, ranch-to-dinner versatility.', color_palette: 'sage green', style: 'earth luxury', scenario_match: 'R,GOU,GOL,CAR', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // SWIM / POOL / BEACH — para cenários de água (BEA, POO)
  // ═══════════════════════════════════════════════════════════════
  { id: 'outfit-26', persona_id: '', outfit_code: 'O26', outfit_description: 'Shirtless, athletic silver fox physique naturally visible, tanned skin, confident masculine energy, no accessories, raw natural appeal.', color_palette: 'skin tone', style: 'shirtless natural', scenario_match: 'POO,BEA', status: 'active' },
  { id: 'outfit-27', persona_id: '', outfit_code: 'O27', outfit_description: 'Dark navy swim trunks, shirtless, athletic mature build, water droplets on skin, wet hair pushed back, confident beach masculine energy.', color_palette: 'navy', style: 'swim athletic', scenario_match: 'POO,BEA', status: 'active' },
  { id: 'outfit-28', persona_id: '', outfit_code: 'O28', outfit_description: 'White linen shirt completely open over bare chest, loose flowing in breeze, beach luxury walking style, effortless seductive.', color_palette: 'white', style: 'open shirt beach', scenario_match: 'BEA,POO', status: 'active' },
  { id: 'outfit-29', persona_id: '', outfit_code: 'O29', outfit_description: 'Black swim shorts, shirtless, towel draped over one shoulder, post-swim relaxed energy, athletic confident silver fox body.', color_palette: 'black', style: 'post-swim casual', scenario_match: 'POO,BEA', status: 'active' },
  { id: 'outfit-30', persona_id: '', outfit_code: 'O30', outfit_description: 'Light gray linen shirt half-unbuttoned, sleeves rolled, bare chest glimpse, relaxed poolside luxury, no shoes.', color_palette: 'light gray', style: 'poolside relaxed', scenario_match: 'POO,BEA,GOU', status: 'active' },
  { id: 'outfit-31', persona_id: '', outfit_code: 'O31', outfit_description: 'White towel wrapped low around waist, shirtless, fresh from pool or shower, intimate masculine vulnerability, natural confidence.', color_palette: 'white', style: 'towel intimate', scenario_match: 'POO,BEA,MAN', status: 'active' },
  { id: 'outfit-32', persona_id: '', outfit_code: 'O32', outfit_description: 'Fitted rash guard in dark blue, athletic aquatic style, showing strong upper body shape, active beach lifestyle, modern sporty.', color_palette: 'dark blue', style: 'athletic beach', scenario_match: 'BEA,POO', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // FORMAL / EVENING — para cenários de noite (MAN, GOL, GOU, JET)
  // ═══════════════════════════════════════════════════════════════
  { id: 'outfit-33', persona_id: '', outfit_code: 'O33', outfit_description: 'Tailored black suit jacket, no tie, white shirt open at collar, sophisticated evening luxury, powerful masculine silhouette.', color_palette: 'black, white', style: 'formal evening', scenario_match: 'MAN,GOL,GOU,JET,CAR', status: 'active' },
  { id: 'outfit-34', persona_id: '', outfit_code: 'O34', outfit_description: 'Deep navy turtleneck under fitted gray blazer, intellectual sophistication, modern wealthy European influence, sharp clean lines.', color_palette: 'navy, gray', style: 'intellectual formal', scenario_match: 'MAN,GOL,GOU,JET', status: 'active' },
  { id: 'outfit-35', persona_id: '', outfit_code: 'O35', outfit_description: 'All black ensemble — fitted black shirt tucked into black trousers, sleeves rolled, mysterious seductive evening energy, powerful.', color_palette: 'black', style: 'all black evening', scenario_match: 'MAN,GOL,GOU,JET,CAR', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // RANCH / OUTDOOR — para cenários R e outdoor
  // ═══════════════════════════════════════════════════════════════
  { id: 'outfit-36', persona_id: '', outfit_code: 'O36', outfit_description: 'Worn denim shirt, sleeves rolled to elbows, slightly faded, authentic ranch working-man style with premium fit, masculine rugged.', color_palette: 'denim blue', style: 'ranch denim', scenario_match: 'R,CAR,GOU', status: 'active' },
  { id: 'outfit-37', persona_id: '', outfit_code: 'O37', outfit_description: 'Cream thermal henley, fitted, showing natural physique, rugged outdoor comfort, ranch morning casual, earthy masculine warmth.', color_palette: 'cream', style: 'ranch thermal', scenario_match: 'R,GOU', status: 'active' },
  { id: 'outfit-38', persona_id: '', outfit_code: 'O38', outfit_description: 'Flannel shirt in red and black plaid, slightly open, rugged American classic, outdoor masculine energy, ranch heritage style.', color_palette: 'red, black', style: 'ranch flannel', scenario_match: 'R,GOU', status: 'active' },
  { id: 'outfit-39', persona_id: '', outfit_code: 'O39', outfit_description: 'Brown leather vest over plain white t-shirt, rugged cowboy refinement, ranch luxury crossover, strong masculine shoulders visible.', color_palette: 'brown, white', style: 'ranch leather', scenario_match: 'R', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // ATHLETIC / GYM — para cenários esportivos (GOL, MAN14, POO)
  // ═══════════════════════════════════════════════════════════════
  { id: 'outfit-40', persona_id: '', outfit_code: 'O40', outfit_description: 'Fitted athletic tank top in heather gray, showing strong arms and shoulders, post-workout energy, masculine athletic confidence.', color_palette: 'heather gray', style: 'athletic tank', scenario_match: 'GOL,MAN,POO', status: 'active' },
  { id: 'outfit-41', persona_id: '', outfit_code: 'O41', outfit_description: 'Premium white tennis polo, fitted, classic athletic elegance, country club sporty, clean masculine lines, collar popped slightly.', color_palette: 'white', style: 'tennis classic', scenario_match: 'GOL', status: 'active' },
  { id: 'outfit-42', persona_id: '', outfit_code: 'O42', outfit_description: 'Zip-up athletic jacket in navy, half-zipped showing chest, sporty luxury activewear, modern wealthy athletic masculine.', color_palette: 'navy', style: 'sport luxury', scenario_match: 'GOL,CAR,JET', status: 'active' },

  // ═══════════════════════════════════════════════════════════════
  // LUXURY LOUNGEWEAR — para cenários indoor intimos (MAN)
  // ═══════════════════════════════════════════════════════════════
  { id: 'outfit-43', persona_id: '', outfit_code: 'O43', outfit_description: 'Silk robe in dark navy, loosely tied, bare chest visible underneath, luxury morning or night intimate energy, wealthy domestic.', color_palette: 'dark navy', style: 'luxury robe', scenario_match: 'MAN,POO', status: 'active' },
  { id: 'outfit-44', persona_id: '', outfit_code: 'O44', outfit_description: 'Gray cashmere joggers with fitted white t-shirt, barefoot, luxury loungewear, intimate domestic masculine, relaxed wealthy at-home.', color_palette: 'gray, white', style: 'luxury loungewear', scenario_match: 'MAN,GOU', status: 'active' },
  { id: 'outfit-45', persona_id: '', outfit_code: 'O45', outfit_description: 'Shirtless with luxury sweatpants in black, just-woken or pre-bed energy, natural masculine vulnerability, intimate private moment.', color_palette: 'black', style: 'intimate shirtless', scenario_match: 'MAN,POO', status: 'active' },
]

export function expandDatabase() {
  const existingPersonas = getCollection('personas')
  const existingSpeeches = getCollection('speeches')
  const existingOutfits = getCollection('outfits')

  // Force-update personas (replace old versions with new American silver fox versions)
  const VERSION = '5'
  const expandVersion = localStorage.getItem('pf_expand_version')
  
  if (expandVersion !== VERSION) {
    // Merge: keep persona-1, replace/add all others
    const base = existingPersonas.filter(p => !newPersonas.find(np => np.id === p.id))
    setCollection('personas', [...base, ...newPersonas])
    console.log(`✅ Updated ${newPersonas.length} personas to American Silver Fox`)
    localStorage.setItem('pf_expand_version', VERSION)
  } else {
    // Just add new ones that don't exist yet
    const existingPersonaIds = new Set(existingPersonas.map(p => p.id))
    const personasToAdd = newPersonas.filter(p => !existingPersonaIds.has(p.id))
    if (personasToAdd.length > 0) {
      setCollection('personas', [...existingPersonas, ...personasToAdd])
      console.log(`✅ Added ${personasToAdd.length} new personas`)
    }
  }

  // Add new speeches
  const existingSpeechIds = new Set(existingSpeeches.map(s => s.id))
  const speechesToAdd = newSpeeches.filter(s => !existingSpeechIds.has(s.id))
  if (speechesToAdd.length > 0) {
    setCollection('speeches', [...existingSpeeches, ...speechesToAdd])
    console.log(`✅ Added ${speechesToAdd.length} new speeches`)
  }

  // Add new outfits (persona-specific + universal)
  const allNewOutfits = [...newOutfits, ...universalOutfits]
  const currentOutfits = getCollection('outfits')
  const existingOutfitIds = new Set(currentOutfits.map(o => o.id))
  const outfitsToAdd = allNewOutfits.filter(o => !existingOutfitIds.has(o.id))
  if (outfitsToAdd.length > 0) {
    setCollection('outfits', [...currentOutfits, ...outfitsToAdd])
    console.log(`✅ Added ${outfitsToAdd.length} new outfits`)
  }

  // Add universal scenarios
  const existingScenarios = getCollection('scenarios')
  const existingScenarioIds = new Set(existingScenarios.map(s => s.id))
  const scenariosToAdd = universalScenarios.filter(s => !existingScenarioIds.has(s.id))
  if (scenariosToAdd.length > 0) {
    setCollection('scenarios', [...existingScenarios, ...scenariosToAdd])
    console.log(`✅ Added ${scenariosToAdd.length} universal scenarios`)
  }

  localStorage.setItem('pf_expanded', 'true')
}
