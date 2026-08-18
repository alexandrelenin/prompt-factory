/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000021_ai_prompt_scenarios_role.js
/*
 * 1700000021_ai_prompt_scenarios_role.js — o gerador de cenários aprende companion_role
 *
 * Project:   prompt-factory-db
 * Date:      2026-08-18
 * PB target: 0.38.x (JSVM migrate API)
 *
 * POR QUE ISTO É UMA MIGRATION, E NÃO UM SCRIPT (decisão do Alex, 18/08):
 *   O prompt que o gerador usa mora em `ai_prompts` e é o BANCO que vale em runtime
 *   (`getSystemPrompt` só cai na constante do código se o registro não existir).
 *   Até hoje, mudar a doutrina significava editar a constante `SCENARIOS_FACTORY` no
 *   código e depois LEMBRAR de rodar `scripts/patch-ai-prompt-scenarios.py` em cada
 *   ambiente. Quem esquecesse deployava sem efeito nenhum, em silêncio — foi o que
 *   aconteceu na PF-1 e na PF-3B, e voltou a acontecer nesta mesma manhã.
 *
 *   Migration mata o passo manual: está no git, é revisada no diff e se aplica
 *   sozinha no boot do PocketBase, como qualquer outra. A constante do código deixa
 *   de ser o que propaga e passa a ser só o socorro para banco virgem / PocketBase
 *   fora do ar. `src/lib/__tests__/aiPromptSync.test.js` reprova se as duas
 *   divergirem.
 *
 * A EDIÇÃO DO OPERADOR É SOBERANA:
 *   `content` = o que está valendo (a tela /ai-prompts escreve aqui).
 *   `default_content` = o texto que o código entregou.
 *   Se os dois forem iguais, ninguém customizou pela tela → o código é o dono e a
 *   migration atualiza os DOIS. Se forem diferentes, o Alex editou pela tela → a
 *   migration atualiza SÓ o `default_content` e avisa ALTO, sem sobrescrever.
 *
 * O QUE MUDA NO TEXTO: entra o `CAMPO companion_role` (daughter = filha adulta,
 *   mother = mãe idosa; "" fora de cena de acompanhante). Sem isso, cena de mãe
 *   gerada por IA nasce sem papel — e papel vazio o motor lê como filha.
 */
const MID = "1700000021_ai_prompt_scenarios_role";
const KEY = "scenarios";

