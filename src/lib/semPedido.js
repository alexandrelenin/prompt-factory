/**
 * semPedido.js — detector de PEDIDO DE AÇÃO à espectadora (fonte única).
 *
 * Módulo PURO (sem deps de storage/pb), no padrão de `vehicleSpecGuard.js`: dá
 * para importar do bundle do app e de node puro.
 *
 * ── Por que existe (decisão do Alex, 08/10/2026) ──────────────────────────
 * Nenhuma fala (dita no vídeo) e nenhuma legenda pode pedir ação à espectadora:
 * comentar, escrever palavra, deixar emoji, "dime/dímelo", "cuéntame",
 * responder, compartilhar, guardar, seguir, etiquetar, dar like, reagir. A Meta
 * pune engagement bait. Se fizer sentido, a fala termina numa PERGUNTA pura —
 * "¿Café o vino?" pode; "¿Café o vino? Dímelo en los comentarios" não pode.
 * A legenda fica = fala + hashtags (o bloco do CTA saiu).
 *
 * Isto substitui a doutrina PF-1 (CTA de comentário em toda legenda), que era o
 * oposto: pedia comentário explícito.
 *
 * ── Como a regex decide ───────────────────────────────────────────────────
 * Fronteira de palavra é Unicode (lookarounds com \p{L}\p{N}), não `\b`: o `\b`
 * do JS só conhece ASCII, então "dé" ou "ñ" quebrariam a fronteira — e
 * "describe" casaria "escribe", "corresponde" casaria "responde".
 *
 * Os verbos cujo imperativo é igual ao presente do indicativo ("comenta",
 * "comparte", "responde", "escribe", "etiqueta", "reacciona", "deja",
 * "guarda") só contam como pedido quando NÃO vêm depois de sujeito, pronome
 * átono ou artigo ("que", "ella", "me", "la", "un"...): "un hombre que comparte
 * su vida" e "ella guarda este secreto" são narração, não pedido. As formas com
 * enclítico ("coméntame", "escríbeme", "dímelo") são sempre imperativo.
 *
 * ── Falsos positivos ACEITOS (escolha documentada) ────────────────────────
 *   • "comentario(s)" casa SEMPRE, mesmo como substantivo narrativo ("el
 *     comentario de mi madre"). Numa fala de Reel o substantivo isolado é raro, e
 *     quase todo "comentario" que aparece é "déjame un comentario" / "en los
 *     comentarios". Preferimos pegar o pedido e perder uma fala rara.
 *   • "escribiendo" casa sempre (pedido "te espero escribiendo AMÉN"); "estoy
 *     escribiendo un libro" vira falso positivo.
 *   • "responde"/"comenta" depois de substantivo ("nadie responde", "mi madre
 *     comenta") — "nadie" está na lista de exclusão, substantivo não.
 *   • 👇 sozinho conta como pedido: neste formato a seta aponta os comentários.
 * O custo de um falso positivo é só descartar uma fala/legenda e gerar outra; o
 * de um falso negativo é post punido pela Meta.
 *
 * ⚠️ `api/server.js` tem CÓPIA deste bloco (o container não tem `src/lib`, ver
 * enumSingleSource.test.js). `semPedido.test.js` garante que a cópia == fonte.
 * Editou aqui? Copie o bloco entre os marcadores para lá no MESMO commit.
 */

// >>> PEDIDO_ACAO_RE (bloco copiado em api/server.js — mantenha idêntico)
// Fronteira Unicode: nada de letra/dígito colado antes nem depois.
const PA_INICIO = '(?<![\\p{L}\\p{N}])'
const PA_FIM = '(?![\\p{L}\\p{N}])'
// Sujeito/pronome/artigo logo antes → o verbo está no indicativo (narração) ou é
// substantivo ("la etiqueta"), não é imperativo dirigido a ela.
const PA_NAO_IMPERATIVO =
  '(?<!(?<![\\p{L}\\p{N}])(?:que|quien|se|me|te|le|les|lo|la|los|las|nos|él|ella|ellas|ellos|' +
  'nadie|siempre|nunca|también|no|un|una|sin|de|mi|su|tu|el)\\s+)'
// Verbos ambíguos: imperativo == 3ª pessoa do presente (ou substantivo).
const PA_AMBIGUOS = [
  'comenta', 'escribe', 'responde', 'contesta', 'comparte', 'reacciona', 'etiqueta',
  'd[eé]ja\\s+(?:un|una|unos|tu|tus)',
  'gu[aá]rda\\s+(?:este|esta|esto|el\\s+v[ií]deo|el\\s+reel)',
]
// Sempre pedido: enclítico, subjuntivo de pedido, plural, ou locução fixa.
const PA_SEMPRE = [
  'com[eé]nt(?:ame(?:lo)?|alo|ala|anos|ar(?:me|lo)?|arios?|en|es)',
  'escr[ií]b(?:eme(?:lo)?|elo|ela|enos|irme|irlo|as|an|anme|iendo|i[eé]ndome)',
  'd[eé]j(?:ame|anos|enme)\\s+(?:un|una|unos|tu|tus|saber|el|la)',
  'd[eé]jen\\s+(?:un|una|su|sus)',
  'd[ií]me(?:lo|la)?', 'dilo', 'd[ií]ganme(?:lo)?',
  'cu[eé]nt(?:ame(?:lo)?|anos|enme)',
  'resp[oó]nd(?:eme|elo|anme|an)', 'cont[eé]st(?:ame|anme|en)',
  'comp[aá]rt(?:elo|ela|elos|eme|an|anlo|irlo)',
  's[ií]gue(?:me|nos)', 's[ií]ganme', 'sigue\\s+(?:me|(?:la|mi|esta)\\s+p[aá]gina)',
  'etiqu[eé]ta(?:la|lo|las|los|me)', 'etiqueten',
  'dale\\s+(?:un\\s+)?(?:like|me\\s+gusta|coraz[oó]n(?:cito)?|\\p{Extended_Pictographic})',
  'likes?',
  'reaccionen', 'reacciona\\s+con',
  'm[aá]nd(?:ame|anos)\\s+(?:un|una|tu)', 'env[ií](?:ame|anos)',
  'suscr[ií]b(?:ete|anse)', 'hazme\\s+saber', 'reg[aá]l(?:ame|anos)\\s+(?:un|una|tu)',
  'quiero\\s+leer(?:te|\\s+tus?)',
  '\\u{1F447}', // 👇 — neste formato, a seta aponta os comentários
]
const PEDIDO_ACAO_RE = new RegExp(
  `(?:${PA_NAO_IMPERATIVO}${PA_INICIO}(?:${PA_AMBIGUOS.join('|')})${PA_FIM})` +
  `|(?:${PA_INICIO}(?:${PA_SEMPRE.join('|')})${PA_FIM})`,
  'iu',
)
/** true se o texto pede alguma ação à espectadora. NFC antes: acento decomposto
 *  (NFD) não casaria [eé]. Não-string → false. */
function pedeAcao(texto) {
  if (typeof texto !== 'string' || !texto) return false
  return PEDIDO_ACAO_RE.test(texto.normalize('NFC'))
}
// <<< PEDIDO_ACAO_RE

export { PEDIDO_ACAO_RE, pedeAcao }
