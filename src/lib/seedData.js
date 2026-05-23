import { setCollection, markSeeded, isSeeded } from './storage'

const personas = [
  {
    id: 'persona-1',
    persona_name: 'Ethan Sterling',
    persona_id: 'P01',
    age: 48,
    nationality: 'American',
    appearance: 'Single Caucasian American man — USA Native — 48 years old — handsome natural authentic mature appearance.',
    hair: 'Dark brown hair with prominent silver streaks at the temples and sideburns, short, with a slight quiff that falls over the forehead.',
    beard: 'Short, neatly trimmed beard with brown and gray tones defining the jawline.',
    eyes: 'Deep blue expressive eyes with warm sparkle.',
    body: 'Athletic mature body, broad shoulders, realistic 45-55 fit natural body — slight authentic imperfections — NOT model-perfect.',
    skin_texture: 'Real human skin with visible pores, subtle wrinkles and natural skin tone variation. Must look like a real person filmed on an iPhone, never CGI. Hands completely bare, zero rings, zero bands, zero accessories on any finger.',
    emotional_energy: 'Warm, confident, romantic, vulnerable when needed',
    voice_style: 'Deep warm masculine voice with natural cadence',
    personality_rules: 'Authentic, emotionally available, never aggressive, never cringe, always respectful and mature.',
    negative_rules: 'Never change face, never change age, never add jewelry, never add rings, never make CGI, never make perfect model skin, never show phone, never add text overlay.',
    status: 'active'
  }
]

