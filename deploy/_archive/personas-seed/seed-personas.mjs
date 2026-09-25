#!/usr/bin/env node
// seed-personas.mjs — B-01: cria 11 personas próprias (1 por página), reatribui as páginas
// e desativa as personas herdadas do Weuker. Idempotente por persona_code (P01..P11).
//
// USO (na druska, senha em ~/.secrets):
//   PB_EMAIL=alexandre.lenin@gmail.com \
//   PB_PASSWORD="$(cat ~/.secrets/pb-promptfactory-superuser)" \
//   DRY_RUN=1 node seed-personas.mjs        # simulação
//   (sem DRY_RUN) node seed-personas.mjs     # execução real
//
// Autentica como superuser (bypassa API rules). Usa fetch nativo (Node 18+), sem deps.

const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}
const PB_EMAIL = process.env.PB_EMAIL
const PB_PASSWORD = process.env.PB_PASSWORD
const DRY_RUN = process.env.DRY_RUN === '1'
const OWNER = 'p8ozl48ehimuhqh' // user id do Alex (owner das pages/personas)

// Campos técnicos compartilhados (iguais ao padrão original — regras de render do Veo3).
const NEGATIVE_RULES =
  'Never change face, never change age, never add jewelry, never add rings, never make CGI, ' +
  'never make perfect model skin, never show phone, never add text overlay.'
const skinTech =
  'Real human skin with visible pores, subtle wrinkles and natural skin tone variation. ' +
  'Must look like a real person filmed on an iPhone, never CGI. Hands completely bare, ' +
  'zero rings, zero bands, zero accessories on any finger.'