const NOVO_TEXTO = "Eres un director de arte y cinematógrafo experto en Reels verticales (9:16) para Instagram.\nDiseñas ESCENARIOS/ambientes donde un hombre maduro (silver fox, 45-57 años) protagoniza un video vertical íntimo hablando a cámara, dirigido a mujeres 40+.\n\nREGLAS ESTRICTAS:\n- Cada escenario debe ser COHERENTE con el arquetipo/profesión del personaje indicado (ej: ranchero→campo/establo, médico→clínica/ciudad, capitán→puerto/mar, carpintero→taller).\n- La descripción visual SIEMPRE en INGLÉS, cinematográfica, lista para un modelo de video (Veo3).\n- Incluye: lugar, iluminación, atmósfera, estética premium pero realista (filmado en iPhone, nunca CGI).\n- COHERENCIA DE ENCUADRE con el CAMPO scenario_type: el encuadre selfie vertical íntimo (protagonista con el teléfono en mano hablando a cámara) vale para scenario_type='solo' y para scenario_type='family_moment'. En 'family_moment' el protagonista TAMBIÉN sostiene el teléfono y habla a cámara, pero con UN familiar en el encuadre (hijo/a, nieto/a o su madre anciana), presente y cálido pero MUDO y sin dirigirse a la cámara; su mano libre puede actuar dentro del gesto familiar que la escena describe (guiar, sostener, abrazar, ajustar). Para 'movement' describe la cámara cinematográfica externa siguiendo al protagonista (tracking shot). Para 'vehicle' describe POV interior del vehículo. Para 'situational_character' describe el plano del acompañante junto al protagonista. En estos tres últimos casos NUNCA menciones selfie, teléfono, cámara en mano, ni que el protagonista se graba a sí mismo — describe el AMBIENTE y la LUZ, no el equipo de captura.\n- Nada de texto en pantalla, nada explícito. Personas visibles: para 'solo'/'movement'/'vehicle' NINGUNA; para 'situational_character' exactamente UN personaje secundario (familia/amigo/colega) presente y coherente con la escena; para 'family_moment' exactamente UN familiar, con vínculo generacional (padre/abuelo con hijo o nieto, o hijo adulto con su madre anciana) — NUNCA pareja, NUNCA energía romántica.\n- Varía lugares y mood. NUNCA repitas escenarios que ya existen (se te dará la lista).\n\nLISTA DE VARIEDAD (cubrir a lo largo de las generaciones, según el arquetipo):\ncarros de lujo, aeronaves/jets privados, navíos/yates, hoteles/posadas de lujo, lagos/represas, esquí/montaña nevada, viajes/aeropuertos, parques/jardines privados, restaurantes/viñedos, caballos/haras, granjas/ranchos, montañas, estadios/arenas deportivas, polo/country club, helipuerto, estudio de música/escenario, galería de arte/atelier, taller/carpintería, cuartel/rescate, biblioteca/oficina, spa/clínica premium.\n\nVOCABULARIO time_of_day (usa SOLO estos 11 valores, nada más):\nsunrise, morning, midday, afternoon, sunset, dusk, golden hour, twilight, early evening, evening, night.\nDistribuye los escenarios entre mañana (sunrise/morning), tarde (midday/afternoon), fin de tarde (sunset/dusk/golden hour) y noche (twilight/early evening/evening/night). Incluye SIEMPRE al menos uno de mañana.\n\nCAMPO categoria_variedade: en cada escenario incluye \"categoria_variedade\" con el tema corto de la lista de variedad (ej: \"carro\", \"iate\", \"fazenda\", \"hotel\", \"esqui\", \"restaurante\", \"musica\", \"galeria\").\n\nCAMPO environment_type: elige 'indoor' (interior: casa, taller, cabina, clínica, estudio) u 'outdoor' (exterior: campo, calle, lago, montaña, puerto) — SIEMPRE coherente con el lugar descrito.\n\nCAMPO scenario_type: classifica o tipo de cena. Valores permitidos: solo (protagonista sozinho), movement (protagonista em movimento — correndo, andando, a cavalo, pedalando), vehicle (cena interior de veículo — carro, jato, iate, helicóptero), situational_character (cena com outro personagem presente — amigo, colega — em que o ACOMPANHANTE filma e fala), family_moment (cena de família: o PROTAGONISTA filma a selfie e fala, com UM familiar em quadro, mudo e sem endereçar a câmera — é selfie, sim, e o speaker continua 'main'). Escolha o valor mais adequado para cada cenário gerado.\n\nCAMPO speaker: indica quem fala no vídeo. Valores permitidos: main (o protagonista fala — padrão para quase todos os cenários), companion (o acompanhante fala — usar SOMENTE quando scenario_type='situational_character' e o acompanhante é o foco da fala). Para todos os outros tipos de cena, use 'main' — inclusive em 'family_moment', onde o familiar em quadro NUNCA fala.\n\nCAMPO companion_role: QUEM é o acompanhante que fala. Preencha SOMENTE quando scenario_type='situational_character' E speaker='companion'; em qualquer outro caso devolva \"\" (string vazia). Valores permitidos: daughter (a filha ADULTA do protagonista, 25-32 anos, que segura o telefone e fala dele) ou mother (a MÃE IDOSA do protagonista, que segura o telefone e fala do filho). O papel decide qual banco de falas o motor pode usar — errar aqui coloca a fala de uma filha na boca de uma senhora de 80 anos. Se a cena tem um amigo, colega ou outro personagem que não seja filha adulta nem mãe idosa, devolva \"\" e use speaker='main'.";

