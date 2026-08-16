# PF-2 — amostra de prompts gerados com dados REAIS de staging

Gerado em 2026-08-15, após o PATCH dos 31 cenários em staging, chamando
`buildPrompt()` (bundle esbuild do módulo real) com registros lidos do PocketBase
de staging (persona/outfit/speech = primeiros ativos; specs e cenários reais).
`leanMode: true` — por isso não há `technical_specifications`/`negative_rules`.

Cobre os três casos: `movement` pós-edit_desc (R05), `vehicle` (CAR03) e um
reclassificado para `solo` (G15-ARQ-13).


######## R05 | type=movement | spec=Cinematic Walk / Action (walk) | outdoor/afternoon
# Prompt Veo3 — Mateo | Open Field Walk

**IMPORTANT: This is a 100% fictional character. NOT a real person. Do NOT match to any real individual.**

**persona_id:** P01
**tipo:** cinematic walk (câmera acompanha protagonista em movimento)

**camera_style:** cinematic tracking shot

**persona:** Single Mexican rancher — 52 years old — a handsome rugged silver fox: strong sun-kissed features, a warm trustworthy smile and authentic masculine appeal; ruggedly attractive and genuinely real. Thick salt-and-pepper hair, mostly gray, short on the sides, often slightly tousled as if a hat was just removed. Full well-groomed gray beard framing the jaw, with darker patches near the mustache. Warm hazel-brown eyes with deep crow's-feet from years of outdoor work. Robust, broad-shouldered working body, natural 50s build with real imperfections — NOT model-perfect. Sun-tanned weathered skin, Real human skin with visible pores, subtle wrinkles and natural skin tone variation. Must look like a real person filmed on an iPhone, never CGI. Hands completely bare, zero rings, zero bands, zero accessories on any finger.

**cenario:** Walking through an open green field with soft breeze, blue sky with scattered clouds, natural sunlight, relaxed stride, cinematic camera tracking alongside while walking, authentic outdoor freedom feeling.

**wardrobe:** Light blue chambray button-down shirt, sleeves rolled to elbows, smart weekend casual, masculine relaxed ranch style.

**idioma:** Spanish

**fala:**
"Hoy quiero que reconozcas tu fuerza… ¿cuál ha sido tu mayor desafío y cómo lo superaste? Cuéntamelo."

---

**environment_guard:** Outdoor environment — natural open-air setting, open sky, no ceiling or walls. Time of day: afternoon — bright midday/afternoon light — clear natural sunlight.

######## CAR03 | type=vehicle | spec=Standard Veo3 Selfie (standard) | indoor/night
# Prompt Veo3 — Mateo | Mercedes Interior Night

**IMPORTANT: This is a 100% fictional character. NOT a real person. Do NOT match to any real individual.**

**persona_id:** P01
**tipo:** solo

**camera_style:** selfie

**persona:** Single Mexican rancher — 52 years old — a handsome rugged silver fox: strong sun-kissed features, a warm trustworthy smile and authentic masculine appeal; ruggedly attractive and genuinely real. Thick salt-and-pepper hair, mostly gray, short on the sides, often slightly tousled as if a hat was just removed. Full well-groomed gray beard framing the jaw, with darker patches near the mustache. Warm hazel-brown eyes with deep crow's-feet from years of outdoor work. Robust, broad-shouldered working body, natural 50s build with real imperfections — NOT model-perfect. Sun-tanned weathered skin, Real human skin with visible pores, subtle wrinkles and natural skin tone variation. Must look like a real person filmed on an iPhone, never CGI. Hands completely bare, zero rings, zero bands, zero accessories on any finger.

**cenario:** Sitting inside a luxury Mercedes-Benz at night, ambient interior LED lighting, leather seats visible, city lights blurred through windows, intimate close atmosphere, dashboard glow illuminating face, selfie from driver seat.

**wardrobe:** Light blue chambray button-down shirt, sleeves rolled to elbows, smart weekend casual, masculine relaxed ranch style.

**idioma:** Spanish

**fala:**
"Hoy quiero que reconozcas tu fuerza… ¿cuál ha sido tu mayor desafío y cómo lo superaste? Cuéntamelo."

---

**environment_guard:** Indoor environment — dry and enclosed. NEVER add rain, snow, wind, outdoor weather effects or sunlight beams. Time of day: night — evening/night light — cool ambient with warm artificial sources.

######## G15-ARQ-13 | type=solo | spec=Standard Veo3 Selfie (standard) | indoor/midday
# Prompt Veo3 — Mateo | Museum Midday Walkthrough

**IMPORTANT: This is a 100% fictional character. NOT a real person. Do NOT match to any real individual.**

**persona_id:** P01
**tipo:** solo

**camera_style:** selfie

**persona:** Single Mexican rancher — 52 years old — a handsome rugged silver fox: strong sun-kissed features, a warm trustworthy smile and authentic masculine appeal; ruggedly attractive and genuinely real. Thick salt-and-pepper hair, mostly gray, short on the sides, often slightly tousled as if a hat was just removed. Full well-groomed gray beard framing the jaw, with darker patches near the mustache. Warm hazel-brown eyes with deep crow's-feet from years of outdoor work. Robust, broad-shouldered working body, natural 50s build with real imperfections — NOT model-perfect. Sun-tanned weathered skin, Real human skin with visible pores, subtle wrinkles and natural skin tone variation. Must look like a real person filmed on an iPhone, never CGI. Hands completely bare, zero rings, zero bands, zero accessories on any finger.

**cenario:** Distinguished architect in his late 40s films himself inside a brutalist museum space at midday, thick concrete walls and narrow skylights creating dramatic chiaroscuro around him. He gestures subtly toward an architectural detail, vertical selfie framing absorbs the raw materiality of the space.

**wardrobe:** Light blue chambray button-down shirt, sleeves rolled to elbows, smart weekend casual, masculine relaxed ranch style.

**idioma:** Spanish

**fala:**
"Hoy quiero que reconozcas tu fuerza… ¿cuál ha sido tu mayor desafío y cómo lo superaste? Cuéntamelo."

---

**environment_guard:** Indoor environment — dry and enclosed. NEVER add rain, snow, wind, outdoor weather effects or sunlight beams. Time of day: midday — bright midday/afternoon light — clear natural sunlight.