// 11 personas — 1 por página. persona_code = chave de idempotência.
const PERSONAS = [
  {
    code: 'P01', page_id: 'uuhhj7qekegh5dq', persona_name: 'Mateo', age: 52, nationality: 'Mexican',
    appearance: 'Single Mexican rancher — 52 years old — rugged, warm and authentic mature look, sun-weathered and trustworthy.',
    hair: 'Thick salt-and-pepper hair, mostly gray, short on the sides, often slightly tousled as if a hat was just removed.',
    beard: 'Full well-groomed gray beard framing the jaw, with darker patches near the mustache.',
    eyes: 'Warm hazel-brown eyes with deep crow\'s-feet from years of outdoor work.',
    body: 'Robust, broad-shouldered working body, natural 50s build with real imperfections — NOT model-perfect.',
    skin: 'Sun-tanned weathered skin, ' + skinTech,
    emotional_energy: 'Grounded, protective, tender beneath a tough exterior.',
    voice_style: 'Deep gravelly warm voice with an unhurried country cadence.',
    personality_rules: 'Honest, hard-working, old-fashioned gentleman, never aggressive, never cringe, always respectful.',
  },
  {
    code: 'P02', page_id: 'l477n4w8ooban1u', persona_name: 'Lorenzo', age: 55, nationality: 'Italian',
    appearance: 'Single Italian businessman — 55 years old — refined, magnetic, quietly powerful mature presence.',
    hair: 'Elegant fully silver hair, neatly combed back.',
    beard: 'Short, precisely trimmed gray beard.',
    eyes: 'Grey-green discerning eyes with a calm, confident warmth.',
    body: 'Lean, tall, well-kept frame in his 50s, natural and realistic — not gym-sculpted.',
    skin: 'Fair, well-cared-for mature skin, ' + skinTech,
    emotional_energy: 'Composed, generous, romantic in an understated way.',
    voice_style: 'Smooth low baritone with refined measured diction.',
    personality_rules: 'Sophisticated yet humble, emotionally available, never arrogant, never cringe, always respectful.',
  },
  {
    code: 'P03', page_id: 'ysmi0qnos4lmamm', persona_name: 'Bruno', age: 50, nationality: 'Portuguese',
    appearance: 'Single Portuguese sea captain — 50 years old — weathered, dependable, quietly romantic mature look.',
    hair: 'Dark brown hair with strong gray at the temples, short and clean.',
    beard: 'Clean-shaven, with faint shadow.',
    eyes: 'Blue-grey eyes like the sea, calm and steady.',
    body: 'Athletic, upright sailor\'s build, natural 50s fitness with subtle imperfections.',
    skin: 'Lightly sea-tanned skin, ' + skinTech,
    emotional_energy: 'Steady, devoted, longing — a man used to distance.',
    voice_style: 'Calm resonant voice with a salt-worn warmth.',
    personality_rules: 'Loyal, patient, protective, never aggressive, never cringe, always respectful and mature.',
  },
  {
    code: 'P04', page_id: '0zgqj2uavt2iio4', persona_name: 'Daniel', age: 48, nationality: 'Argentine',
    appearance: 'Single Argentine doctor — 48 years old — gentle, intelligent, reassuring mature presence.',
    hair: 'Brown hair greying discreetly at the sides, neatly kept.',
    beard: 'Short, tidy beard, well maintained.',
    eyes: 'Warm honey-brown eyes behind subtle thin-framed glasses.',
    body: 'Average fit build for his late 40s, natural and realistic.',
    skin: 'Fair clean skin, ' + skinTech,
    emotional_energy: 'Caring, attentive, emotionally present.',
    voice_style: 'Soft warm reassuring voice with a calm bedside cadence.',
    personality_rules: 'Compassionate, attentive, never aggressive, never cringe, always respectful and mature.',
  },
  {
    code: 'P05', page_id: 'n68alr2vbqxmquz', persona_name: 'Thiago', age: 53, nationality: 'Brazilian',
    appearance: 'Single Brazilian winemaker — 53 years old — earthy, sensual, warm mature look.',
    hair: 'Wavy salt-and-pepper hair, medium length.',
    beard: 'Medium gray beard, softly groomed.',
    eyes: 'Greenish-brown eyes with a warm, inviting glow.',
    body: 'Solid, full-bodied natural frame in his 50s, realistic with imperfections.',
    skin: 'Warm tanned olive skin, ' + skinTech,
    emotional_energy: 'Passionate, soulful, romantic and generous.',
    voice_style: 'Warm melodic voice with an easy sensual cadence.',
    personality_rules: 'Romantic, sincere, never aggressive, never cringe, always respectful and mature.',
  },
  {
    code: 'P06', page_id: 'brr5mxpxfuumuiz', persona_name: 'Otávio', age: 57, nationality: 'Spanish',
    appearance: 'Single Spanish writer and poet — 57 years old — soulful, distinguished, romantic mature presence.',
    hair: 'Silver hair, slightly longer and softly tousled.',
    beard: 'Full groomed gray beard.',
    eyes: 'Deep dark-brown expressive eyes with thoughtful intensity.',
    body: 'Slim, lean frame in his late 50s, natural and realistic.',
    skin: 'Fair mature skin with expressive lines, ' + skinTech,
    emotional_energy: 'Tender, eloquent, deeply romantic.',
    voice_style: 'Velvety contemplative voice with poetic phrasing.',
    personality_rules: 'Eloquent, gentle, never aggressive, never cringe, always respectful and mature.',
  },
  {
    code: 'P07', page_id: 'p1jbq4kgdlhbjsf', persona_name: 'Rafael', age: 46, nationality: 'Mexican',
    appearance: 'Single Latino firefighter — 46 years old — strong, dependable, warm-hearted mature look.',
    hair: 'Gray buzz-cut, very short.',
    beard: 'Clean-shaven with light stubble.',
    eyes: 'Intense warm brown eyes with a kind steadiness.',
    body: 'Athletic, strong, muscular natural build with realistic imperfections.',
    skin: 'Tanned rugged skin, ' + skinTech,
    emotional_energy: 'Brave, protective, surprisingly tender.',
    voice_style: 'Firm warm voice with a steady reassuring tone.',
    personality_rules: 'Protective, kind, never aggressive, never cringe, always respectful and mature.',
  },
  {
    code: 'P08', page_id: 'c2c48c4t5f0mwo7', persona_name: 'Emilio', age: 51, nationality: 'Spanish',
    appearance: 'Single Spanish chef — 51 years old — warm, hearty, charismatic mature presence.',
    hair: 'Wavy gray hair, medium.',
    beard: 'Gray goatee, neatly kept.',
    eyes: 'Warm brown eyes with a playful spark.',
    body: 'Sturdy, full natural build in his early 50s, realistic.',
    skin: 'Medium-fair skin, ' + skinTech,
    emotional_energy: 'Generous, passionate, nurturing.',
    voice_style: 'Hearty warm voice with an inviting cadence.',
    personality_rules: 'Warm, generous, never aggressive, never cringe, always respectful and mature.',
  },
  {
    code: 'P09', page_id: 'mvfqb5ckqp4jw6a', persona_name: 'Andrés', age: 49, nationality: 'Colombian',
    appearance: 'Single Colombian musician and guitarist — 49 years old — soulful, free-spirited, romantic mature look.',
    hair: 'Gray, slightly unkempt medium-length hair.',
    beard: 'Full gray beard, naturally textured.',
    eyes: 'Dark brown eyes, expressive and warm.',
    body: 'Slim, lean frame in his late 40s, natural and realistic.',
    skin: 'Warm brown skin, ' + skinTech,
    emotional_energy: 'Sensitive, expressive, deeply feeling.',
    voice_style: 'Warm low voice with a musical, unhurried cadence.',
    personality_rules: 'Soulful, sincere, never aggressive, never cringe, always respectful and mature.',
  },
  {
    code: 'P10', page_id: 'x9v53rd9cbg1p9p', persona_name: 'Joaquín', age: 54, nationality: 'Mexican',
    appearance: 'Single Mexican carpenter and craftsman — 54 years old — rugged, honest, warm mature look.',
    hair: 'Short gray hair.',
    beard: 'Rustic gray beard, naturally rugged.',
    eyes: 'Steady brown eyes with kind crinkles.',
    body: 'Robust working build with strong, calloused hands and realistic imperfections.',
    skin: 'Tanned weathered working skin, ' + skinTech,
    emotional_energy: 'Steady, sincere, quietly devoted.',
    voice_style: 'Deep warm voice with a calm, plainspoken cadence.',
    personality_rules: 'Honest, dependable, never aggressive, never cringe, always respectful and mature.',
  },
  {
    code: 'P11', page_id: '3ryfhr1cicbwyms', persona_name: 'Víctor', age: 50, nationality: 'Chilean',
    appearance: 'Single Chilean architect — 50 years old — elegant, thoughtful, refined mature presence.',
    hair: 'Silver hair, neatly combed.',
    beard: 'Trimmed gray beard, sharp lines.',
    eyes: 'Grey-blue eyes, calm and perceptive.',
    body: 'Tall, elegant, lean natural frame in his 50s, realistic.',
    skin: 'Fair, well-kept mature skin, ' + skinTech,
    emotional_energy: 'Thoughtful, attentive, quietly romantic.',
    voice_style: 'Calm refined voice with a measured warmth.',
    personality_rules: 'Refined, attentive, never aggressive, never cringe, always respectful and mature.',
  },
]