const scenarios = [
  { id: 'scenario-1', persona_id: 'persona-1', scenario_code: 'R01', scenario_name: 'Rancho Fence Sunset', scenario_description: 'Luxury ranch wooden fence during golden sunset, cinematic orange sunlight, countryside atmosphere, relaxed masculine energy, leaning casually on fence, intimate selfie framing, rustic premium aesthetic.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'warm romantic', status: 'active' },
  { id: 'scenario-2', persona_id: 'persona-1', scenario_code: 'R02', scenario_name: 'Horse Stable', scenario_description: 'Inside a luxury horse stable with warm amber lighting, wooden beams overhead, hay bales in background, natural earthy atmosphere, standing near a horse stall, masculine ranch energy, close selfie framing.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'warm natural', status: 'active' },
  { id: 'scenario-3', persona_id: 'persona-1', scenario_code: 'R03', scenario_name: 'Ranch Bonfire Night', scenario_description: 'Night scene beside a crackling bonfire at a ranch, warm orange firelight illuminating face, dark starry sky background, intimate atmosphere, sitting on a log, relaxed posture, close selfie framing with fire glow.', environment_type: 'outdoor', time_of_day: 'night', visual_mood: 'intimate warm', status: 'active' },
  { id: 'scenario-4', persona_id: 'persona-1', scenario_code: 'R04', scenario_name: 'Pickup Truck Sunset', scenario_description: 'Leaning against a classic pickup truck during golden hour, vast open countryside behind, warm sunset tones, dust particles in sunlight, masculine casual energy, arms crossed or resting on truck bed, selfie angle.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'cinematic warm', status: 'active' },
  { id: 'scenario-5', persona_id: 'persona-1', scenario_code: 'R05', scenario_name: 'Open Field Walk', scenario_description: 'Walking through an open green field with soft breeze, blue sky with scattered clouds, natural sunlight, relaxed stride, camera held at selfie angle while walking, authentic outdoor freedom feeling.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'fresh natural', status: 'active' },
  { id: 'scenario-6', persona_id: 'persona-1', scenario_code: 'R06', scenario_name: 'Wooden Ranch Porch', scenario_description: 'Sitting on a wooden ranch porch with rocking chair visible, warm afternoon light filtering through wooden railings, countryside view in background, coffee mug nearby, relaxed intimate posture, close selfie.', environment_type: 'outdoor', time_of_day: 'afternoon', visual_mood: 'cozy warm', status: 'active' },
  { id: 'scenario-7', persona_id: 'persona-1', scenario_code: 'R07', scenario_name: 'Barn Door Light', scenario_description: 'Standing in the opening of a large barn door, dramatic natural light streaming in from behind creating silhouette edges, hay and wooden interior visible, moody cinematic atmosphere, facing camera with warm expression.', environment_type: 'indoor', time_of_day: 'morning', visual_mood: 'dramatic moody', status: 'active' },
  { id: 'scenario-8', persona_id: 'persona-1', scenario_code: 'R08', scenario_name: 'Horse Riding', scenario_description: 'On horseback at a ranch during golden hour, gentle movement of the horse, open landscape behind, wind slightly moving hair, confident posture in saddle, holding camera for selfie while riding slowly, authentic cowboy energy.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'adventurous warm', status: 'active' },
  { id: 'scenario-9', persona_id: 'persona-1', scenario_code: 'R09', scenario_name: 'Lake Reflection', scenario_description: 'Standing beside a calm lake at sunrise, mirror-like water reflection, soft pink and orange sky, peaceful serene atmosphere, morning mist rising from water, contemplative mood, close selfie with lake behind.', environment_type: 'outdoor', time_of_day: 'sunrise', visual_mood: 'serene peaceful', status: 'active' },
  { id: 'scenario-10', persona_id: 'persona-1', scenario_code: 'R10', scenario_name: 'Cowboy Hat Fence', scenario_description: 'Wearing a weathered cowboy hat, leaning on a white ranch fence, golden countryside stretching behind, warm sunset glow, confident relaxed smile, one foot up on fence rail, classic Western masculine aesthetic, selfie angle.', environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: 'classic western', status: 'active' }
]

const speeches = [
  { id: 'speech-1', speech_code: 'F001', speech_text: '¿También sentiste esta conexión… o solo me pasó a mí?', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-2', speech_code: 'F002', speech_text: 'No sé por qué… pero siento ganas de leerte.', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-3', speech_code: 'F003', speech_text: 'Dime algo bonito… quiero saber cómo eres.', language: 'Spanish', emotion_category: 'pergunta direta', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-4', speech_code: 'F004', speech_text: 'Creo que tu mirada diría mucho más que un comentario.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-5', speech_code: 'F005', speech_text: 'Hay personas que transmiten paz… siento que tú eres una de ellas.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-6', speech_code: 'F006', speech_text: 'Confiesa… ¿también esperas mis videos un poquito?', language: 'Spanish', emotion_category: 'curiosidade', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-7', speech_code: 'F007', speech_text: 'Tal vez nunca nos vimos… pero algo aquí se siente real.', language: 'Spanish', emotion_category: 'vulnerabilidade', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-8', speech_code: 'F008', speech_text: '¿Por qué siento que contigo una conversación sería diferente?', language: 'Spanish', emotion_category: 'romance', intensity_level: 2, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-9', speech_code: 'F009', speech_text: 'Hay sonrisas que se sienten incluso a través de la pantalla.', language: 'Spanish', emotion_category: 'conexão emocional', intensity_level: 1, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' },
  { id: 'speech-10', speech_code: 'F010', speech_text: 'Dime que no soy el único sintiendo esta química.', language: 'Spanish', emotion_category: 'sedução leve', intensity_level: 3, engagement_goal: 'comentário', target_audience: 'Mujeres 40+', status: 'active' }
]

const outfits = [
  { id: 'outfit-1', persona_id: 'persona-1', outfit_code: 'O01', outfit_description: 'Light blue chambray button-down shirt, sleeves rolled to elbows, smart weekend casual, masculine relaxed ranch style.', color_palette: 'blue, denim', style: 'smart casual', status: 'active' },
  { id: 'outfit-2', persona_id: 'persona-1', outfit_code: 'O02', outfit_description: 'White henley t-shirt with three buttons open, fitted, showing natural chest definition, effortless masculine style.', color_palette: 'white', style: 'casual relaxed', status: 'active' },
  { id: 'outfit-3', persona_id: 'persona-1', outfit_code: 'O03', outfit_description: 'Dark navy blue crew-neck sweater, fitted, classic and elegant, sleeves pushed slightly above wrists, mature refined look.', color_palette: 'navy blue', style: 'smart elegant', status: 'active' },
  { id: 'outfit-4', persona_id: 'persona-1', outfit_code: 'O04', outfit_description: 'Olive green flannel shirt, unbuttoned over plain gray t-shirt, rugged outdoorsy aesthetic, layered masculine ranch look.', color_palette: 'olive, gray', style: 'rugged layered', status: 'active' },
  { id: 'outfit-5', persona_id: 'persona-1', outfit_code: 'O05', outfit_description: 'Black fitted v-neck t-shirt, simple and clean, showing athletic build, minimal and masculine, evening date style.', color_palette: 'black', style: 'minimal evening', status: 'active' }
]

const technicalSpecs = [
  {
    id: 'tech-1',
    name: 'Standard Veo3 Selfie',
    technical_text: `Aspect ratio: 9:16. Duration: 7 seconds. Camera style: Natural lo-fi authentic handheld selfie — realistic iPhone 17 Pro Max or Samsung Galaxy S26 Ultra, 4K UHD. The person holds the device with ONE arm fully extended in front at a slightly elevated angle, classic selfie pose. The other hand rests naturally at the side, on a surface, in a pocket, on a fence, saddle or truck — NEVER gesticulating, NEVER waving, NEVER pointing, NEVER raised. The person speaks directly to camera at close range with warm direct eye contact. Realistic human skin with natural pores and imperfections. Natural subtle micro-movements: slight head tilts, genuine blinks, breathing rhythm. NEVER show any phone or device in frame. NEVER add text, subtitles, captions or overlay. NEVER add rings, bands, watches or accessories on fingers or wrists. NEVER show both hands gesturing or moving. NEVER add background music, soundtrack or audio overlay. Speech must sound like real human conversation — natural pacing, warm tone, authentic emotion — NEVER robotic, NEVER synthesized, NEVER monotone.`,
    status: 'active'
  }
]

const pages = [
  {
    id: 'page-1',
    page_name: 'Romance Maduro',
    niche: 'Romance / Emotional Connection',
    target_audience: 'Mujeres 40+',
    language: 'Spanish',
    persona_id: 'persona-1',
    daily_video_goal: 5,
    status: 'active'
  }
]

export function seedDatabase() {
  if (isSeeded()) return

  setCollection('personas', personas)
  setCollection('scenarios', scenarios)
  setCollection('speeches', speeches)
  setCollection('outfits', outfits)
  setCollection('technical_specs', technicalSpecs)
  setCollection('pages', pages)
  setCollection('generated_prompts', [])
  
  markSeeded()
  console.log('✅ Database seeded with initial data')
}