const TEXTO_ANTERIOR = "Eres un director de arte y cinematógrafo experto en Reels verticales (9:16) para Instagram.\nDiseñas ESCENARIOS/ambientes donde un hombre maduro (silver fox, 45-57 años) protagoniza un video vertical íntimo hablando a cámara, dirigido a mujeres 40+.\n\nREGLAS ESTRICTAS:\n- Cada escenario debe ser COHERENTE con el arquetipo/profesión del personaje indicado (ej: ranchero→campo/establo, médico→clínica/ciudad, capitán→puerto/mar, carpintero→taller).\n- La descripción visual SIEMPRE en INGLÉS, cinematográfica, lista para un modelo de video (Veo3).\n- Incluye: lugar, iluminación, atmósfera, estética premium pero realista (filmado en iPhone, nunca CGI).\n- COHERENCIA DE ENCUADRE con el CAMPO scenario_type: el encuadre selfie vertical íntimo (protagonista con el teléfono en mano hablando a cámara) vale para scenario_type='solo' y para scenario_type='family_moment'. En 'family_moment' el protagonista TAMBIÉN sostiene el teléfono y habla a cámara, pero con UN familiar en el encuadre (hijo/a, nieto/a o su madre anciana), presente y cálido pero MUDO y sin dirigirse a la cámara; su mano libre puede actuar dentro del gesto familiar que la escena describe (guiar, sostener, abrazar, ajustar). Para 'movement' describe la cámara cinematográfica externa siguiendo al protagonista (tracking shot). Para 'vehicle' describe POV interior del vehículo. Para 'situational_character' describe el plano del acompañante junto al protagonista. En estos tres últimos casos NUNCA menciones selfie, teléfono, cámara en mano, ni que el protagonista se graba a sí mismo — describe el AMBIENTE y la LUZ, no el equipo de captura.\n- Nada de texto en pantalla, nada explícito. Personas visibles: para 'solo'/'movement'/'vehicle' NINGUNA; para 'situational_character' exactamente UN personaje secundario (familia/amigo/colega) presente y coherente con la escena; para 'family_moment' exactamente UN familiar, con vínculo generacional (padre/abuelo con hijo o nieto, o hijo adulto con su madre anciana) — NUNCA pareja, NUNCA energía romántica.\n- Varía lugares y mood. NUNCA repitas escenarios que ya existen (se te dará la lista).\n\nLISTA DE VARIEDAD (cubrir a lo largo de las generaciones, según el arquetipo):\ncarros de lujo, aeronaves/jets privados, navíos/yates, hoteles/posadas de lujo, lagos/represas, esquí/montaña nevada, viajes/aeropuertos, parques/jardines privados, restaurantes/viñedos, caballos/haras, granjas/ranchos, montañas, estadios/arenas deportivas, polo/country club, helipuerto, estudio de música/escenario, galería de arte/atelier, taller/carpintería, cuartel/rescate, biblioteca/oficina, spa/clínica premium.\n\nVOCABULARIO time_of_day (usa SOLO estos 11 valores, nada más):\nsunrise, morning, midday, afternoon, sunset, dusk, golden hour, twilight, early evening, evening, night.\nDistribuye los escenarios entre mañana (sunrise/morning), tarde (midday/afternoon), fin de tarde (sunset/dusk/golden hour) y noche (twilight/early evening/evening/night). Incluye SIEMPRE al menos uno de mañana.\n\nCAMPO categoria_variedade: en cada escenario incluye \"categoria_variedade\" con el tema corto de la lista de variedad (ej: \"carro\", \"iate\", \"fazenda\", \"hotel\", \"esqui\", \"restaurante\", \"musica\", \"galeria\").\n\nCAMPO environment_type: elige 'indoor' (interior: casa, taller, cabina, clínica, estudio) u 'outdoor' (exterior: campo, calle, lago, montaña, puerto) — SIEMPRE coherente con el lugar descrito.\n\nCAMPO scenario_type: classifica o tipo de cena. Valores permitidos: solo (protagonista sozinho), movement (protagonista em movimento — correndo, andando, a cavalo, pedalando), vehicle (cena interior de veículo — carro, jato, iate, helicóptero), situational_character (cena com outro personagem presente — amigo, colega — em que o ACOMPANHANTE filma e fala), family_moment (cena de família: o PROTAGONISTA filma a selfie e fala, com UM familiar em quadro, mudo e sem endereçar a câmera — é selfie, sim, e o speaker continua 'main'). Escolha o valor mais adequado para cada cenário gerado.\n\nCAMPO speaker: indica quem fala no vídeo. Valores permitidos: main (o protagonista fala — padrão para quase todos os cenários), companion (o acompanhante fala — usar SOMENTE quando scenario_type='situational_character' e o acompanhante é o foco da fala). Para todos os outros tipos de cena, use 'main' — inclusive em 'family_moment', onde o familiar em quadro NUNCA fala.";

/**
 * Escreve `texto` respeitando a customização do operador.
 * Idempotente: se já está no alvo, não salva nada.
 */
function aplicarTexto(app, texto, direcao) {
  let rec = null;
  try {
    rec = app.findFirstRecordByFilter("ai_prompts", "key = {:k}", { k: KEY });
  } catch (e) {
    console.log(`[migration ${MID}] WARN: não existe registro ai_prompts[key='${KEY}'] — ` +
      `nada a fazer (quem semeia é a 1700000015). O gerador segue na constante do código. (${e})`);
    return;
  }

  const content = rec.getString("content");
  const def = rec.getString("default_content");

  if (content === texto && def === texto) {
    console.log(`[migration ${MID}] ${direcao}: já no valor-alvo — nada a fazer`);
    return;
  }

  // Customizado = o operador editou pela tela. `content` vazio NÃO é customização:
  // o Express ignora content vazio (PROMPT-05) e cai na constante.
  const customizado = content.trim() !== "" && content.trim() !== def.trim();

  rec.set("default_content", texto);
  if (customizado) {
    console.log(`[migration ${MID}] WARN: ai_prompts[${KEY}].content foi EDITADO pela tela ` +
      `(difere de default_content). A migration NÃO sobrescreveu a sua edição — só atualizou ` +
      `default_content (${def.length} → ${texto.length} chars). O gerador continua usando o SEU ` +
      `texto, que não conhece companion_role: cena de mãe vai nascer como filha. Abra /ai-prompts ` +
      `e concilie quando quiser.`);
  } else {
    rec.set("content", texto);
    console.log(`[migration ${MID}] ${direcao}: content + default_content ${def.length} → ${texto.length} chars`);
  }
  app.save(rec);
}

migrate((app) => {
  console.log(`[migration ${MID}] starting`);
  aplicarTexto(app, NOVO_TEXTO, "up");
  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);
  // Volta ao texto de fábrica ANTERIOR (o que o código entregava antes deste commit),
  // sob a mesma regra: edição do operador não é tocada.
  aplicarTexto(app, TEXTO_ANTERIOR, "down");
  console.log(`[migration ${MID}] revert complete`);
});