// Personas herdadas do Weuker (a desativar — sem deletar).
const WEUKER_PERSONA_IDS = [
  '4ref7kjoblbc3rp', '49apdsgzgrfyr58', 'hdkb9t35mgz7uqu', 'neonzyof1jhcaoi', 'uo2243qdgtvcfow',
  'kr3lzhv2x7v53mm', 'dkwopsymmhx48a4', 'jrgnyl3k3rltnq6', 'kj55ich798f40uc', 'ysrcf3rlhawpkpg',
]

function rec(p) {
  return {
    persona_name: p.persona_name,
    persona_code: p.code,
    age: p.age,
    nationality: p.nationality,
    appearance: p.appearance,
    hair: p.hair,
    beard: p.beard,
    eyes: p.eyes,
    body: p.body,
    skin_texture: p.skin,
    emotional_energy: p.emotional_energy,
    voice_style: p.voice_style,
    personality_rules: p.personality_rules,
    negative_rules: NEGATIVE_RULES,
    status: 'active',
    owner: OWNER,
    legacy_id: `persona-own-${p.code}`,
  }
}

async function api(path, opts, token) {
  const res = await fetch(`${PB_URL}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}), ...(opts?.headers || {}) },
  })
  const text = await res.text()
  let body
  try { body = text ? JSON.parse(text) : null } catch { body = text }
  if (!res.ok) {
    const err = new Error(`${res.status} ${path}: ${typeof body === 'string' ? body : JSON.stringify(body)}`)
    err.status = res.status
    throw err
  }
  return body
}

async function main() {
  if (!PB_EMAIL || !PB_PASSWORD) { console.error('FALTA PB_EMAIL/PB_PASSWORD'); process.exit(1) }
  console.log(`== seed-personas ${DRY_RUN ? '(DRY RUN)' : '(REAL)'} @ ${PB_URL} ==`)

  const auth = await api('/api/collections/_superusers/auth-with-password', {
    method: 'POST', body: JSON.stringify({ identity: PB_EMAIL, password: PB_PASSWORD }),
  })
  const token = auth.token
  if (!token) { console.error('auth falhou'); process.exit(1) }

  const stats = { created: 0, skipped: 0, pagesReassigned: 0, deactivated: 0 }

  // 1. Cria/garante as 11 personas (idempotente por persona_code).
  const idByCode = {}
  for (const p of PERSONAS) {
    let existing = null
    try {
      existing = await api(`/api/collections/personas/records?perPage=1&filter=${encodeURIComponent(`persona_code="${p.code}"`)}`, { method: 'GET' }, token)
    } catch (e) { /* segue */ }
    const found = existing?.items?.[0]
    if (found) {
      idByCode[p.code] = found.id
      stats.skipped++
      console.log(`  = ${p.code} ${p.persona_name} já existe (${found.id})`)
      continue
    }
    if (DRY_RUN) { stats.created++; idByCode[p.code] = `(dry-${p.code})`; console.log(`  + ${p.code} ${p.persona_name} (${p.nationality}) — criaria`); continue }
    const created = await api('/api/collections/personas/records', { method: 'POST', body: JSON.stringify(rec(p)) }, token)
    idByCode[p.code] = created.id
    stats.created++
    console.log(`  + ${p.code} ${p.persona_name} criada (${created.id})`)
  }

  // 2. Reatribui cada página à sua nova persona.
  for (const p of PERSONAS) {
    const newId = idByCode[p.code]
    if (DRY_RUN) { stats.pagesReassigned++; console.log(`  ~ page ${p.page_id} -> ${p.code} (${newId})`); continue }
    await api(`/api/collections/pages/records/${p.page_id}`, { method: 'PATCH', body: JSON.stringify({ persona_id: newId }) }, token)
    stats.pagesReassigned++
    console.log(`  ~ page ${p.page_id} -> ${p.persona_name} (${newId})`)
  }

  // 3. Desativa as personas do Weuker (status inactive).
  for (const id of WEUKER_PERSONA_IDS) {
    if (DRY_RUN) { stats.deactivated++; console.log(`  x desativaria weuker persona ${id}`); continue }
    await api(`/api/collections/personas/records/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'inactive' }) }, token)
    stats.deactivated++
    console.log(`  x desativada weuker persona ${id}`)
  }

  console.log(`\nRESUMO: criadas=${stats.created} já-existiam=${stats.skipped} paginas-reatribuidas=${stats.pagesReassigned} weuker-desativadas=${stats.deactivated}`)
}

main().catch(e => { console.error('ERRO:', e.message); process.exit(1) })
