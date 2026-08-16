# PF-1 — Doutrina de CTA (1 ação, baixo esforço) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar tarefa a tarefa. Os passos usam checkbox (`- [ ]`).

**Goal:** Fazer o motor de legendas e falas do prompt-factory obedecer à doutrina de CTA medida no material do Weuker — **uma única ação por CTA (comentar), de baixo esforço (1-3 palavras ou 1 emoji), com termo de carinho + 👇** — nos três lugares onde hoje ele a contradiz: o system prompt de captions, os templates de piso e o `cta_type='experiencia'`.

**Architecture:** Três camadas independentes, alteradas em ordem de risco crescente. (1) **Dados no PocketBase** — o registro `ai_prompts.captions` sobrescreve o `CAPTIONS_FACTORY` do Express em ≤60s, sem deploy e com rollback de um clique. (2) **Código puro** — `captionTemplates`/`generateCaption` em `src/lib/promptEngine.js`, testável em Node sem PB e sem rede. (3) **Código do servidor** — `api/server.js` (constantes de fábrica, enum de `cta_type`, `json_schema`, novo modo `commentFocus`) + o toggle correspondente em `src/pages/Speeches.jsx`. Nenhuma mudança de schema no PocketBase.

**Tech Stack:** Node 20 + Express (`api/server.js`), React 18 + Vite (`src/`), PocketBase 0.38.2 (dados), testes em Node puro (scripts `node arquivo.test.js`, sem vitest), esbuild para empacotar `promptEngine.js` no teste.

**Spec:** `docs/plans/PF1-doutrina-cta.handoff.md` — leia antes de começar. Doutrina-fonte: `~/projects/weuker/yesmidia/estudo/03-prompts-e-anotacoes.md:720-747` (captions) e `:654-672` (commentFocus).

---

## Contexto medido (prod, lido em 2026-08-15 — não é estimativa)

Consultas read-only na coleção `speeches` da prod (`https://prompt-factory-pb.readclarito.com`, superuser de `~/.secrets/pb-superuser-prod.env`):

| Medida | Valor | Por que importa |
|---|---|---|
| Total de falas | **2.930** (2.780 ativas) | universo afetado |
| Falas cujo texto contém `?` | **2.219 / 2.930 = 75,7%** | 🔴 hoje **essas legendas saem SEM nenhum CTA** — ver D-2 |
| `emotion_category='fé'` | **520** (a maior categoria) | 🔴 **não existe grupo `fé` em `captionTemplates`** → caem no fallback `conexão emocional` |
| `emotion_category='pega'` | **0** | grupo `pega` é preventivo (o modo existe na UI e gera essa categoria) |
| `cta_type='experiencia'` | **279** | registros legados que **não podem quebrar** |
| `cta_type='opiniao_direta'` | 437 · `pergunta_ab` 33 · `desafio` 4 · vazio **2.177** | o enum só é preenchido em falas geradas por IA |
| `ai_prompts.captions` (prod) | `content == default_content == CAPTIONS_FACTORY` | 🔴 o override **está preenchido** → ver D-1 |
| `ai_prompts.speeches` (prod) | `content == default_content == SPEECHES_FACTORY` | idem |
| Distribuição por emoção | fé 520 · pergunta direta 433 · conexão 410 · vulnerabilidade 396 · nostalgia 375 · curiosidade 335 · romance 325 · sedução leve 136 | dimensiona o impacto por grupo de template |

IDs dos registros `ai_prompts` (são **diferentes por ambiente** — não reaproveite):

| key | prod | staging |
|---|---|---|
| `captions` | `5lnfnjku2sc2a6b` | `tuqmssgmvujp6jo` |
| `speeches` | `wsgob7wdmjii9an` | `hd6mw891f8nznoj` |

Baseline de teste hoje: `node src/lib/__tests__/generateCaption.test.js` → **21 passed, 0 failed**.

---

## Global Constraints

- **Nunca `--wipe` + reimport no PocketBase.** Só `PATCH` in place. Os ids `c_<id>` são compartilhados com o autopost.
- **Nenhuma mudança de schema no PocketBase.** Em particular, o `SelectField` `speeches.cta_type` **continua com os 4 valores** (`pergunta_ab, opiniao_direta, experiencia, desafio`). Remover um valor do campo faria os 279 registros legados falharem em qualquer update futuro, e **adicionar** um valor novo sem migração faz o save da IA voltar 400.
- **`CAPTION_FROM_SPEECH_TEXT` não muda** (segue `true`). Quem decide a hipótese é a PF-10.
- **Não tocar em nenhuma outra PF** (2, 3, 4, 5…). Escopo estrito.
- **Não existe `npm run test` neste repo** (o `package.json` só tem `dev`, `build`, `preview`). A suíte roda arquivo a arquivo com `node`. Os comandos exatos estão em cada tarefa e na §Verificação.
- **Texto emitido é ORIGINAL.** As *regras* da doutrina são copiadas do Weuker de propósito (é o pedido do handoff); as *frases de CTA* dos templates de piso são escritas novas — o repo já proíbe copiar conteúdo de terceiros (`OUTFITS_FACTORY`, `guideSection`: "usar como referência, NUNCA copiar").
- **Todo texto de CTA em espanhol**; comentários de código e commits em pt-BR, como o resto do repo.
- **Nada vai para a prod** (nem deploy, nem PATCH no PB) sem aprovação explícita do Alex, e sempre depois do staging.
- **Um ciclo de deploy = push OU API, nunca os dois.** Staging sobe sozinho no push da `main` (GitHub App); a prod só sobe pelo curl da API.

---

## Decisões (leia antes de executar — elas explicam o porquê de cada tarefa)

**D-1 — A mudança no PB é obrigatória, não opcional.**
`getSystemPrompt('captions', CAPTIONS_FACTORY)` (`api/server.js:832-838`) devolve `promptCacheData.get('captions') ?? factory`. Na prod o `content` do registro **está preenchido** (idêntico ao factory). Logo, **alterar só a constante no código não muda absolutamente nada** — o override do PB continua vencendo. As duas pontas são atualizadas nesta PF-1 e devem ficar **byte a byte idênticas** (há um passo de verificação que compara as duas).
Por correção exigida do parecer, o PATCH (Tasks 6/8.4) envia **`content` e `default_content`** extraídos da **mesma constante** — assim o botão "Restaurar padrão" nunca devolve a doutrina velha.

**D-2 — O CTA passa a ser anexado também quando a fala é pergunta.**
Hoje: `const parts = useFala && /\?/.test(falaText) ? [hook] : [hook, template.cta]` (`promptEngine.js:132`). Como **75,7% das falas contêm `?`**, três em cada quatro legendas de piso saem hoje **sem nenhum pedido de comentário** — a violação mais cara das três, e o handoff não a tinha visto. O motivo original (plano 010) era evitar duas perguntas seguidas; com os CTAs novos, que são **pedido direto sem `?`**, o motivo desaparece. A guarda não é removida, é **condicionada ao CTA**: só suprime quando o CTA *também* for pergunta. Assim o comportamento do plano 010 continua protegido se alguém reintroduzir um CTA interrogativo.

**D-3 — Dois grupos novos de template: `fé` e `pega`.**
`fé` é a **maior** categoria da prod (520) e hoje cai silenciosamente no fallback `conexão emocional`. `pega` é gerada pelo Modo Pega da UI e também não tem grupo. Ficam **9 grupos**. Os índices dos 7 grupos existentes não mudam, então o determinismo por seed é preservado dentro de cada grupo.

**D-4 — `experiencia` sai do enum de GERAÇÃO, não do banco.**
`VALID_CTA_TYPES` e o `enum` do `json_schema` passam a ter 3 valores. O campo no PocketBase continua com 4. Os 279 registros legados seguem legíveis, filtráveis e editáveis; o badge de `experiencia` em `GeneratedPrompts.jsx:262` continua existindo justamente para eles. **A validação só roda na geração** (`validateAndFilterSpeeches` é chamada apenas no caminho de criação de lote — confirmado: `api/server.js:151`, usada só em `generateBatch`), nunca na leitura.

**D-5 — `commentFocus` é opt-in no servidor e ligado por padrão na UI.**
Assinatura nova `generateBatch(qty, category, intensity, existing, pegaMode = false, commentFocus = false)` e `commentFocus = false` no destructuring do body: qualquer chamador antigo (scripts) continua funcionando igual. O toggle da tela nasce **ligado**, porque o objetivo declarado do funil é comentário. Igual ao Weuker, `commentFocus` só se aplica quando `pegaMode` é falso.

**D-6 — Nenhum valor novo de `cta_type`.**
Um `palavra_chave` (o padrão "Comenta 'YO CREO'", que é literalmente o pool de fé) seria a classificação mais fiel, mas exige migração no `SelectField` do PB nos dois ambientes — senão todo save da IA volta 400. Fica registrado como candidato a uma PF futura; **não entra aqui**.

**D-7 — Uma linha de precedência contra o `guideSection`.**
O `guideSection` é concatenado **depois** do system prompt (`api/server.js:368` e `:511`) e vem de `src/lib/competitor-style-guide.json`, que hoje contém, entre os GATILHOS: *"Pergunta que provoca reflexão sobre sentimentos ou experiências pessoais"* e *"Convite para compartilhar uma experiência ou opinião pessoal"* — exatamente o que a doutrina proíbe. Em vez de mexer no JSON (que é regenerado por `deploy/refresh/refresh-style-guide.js` e voltaria), o texto novo termina com uma regra de precedência explícita. Custo zero, sem código.

---

## File Structure

| Arquivo | O que muda | Responsabilidade |
|---|---|---|
| `src/lib/promptEngine.js` | `captionTemplates` reescrito (9 grupos) + export; regra de anexação do CTA em `generateCaption` | motor puro de legenda de piso |
| `src/lib/__tests__/generateCaption.test.js` | 2 asserts reescritos + bloco novo de doutrina | prova executável da doutrina |
| `api/server.js` | `CAPTIONS_FACTORY`, user prompt de captions, `SPEECHES_FACTORY`, `VALID_CTA_TYPES`, enum do `json_schema`, `commentFocusInstruction` | prompts de IA e validação de lote |
| `src/pages/Speeches.jsx` | estado + body do fetch + toggle "Foco em comentários" | expõe `commentFocus` ao operador |
| PocketBase `ai_prompts` (`captions`, `speeches`) | `content` **e** `default_content` — ambos, da mesma constante — via PATCH | override vivo, sem deploy |

Nada é criado; nada é apagado.

---

### Task 1: CTAs de piso conforme a doutrina (9 grupos)

**Files:**
- Modify: `src/lib/promptEngine.js:23-75` (`captionTemplates`)
- Test: `src/lib/__tests__/generateCaption.test.js` (bloco novo no fim, antes do `rmSync`)

**Interfaces:**
- Consumes: nada.
- Produces: `export const captionTemplates` — `Record<string, Array<{hook: string, cta: string}>>` com as chaves `'conexão emocional' | 'curiosidade' | 'romance' | 'sedução leve' | 'vulnerabilidade' | 'nostalgia' | 'pergunta direta' | 'fé' | 'pega'`. A Task 2 depende desse export para o teste e do campo `cta` para a regra de anexação.

- [ ] **Step 1: Escreva o teste que falha**

Acrescente ao fim de `src/lib/__tests__/generateCaption.test.js`, **antes** da linha `rmSync(...)`. O import do topo (linha 33) passa a ser:

```js
const { generateCaption, captionTemplates } = await import(bundle)
```

E o bloco novo:

```js
// ─────────────────────────────────────────────────────────────────────────
// (9) DOUTRINA DE CTA (PF-1) — regras medidas em +62k comentários do Weuker:
// 1 ação por CTA (comentar), baixo esforço, termo de carinho + 👇 + emoji quente.
// Estas asserções rodam sobre TODOS os CTAs do catálogo, não sobre amostras.
// ─────────────────────────────────────────────────────────────────────────
const TERMOS = ['mi amor', 'mi vida', 'mi reina', 'preciosa', 'mi cielo', 'hermosa', 'mi bella']
const QUENTES = ['😘', '❤️', '💋', '😏', '✨', '🥰']
// Multi-ação e resposta longa: as duas coisas que a doutrina proíbe.
const PROIBIDO = /guarda|guardar|comparte|compartir|etiqueta|sigue|síguem|dale like|tu historia|tu experiencia|cuéntame|cuentame/i
// Pedido explícito de comentário (o CTA não pode ser só "emoção da frase").
const PEDE_COMENTARIO = /coment|escríbeme/i

const GRUPOS = Object.keys(captionTemplates)
assert('(9) catálogo tem os 9 grupos esperados',
  GRUPOS.length === 9 &&
  ['conexão emocional', 'curiosidade', 'romance', 'sedução leve', 'vulnerabilidade',
   'nostalgia', 'pergunta direta', 'fé', 'pega'].every(g => GRUPOS.includes(g)))

const TODOS = GRUPOS.flatMap(g => captionTemplates[g].map(t => ({ g, ...t })))

for (const t of TODOS) {
  const id = `${t.g}: "${t.cta}"`
  assert(`(9) 1 ação — sem guardar/compartilhar/etiquetar/seguir — ${id}`, !PROIBIDO.test(t.cta))
  assert(`(9) pede comentário explicitamente — ${id}`, PEDE_COMENTARIO.test(t.cta))
  assert(`(9) tem a seta 👇 — ${id}`, t.cta.includes('👇'))
  assert(`(9) tem 1+ emoji quente — ${id}`, QUENTES.some(e => t.cta.includes(e)))
  assert(`(9) tem termo de carinho — ${id}`, TERMOS.some(x => t.cta.toLowerCase().includes(x)))
  assert(`(9) CTA não é pergunta (senão duplica a pergunta da fala) — ${id}`, !t.cta.includes('?'))
  assert(`(9) CTA cabe em 1 linha — ${id}`, !t.cta.includes('\n'))
  assert(`(9) hook não virou CTA — ${id}`, !PEDE_COMENTARIO.test(t.hook))
}

assert('(9) nenhum CTA repetido no catálogo inteiro',
  new Set(TODOS.map(t => t.cta)).size === TODOS.length)

// Variedade dentro do grupo: dois CTAs do mesmo grupo nunca usam o mesmo termo de
// carinho — é a regra "VARÍA el término de cariño" aplicada ao piso sem IA.
for (const g of GRUPOS) {
  const termos = captionTemplates[g].map(t => TERMOS.find(x => t.cta.toLowerCase().includes(x)))
  assert(`(9) termos de carinho distintos dentro de "${g}"`,
    new Set(termos).size === termos.length && !termos.includes(undefined))
}
```

- [ ] **Step 2: Rode e confirme que falha**

```bash
node src/lib/__tests__/generateCaption.test.js
```
Esperado: falha logo no import (`captionTemplates` não é exportado) ou, se você exportar antes, dezenas de `FAIL: (9) ...` — os CTAs atuais pedem guardar/compartilhar/etiquetar e não têm termo de carinho.

- [ ] **Step 3: Substitua `captionTemplates` inteiro**

Em `src/lib/promptEngine.js`, troque o bloco das linhas 23-75 (de `const captionTemplates = {` até o `}` que fecha) por:

```js
/**
 * PF-1 — doutrina de CTA (medida em +62.000 comentários analisados do material
 * do Weuker, ver docs/plans/PF1-doutrina-cta.handoff.md §3):
 *   • UMA ação por CTA → COMENTAR. Nunca guardar/compartilhar/etiquetar/seguir
 *     no mesmo pedido (pedir várias coisas reduz a ação).
 *   • BAIXO ESFORÇO: a resposta cabe em 1-3 palavras ou 1 emoji.
 *   • Termo de carinho + 👇 + 1-2 emojis quentes, variando dentro do grupo.
 *   • Sem '?' no CTA — 75,7% das falas da prod (2219/2930) já são pergunta;
 *     um CTA interrogativo daria duas perguntas seguidas (motivo do plano 010).
 * As frases são ORIGINAIS: a doutrina é copiada, o texto não.
 * Exportado porque generateCaption.test.js valida o catálogo inteiro.
 */
export const captionTemplates = {
  'conexão emocional': [
    { hook: 'El amor real no se busca… se siente. 🖤', cta: 'Mi amor 😘 escríbeme algo bonito aquí 👇' },
    { hook: 'Hay conexiones que no se explican… solo se viven. ✨', cta: 'Una palabra tuya en los comentarios, mi vida 👇❤️' },
    { hook: 'No todos entienden este sentimiento… pero tú sí. 💫', cta: 'Comenta un ❤️ si me entiendes, mi reina 👇' },
    { hook: 'Cuando el corazón habla, las palabras sobran. 🤍', cta: 'Preciosa ✨ déjame tu comentario aquí 👇' },
    { hook: 'Esto es para ti… sí, para ti que estás leyendo. 🖤', cta: 'Quiero leer tu comentario, mi cielo 👇🥰' },
    { hook: 'Las mejores cosas de la vida no se compran… se sienten. 💭', cta: 'Hermosa 💋 escríbeme una palabra aquí 👇' },
  ],
  'curiosidade': [
    { hook: 'Hay algo que necesito decirte… 👀', cta: 'Comenta SÍ y te cuento, mi amor 👇😏' },
    { hook: 'No todos están listos para escuchar esto… 🔥', cta: 'Mi vida 😘 escríbeme "quiero" aquí 👇' },
    { hook: 'Esto que voy a decirte cambia todo… 💬', cta: 'Mi reina ✨ deja tu comentario aquí 👇' },
    { hook: 'Tengo una pregunta para ti… y quiero la verdad. 👇', cta: 'Preciosa 😏 comenta una palabra y sigo 👇' },
    { hook: 'Prepárate para escuchar algo diferente. 🎯', cta: 'Mi cielo 💋 quiero verte en los comentarios 👇' },
    { hook: 'Solo los que entienden esto van a reaccionar… 🤫', cta: 'Comenta un ❤️ si quieres saber, mi bella 👇' },
  ],
  'romance': [
    { hook: 'El romance no murió… solo cambió de dirección. 🌹', cta: 'Mi amor ❤️ dime una palabra en los comentarios 👇' },
    { hook: 'Esto es lo que una mujer de verdad merece escuchar. 💐', cta: 'Comenta un 💋 si estás de acuerdo, mi vida 👇' },
    { hook: 'Si el amor fuera un lugar… sería aquí, contigo. 🤍', cta: 'Mi reina 🥰 escríbeme aquí abajo 👇' },
    { hook: 'No es un cuento de hadas… es lo que siento de verdad. 🖤', cta: 'Preciosa ✨ dos palabras en los comentarios 👇' },
    { hook: 'Hay palabras que cambian todo cuando vienen del corazón. 💫', cta: 'Hermosa 😘 déjame un comentario aquí 👇' },
    { hook: 'Un hombre que ama de verdad… no se cansa de demostrarlo. 🌙', cta: 'Comenta "sí" si lo sientes, mi bella 👇❤️' },
  ],
  'sedução leve': [
    { hook: 'Hay miradas que dicen más que mil palabras… 🔥', cta: 'Mi amor 😏 comenta un 🔥 si te llegó 👇' },
    { hook: 'Lo prohibido siempre atrae más… 😏', cta: 'Una palabra en los comentarios, mi vida 😏👇' },
    { hook: 'No necesito tocarte para que sientas algo… 🖤', cta: 'Preciosa 💋 escríbeme algo corto aquí 👇' },
    { hook: 'Esto no es para cualquiera… es para ti. 🤫', cta: 'Mi cielo 😘 quiero leer tu comentario 👇' },
    { hook: 'La atracción real no se finge… se siente. 💫', cta: 'Hermosa ✨ deja un comentario aquí 👇' },
  ],
  'vulnerabilidade': [
    { hook: 'Ser fuerte no significa no sentir… 🤍', cta: 'Mi amor 🥰 una palabra tuya en los comentarios 👇' },
    { hook: 'La vulnerabilidad de un hombre real es su mayor fortaleza. 💭', cta: 'Mi reina ❤️ escríbeme algo aquí 👇' },
    { hook: 'No siempre tenemos que estar bien… y eso está bien. 🖤', cta: 'Preciosa 😘 comenta un ❤️ si te pasa 👇' },
    { hook: 'Detrás de cada hombre fuerte hay batallas que nadie vio. ✊', cta: 'Mi cielo ✨ déjame tu comentario aquí 👇' },
    { hook: 'La honestidad emocional es la nueva masculinidad. 💬', cta: 'Comenta "yo también" aquí, mi bella 👇💋' },
  ],
  'nostalgia': [
    { hook: 'Hay recuerdos que duelen bonito… 🌅', cta: 'Mi amor ✨ comenta un emoji aquí 👇' },
    { hook: 'El pasado enseña, el presente duele, el futuro promete. 💭', cta: 'Mi vida 🥰 déjame un comentario cortito 👇' },
    { hook: 'A veces extrañamos lo que nunca tuvimos… 🤍', cta: 'Preciosa ❤️ comenta "yo" si te pasa 👇' },
    { hook: 'Los mejores capítulos aún no están escritos. 📖', cta: 'Hermosa 😘 quiero verte en los comentarios 👇' },
  ],
  'pergunta direta': [
    { hook: 'Necesito tu opinión honesta… 🎯', cta: 'Respóndeme en los comentarios, mi amor 👇❤️' },
    { hook: 'Esto que voy a preguntarte dice mucho de ti… 👀', cta: 'Mi vida 😏 dos palabras en los comentarios 👇' },
    { hook: 'Tu respuesta me va a sorprender… estoy seguro. 💬', cta: 'Mi reina 😘 comenta lo primero que pienses 👇' },
    { hook: 'Una pregunta simple… pero la respuesta lo cambia todo. 🔥', cta: 'Mi cielo ✨ escríbeme tu respuesta aquí 👇' },
    { hook: 'Quiero conocerte mejor… y esto es el primer paso. ✨', cta: 'Hermosa 💋 deja tu comentario aquí 👇' },
  ],
  // 'fé' é a MAIOR categoria da prod (520 falas) e até a PF-1 caía no fallback
  // 'conexão emocional'. A fala de fé já traz CTA de palavra-chave; o CTA daqui
  // reforça a MESMA ação (comentar), nunca uma segunda.
  'fé': [
    { hook: 'Hay días en que solo la fe sostiene. 🙏', cta: 'Comenta AMÉN si crees, mi amor 👇❤️' },
    { hook: 'Dios no llega tarde… llega a tiempo. ✨', cta: 'Mi vida 🥰 escríbeme "yo creo" aquí 👇' },
    { hook: 'Lo que se pide con fe, se recibe con calma. 🤍', cta: 'Mi reina ✨ deja tu AMÉN en los comentarios 👇' },
    { hook: 'Cuando todo falla, la fe queda de pie. 🌅', cta: 'Preciosa ❤️ comenta "gracias, Dios" aquí 👇' },
    { hook: 'Agradecer también es una forma de creer. 🙌', cta: 'Hermosa 😘 una palabra de fe en los comentarios 👇' },
  ],
  // 'pega' é gerada pelo Modo Pega da tela de Falas (emotion_category fixo).
  'pega': [
    { hook: 'Dime la verdad… la madurez enamora más. 😏', cta: 'Mi amor 😏 respóndeme en los comentarios 👇' },
    { hook: 'La experiencia tiene un encanto que la edad no explica. ✨', cta: 'Mi vida 😘 dime una palabra en los comentarios 👇' },
    { hook: 'Un hombre inolvidable no se hace en un día. 🖤', cta: 'Preciosa 💋 comenta lo que sientes, corto 👇' },
    { hook: 'Sé sincera… la mirada dice más que la edad. 🔥', cta: 'Mi cielo ✨ déjame una palabra en los comentarios 👇' },
    { hook: 'Lo que enamora no es la juventud… es la certeza. 💫', cta: 'Comenta un 😏 si te atreves, mi bella 👇' },
  ],
}
```

> ⚠️ **Dois hooks** mudaram junto — `curiosidade` #5 (`'¿Estás lista para escuchar algo diferente? 🎯'`) e `sedução leve` #2 (`'Lo prohibido siempre atrae más… ¿verdad? 😏'`): os dois eram pergunta **dentro do hook**, e como o CTA agora entra sempre (Task 2), a legenda ficaria com duas perguntas. Todos os outros hooks estão **idênticos** ao original — confira com `git diff` que só os CTAs e esses dois hooks mudaram.

- [ ] **Step 4: Rode e confirme que passa**

```bash
node src/lib/__tests__/generateCaption.test.js
```
Esperado: todo o bloco (9) verde (~370 asserts) e **exatamente um vermelho: `FAIL: (6c) fala sem pergunta → mantém o CTA do template`** — ele testava que o CTA do template continha `?`, e os CTAs novos não são pergunta. É esperado; a Task 2 reescreve esse assert. O (6b) segue verde nesta etapa (a regra de anexação só muda na Task 2). Se preferir um passo inteiramente verde, faça as Tasks 1 e 2 no mesmo ciclo.

- [ ] **Step 5: Commit**

```bash
git add src/lib/promptEngine.js src/lib/__tests__/generateCaption.test.js
git commit -m "feat(pf1): CTAs de piso com 1 acao (comentar) e baixo esforco + grupos fe/pega

(6c) segue vermelho ate a Task 2 (regra de anexacao do CTA)."
```

---

### Task 2: O CTA passa a aparecer também quando a fala é pergunta

**Files:**
- Modify: `src/lib/promptEngine.js:127-132` (o cálculo de `parts` em `generateCaption`)
- Test: `src/lib/__tests__/generateCaption.test.js:80-95` (asserts 6b e 6c)

**Interfaces:**
- Consumes: `captionTemplates` da Task 1 (o campo `cta`).
- Produces: `generateCaption(speech, { fromSpeechText })` com a mesma assinatura e o mesmo formato de saída (`hook\n\ncta\n\n.\n.\n.\n<hashtags>`). Nenhum chamador muda (`buildPrompt` em `promptEngine.js:146`, `imageEngine.js:51`).

- [ ] **Step 1: Reescreva os asserts 6b e 6c**

Em `src/lib/__tests__/generateCaption.test.js`, substitua o bloco `(6b)`/`(6c)` (linhas 80-95) por:

```js
// (6b) PF-1: fala que JÁ é pergunta AGORA recebe o CTA — porque o CTA da doutrina
// é pedido direto, sem '?'. 75,7% das falas da prod (2219/2930) caem neste caso e
// até a PF-1 saíam SEM nenhum pedido de comentário. A guarda do plano 010 (não ter
// duas perguntas seguidas) continua valendo, agora condicionada ao CTA.
const jaPergunta = { id: 'q1', speech_code: 'F900', emotion_category: 'romance',
  speech_text: '¿Qué prefieres… una declaración o una acción? Quiero saber tu opinión.' }
const SEP = '\n\n.\n.\n.\n'
const capQ = generateCaption(jaPergunta)
const corpoQ = capQ.split(SEP)[0].split('\n\n')
assert('(6b) fala com pergunta → o CTA de comentário ENTRA', corpoQ.length === 2)
assert('(6b) fala com pergunta → o CTA que entrou pede comentário',
  /coment|escríbeme/i.test(corpoQ[1]))
assert('(6b) nunca dois blocos com pergunta na mesma legenda',
  corpoQ.filter(b => b.includes('?')).length <= 1)
assert('(6b) fala com pergunta → a fala continua presente', capQ.includes(jaPergunta.speech_text))
assert('(6b) fala com pergunta → hashtags preservadas', /#\w+/.test(capQ))

// (6c) fala SEM pergunta (padrão do pool de fé) também mantém o CTA.
const capFe = generateCaption(withText)
const corpoFe = capFe.split(SEP)[0].split('\n\n')
assert('(6c) fala sem pergunta → mantém o CTA do template', corpoFe.length === 2)
assert('(6c) fala sem pergunta → CTA pede comentário', /coment|escríbeme/i.test(corpoFe[1]))

// (6d) a guarda do plano 010 não morreu: injetando um grupo temporário com CTA
// interrogativo, a fala-pergunta volta a suprimir o CTA (é o que impede a legenda
// com duas perguntas seguidas se alguém reintroduzir um CTA em pergunta).
captionTemplates['__guarda010__'] = [
  { hook: 'Hook de teste. ✨', cta: '¿Y tú qué opinas? 👇' },
]
const capGuardaQ = generateCaption({ ...jaPergunta, id: 'g1', speech_code: 'G1', emotion_category: '__guarda010__' })
const capGuardaA = generateCaption({ id: 'g2', speech_code: 'G2', emotion_category: '__guarda010__',
  speech_text: 'Hoy quiero decirte algo simple.' })
delete captionTemplates['__guarda010__']  // devolve o catálogo ao estado real antes do bloco (9)
assert('(6d) guarda 010 viva: CTA interrogativo + fala interrogativa → 1 bloco só',
  capGuardaQ.split(SEP)[0].split('\n\n').length === 1)
assert('(6d) guarda 010 não é cega: CTA interrogativo + fala afirmativa → CTA entra',
  capGuardaA.split(SEP)[0].split('\n\n').length === 2)
```

- [ ] **Step 2: Rode e confirme que falha**

```bash
node src/lib/__tests__/generateCaption.test.js
```
Esperado: `FAIL: (6b) fala com pergunta → o CTA de comentário ENTRA` (hoje `corpoQ.length === 1`).

- [ ] **Step 3: Ajuste a regra de anexação**

Em `src/lib/promptEngine.js`, substitua o comentário + a linha 132:

```js
  // O CTA em pergunta do template só entra quando a fala AINDA NÃO tem pergunta.
  // Medido no catálogo de prod: 96% das falas antigas (2174/2260) já são perguntas
  // — somar o CTA nelas dava legenda com duas perguntas seguidas. Já o pool de fé
  // do Weuker é afirmação + CTA de palavra-chave (só 3/520 têm '?'), e aí a
  // pergunta direta é justamente o que o padrão vencedor pede.
  const parts = useFala && /\?/.test(falaText) ? [hook] : [hook, template.cta]
```

por:

```js
  // PF-1: a supressão do CTA agora depende do CTA, não só da fala.
  // O plano 010 tirava o CTA de toda fala com '?' para não ter duas perguntas
  // seguidas — mas 75,7% das falas da prod (2219/2930) têm '?', então três em cada
  // quatro legendas saíam SEM nenhum pedido de comentário, contra a doutrina
  // ("el CTA es lo más importante de la legenda"). Os CTAs da doutrina são pedido
  // direto, sem '?', então entram sempre. A guarda do 010 fica de pé para o caso
  // de alguém reintroduzir um CTA interrogativo.
  const ctaIsQuestion = /\?/.test(template.cta)
  const parts = useFala && ctaIsQuestion && /\?/.test(falaText) ? [hook] : [hook, template.cta]
```

- [ ] **Step 4: Rode e confirme que passa**

```bash
node src/lib/__tests__/generateCaption.test.js
```
Esperado: `0 failed`.

- [ ] **Step 5: Rode a suíte inteira (nada mais pode ter mexido)**

```bash
for f in src/lib/__tests__/*.test.js; do echo "== $f"; node "$f" | tail -2; done
npm run build
```
Esperado: `0 failed` em todos os 9 arquivos e build verde. `imageEngine.test.js` usa um `mockGenerateCaption` próprio (`imageEngine.test.js:97`) e `exportUtils.test.js` usa legendas literais — nenhum dos dois deve se mover.

- [ ] **Step 6: Inspeção humana de 12 legendas reais (não é assert, é olho)**

```bash
node -e '
const {execFileSync}=require("node:child_process");const os=require("node:os"),fs=require("node:fs"),p=require("node:path");
const d=fs.mkdtempSync(p.join(os.tmpdir(),"pf1-"));const b=p.join(d,"pe.mjs");
execFileSync("node_modules/.bin/esbuild",["src/lib/promptEngine.js","--bundle","--format=esm","--platform=node","--outfile="+b,
  "--define:import.meta.env={\"VITE_PB_URL\":\"http://localhost:8090\"}"]);
import(b).then(({generateCaption})=>{
  const amostra=[
    ["fé","Le pido a Dios que el perdón sincero abre las puertas a la felicidad."],
    ["romance","¿Qué prefieres… una declaración o una acción?"],
    ["pergunta direta","¿Cuál fue la última vez que alguien te sorprendió?"],
    ["sedução leve","No hace falta tocarte para que lo sientas."],
  ];
  amostra.forEach(([cat,txt],i)=>{
    console.log("\n--- "+cat+" ---\n"+generateCaption({id:"s"+i,speech_code:"X"+i,emotion_category:cat,speech_text:txt}));
  });
});'
```
Confira à mão: cada legenda tem **um** pedido de comentário, o CTA não repete a fala, e a legenda não ficou com duas perguntas.

- [ ] **Step 7: Commit**

```bash
git add src/lib/promptEngine.js src/lib/__tests__/generateCaption.test.js
git commit -m "fix(pf1): legenda de fala-pergunta volta a ter CTA de comentario (75,7% do catalogo)"
```

---

### Task 3: `CAPTIONS_FACTORY` + user prompt de captions

**Files:**
- Modify: `api/server.js:449-457` (`CAPTIONS_FACTORY`)
- Modify: `api/server.js:512` (o `content` do user prompt de `/api/generate-captions`)
- Test: verificação manual (não há teste automatizado de `server.js` no repo — ver §Riscos, R-5)

**Interfaces:**
- Consumes: nada.
- Produces: a string `CAPTIONS_FACTORY`, que a Task 6 copia **byte a byte** para `ai_prompts.captions.content` **e** `ai_prompts.captions.default_content`.

- [ ] **Step 1: Substitua a constante**

Troque as linhas 449-457 por:

```js
const CAPTIONS_FACTORY = `Eres un experto en copywriting para Instagram Reels. Creas legendas/captions en español para Reels de un hombre maduro (44 años, silver fox) dirigido a mujeres 40+.

OBJETIVO PRINCIPAL: MAXIMIZAR COMENTARIOS. El CTA es lo más importante de la legenda.

ESTILO DEL CTA (OBLIGATORIO): íntimo, cálido y DIRECTO, como hablándole a UNA sola mujer al oído. Pide EXPLÍCITAMENTE que deje un comentario, con tono cariñoso/parasocial.
- Usa un término de cariño en CADA CTA, variándolo: "mi amor", "mi vida", "mi reina", "preciosa", "mi cielo", "hermosa", "mi bella"
- Pide DIRECTAMENTE comentar, variando las palabras: "deja tu comentario aquí", "comenta algo bonito aquí", "quiero leer tu comentario", "quiero verte en los comentarios", "escríbeme algo aquí", "déjame un comentario"
- SIEMPRE incluye la flecha 👇 y 1-2 emojis cálidos/coquetos (😘 ❤️ 💋 😏 ✨ 🥰)
- Formato exacto que quiero (NO copies estos ejemplos: crea CTAs NUEVOS variando término de cariño, palabras y emojis):
  • "Mi amor 😘 deja tu comentario aquí 👇❤️"
  • "Quiero leer tu comentario, mi amor 😏👇"
  • "Déjame un comentario, mi amor 😘✨"

REGLAS:
- Hook emocional: máximo 1 línea, debe atrapar en 1 segundo, incluir emoji
- CTA: UNA SOLA acción → COMENTAR. NUNCA pidas guardar/compartir/seguir al mismo tiempo (pedir varias cosas reduce la acción)
- El CTA debe ser de BAJO ESFUERZO: la mujer debe poder responder en 1 a 3 palabras o 1 emoji
- VARÍA el término de cariño, las palabras y los emojis en cada CTA para que NO se repitan entre sí (mismo gatillo, distinta redacción)
- PROHIBIDO: "cuéntame tu historia", "comparte tu experiencia" o cualquier respuesta larga (MATAN los comentarios)
- Hashtags: 5-8 hashtags relevantes separados por espacio
- Tono: íntimo, cálido, coqueto, auténtico
- La legenda debe COMPLEMENTAR la frase del video, NO repetirla

PRECEDENCIA: si algo en la sección "PADRÕES DO CONCORRENTE" de abajo contradice estas reglas — por ejemplo, sugerir preguntas de reflexión larga o invitar a compartir una experiencia personal — IGNÓRALO. Las reglas de arriba mandan.`
```

> A cláusula PRECEDENCIA existe por causa do D-7: `guideSection` é concatenado depois disto e traz gatilhos que pedem experiência/reflexão longa.

- [ ] **Step 2: Atualize o user prompt**

Na linha 512, o `content` do `role: 'user'` hoje termina em `{"hook":"frase gancho con emoji","cta":"CTA o pregunta con emoji","hashtags":"..."}`. Substitua a string inteira por:

```js
        { role: 'user', content: `Genera una legenda de Instagram única para cada uno de estos Reels. Cada CTA debe pedir DIRECTAMENTE un comentario con tono íntimo: término de cariño (mi amor / mi vida / preciosa...) + pedido de comentar + 👇. VARÍA el término de cariño, las palabras y los emojis para que no se repitan entre sí:\n\n${speechList}${schemaHint}\n\nResponde con un objeto JSON { "captions": [...] } con campos separados:\n{"hook":"frase gancho con emoji","cta":"CTA íntimo que pide comentar, con término de cariño + 👇 + emoji","hashtags":"#tag1 #tag2 #tag3 #tag4 #tag5"}` }
```

E, algumas linhas acima, atualize o `schemaHint` (linha 472) para casar com isso:

```js
      : `\nRESPONDA APENAS COM JSON VÁLIDO NO SEGUINTE FORMATO (sem texto extra, sem markdown):\n{"captions":[{"hook":"frase gancho com emoji","cta":"CTA íntimo que pede comentar, com termo de carinho + 👇 + emoji","hashtags":"#tag1 #tag2 #tag3"}]}\n`
```

- [ ] **Step 3: Verifique que o servidor sobe e o texto está lá**

```bash
node --check api/server.js
node -e "const s=require('fs').readFileSync('api/server.js','utf8');
  const ok=['UNA SOLA acción → COMENTAR','BAJO ESFUERZO','PROHIBIDO','PRECEDENCIA'].every(x=>s.includes(x));
  console.log('CAPTIONS_FACTORY doutrina presente:', ok); process.exit(ok?0:1)"
```
Esperado: `true` e exit 0.

- [ ] **Step 4: Commit**

```bash
git add api/server.js
git commit -m "feat(pf1): CAPTIONS_FACTORY passa a exigir 1 acao (comentar) e baixo esforco"
```

---

### Task 4: Aposentar `cta_type='experiencia'` na geração

**Files:**
- Modify: `api/server.js:145` (`VALID_CTA_TYPES`)
- Modify: `api/server.js:288-296` (bloco `CALL TO ACTION EMBUTIDO` do `SPEECHES_FACTORY`)
- Modify: `api/server.js:347` (`enum` do `json_schema` de `speeches_batch`)

**Interfaces:**
- Consumes: nada.
- Produces: `VALID_CTA_TYPES = ['pergunta_ab', 'opiniao_direta', 'desafio']`, usado por `validateAndFilterSpeeches` (`api/server.js:156`) e espelhado no `json_schema`.

- [ ] **Step 1: Reduza o enum**

Linha 145:

```js
// Validação pós-parse para json_object fallback (MODEL-04)
// PF-1: 'experiencia' saiu — instruía o formato que a doutrina proíbe ("¿Alguna vez
// sentiste...?" pede resposta longa e MATA comentário). O valor CONTINUA no SelectField
// do PocketBase: 279 registros legados o usam e precisam seguir válidos. Isto aqui só
// governa o que a IA pode GERAR.
const VALID_CTA_TYPES = ['pergunta_ab', 'opiniao_direta', 'desafio']
```

Linha 347 (dentro do `json_schema`), troque o enum literal por referência à constante — assim as duas listas não podem divergir de novo:

```js
                    cta_type: { type: 'string', enum: VALID_CTA_TYPES },
```

- [ ] **Step 2: Reescreva o bloco de CTA do `SPEECHES_FACTORY`**

Substitua as linhas 288-296 (de `CALL TO ACTION EMBUTIDO (campo cta_type):` até o fim da constante) por:

```js
CALL TO ACTION EMBUTIDO (campo cta_type):
Cada frase debe tener un CTA embutido de forma natural en el propio contenido de la frase.
Clasifica en una de las categorías abajo y retorna en el campo cta_type:
- pergunta_ab: frase que termina en pregunta A o B ("¿Prefieres X o Y?")
- opiniao_direta: invitación directa a comentar opinión ("Dime qué piensas" / "Dime una palabra")
- desafio: reto gentil al espectador — usar con peso MENOR (máximo 20% de las frases del lote)

BAJO ESFUERZO (OBLIGATORIO): la respuesta esperada debe caber en 1 a 3 palabras o 1 emoji.
PROHIBIDO pedir historias largas, reflexiones profundas, "cuéntame tu experiencia" o
"¿alguna vez sentiste...?" — eso MATA los comentarios.
La ÚNICA acción que puedes pedir es COMENTAR: nunca pidas like, guardar, compartir ni seguir.

PRECEDENCIA: si algo en la sección "PADRÕES DO CONCORRENTE" de abajo contradice estas reglas
— por ejemplo, invitar a compartir una experiencia personal o una reflexión larga — IGNÓRALO.`
```

> ⚠️ A linha antiga *"NUNCA uses CTAs explícitos tipo 'comenta abajo'…"* **sai**: ela proibia exatamente o que a doutrina manda fazer (pedido explícito de comentário). O que se quer proibir — like/guardar/compartilhar/seguir — está preservado na frase nova.

- [ ] **Step 3: Verifique**

```bash
node --check api/server.js
node -e "const s=require('fs').readFileSync('api/server.js','utf8');
  const ok = !/enum: \[.*experiencia/.test(s) && s.includes(\"VALID_CTA_TYPES = ['pergunta_ab', 'opiniao_direta', 'desafio']\");
  console.log('enum reduzido:', ok); process.exit(ok?0:1)"
grep -n "experiencia" api/server.js
```
Esperado: `true`; o `grep` **não** deve retornar nada em `api/server.js`. (Ele ainda aparece — de propósito — em `src/pages/GeneratedPrompts.jsx:262`, que só pinta o badge dos legados, e em `scripts/import-faith-speeches.py`, que é histórico de importação já executado. **Não mexa em nenhum dos dois.**)

- [ ] **Step 4: Commit**

```bash
git add api/server.js
git commit -m "feat(pf1): aposenta cta_type=experiencia na geracao (banco e UI dos legados intactos)"
```

---

### Task 5: Modo "Foco em comentários" (`commentFocus`)

**Files:**
- Modify: `api/server.js:299` (assinatura de `generateBatch`), `:315-317` (vizinhança do `pegaInstruction`), `:324` (montagem do `userPrompt`), `:404` (destructuring do body), `:424` (chamada)
- Modify: `src/pages/Speeches.jsx:38` (estado), `:71` (body do fetch), `:408-421` (toggle)

**Interfaces:**
- Consumes: nada das tarefas anteriores.
- Produces: `POST /api/generate-speeches` aceita `commentFocus?: boolean` (default `false`). `generateBatch(qty, category, intensity, existingSpeeches, pegaMode = false, commentFocus = false)`.

- [ ] **Step 1: Adicione o bloco de instrução no servidor**

Assinatura (linha 299):

```js
async function generateBatch(qty, category, intensity, existingSpeeches, pegaMode = false, commentFocus = false) {
```

Logo **depois** do `const pegaInstruction = ...` (que termina na linha 317), acrescente:

```js
  // PF-1 / MODO FOCO EN COMENTARIOS — o bloco de maior retorno medido no material
  // do Weuker. Mutuamente exclusivo com pegaMode (igual ao original dele): o Pega
  // já força pergunta + emotion_category='pega', somar os dois briga por formato.
  const commentFocusInstruction = commentFocus && !pegaMode
    ? `\n\n🎯 MODO FOCO EN COMENTARIOS (PRIORIDAD MÁXIMA):\nEl objetivo #1 de CADA frase es PROVOCAR UN COMENTARIO. La frase debe TERMINAR con un GATILLO de respuesta de BAJO ESFUERZO que la mujer pueda responder en 1 segundo, SIN pensar.\n\nFORMATOS DE GATILLO (varía entre ellos, NUNCA repitas siempre el mismo):\n1. Encuesta binaria: "¿Café o vino?" / "¿Playa o montaña?" / "¿De día o de noche?" → respuesta de 1 palabra\n2. Completar la frase: "El amor a los 40 es ____" / "Un hombre de verdad nunca ____" → ella completa\n3. Una palabra / emoji: "Comenta SÍ si me entiendes" / "Déjame un 🖤 si estás de acuerdo"\n4. Identidad fácil: "¿Desde qué ciudad me ves?" / "¿De qué país eres?"\n5. Elección A o B: "¿Eres del team A o del team B? Dímelo"\n6. Sí/no directo y personal: "¿Estás sola esta noche?" / "¿Me darías una oportunidad?"\n\nREGLAS DEL GATILLO (OBLIGATORIAS):\n- La respuesta esperada debe ser de 1 a 3 palabras MÁXIMO (cuanto menos esfuerzo, MÁS comentarios)\n- PROHIBIDO pedir historias largas, reflexiones profundas o "cuéntame tu experiencia" (eso MATA los comentarios)\n- El gatillo debe sonar 100% natural dicho en voz alta a cámara, nunca forzado\n- En este modo, "engagement_goal" SIEMPRE debe ser "comentário"`
    : ''
```

Montagem do `userPrompt` (linha 324) — insira `${commentFocusInstruction}` **antes** de `${pegaInstruction}`, como no original do Weuker:

```js
  const userPrompt = `Genera exactamente ${qty} frases nuevas y únicas.${categoryInstruction}${intensityInstruction}${commentFocusInstruction}${pegaInstruction}${existingList}${jsonObjectHint}
```

- [ ] **Step 2: Passe o parâmetro pela rota**

Linha 404:

```js
    const { quantity = 10, category, intensity, existingSpeeches = [], pegaMode = false, commentFocus = false } = req.body
```

Linha 424:

```js
      const result = await generateBatch(batchQty, category, intensity, combined, pegaMode, commentFocus)
```

- [ ] **Step 3: Ligue o toggle na tela de Falas**

`src/pages/Speeches.jsx` linha 38 — acrescente **abaixo** de `pegaMode`:

```jsx
  const [pegaMode, setPegaMode] = useState(false)
  // PF-1: nasce LIGADO — o objetivo declarado do funil é comentário.
  const [commentFocus, setCommentFocus] = useState(true)
```

Linha 71, no body do fetch:

```jsx
          existingSpeeches: existingTexts.slice(-100),
          pegaMode,
          commentFocus,
```

E, logo **depois** do bloco do Modo Pega (o `</div>` que fecha na linha 420 e o `<p>` da 421), acrescente o toggle novo:

```jsx
              <div className="flex items-center justify-between p-3 bg-dark-900 rounded-lg">
                <div>
                  <p className="text-sm font-medium">Foco em comentários</p>
                  <p className="text-xs text-gray-400">Gatilho de baixo esforço: resposta em 1-3 palavras ou 1 emoji</p>
                </div>
                <button
                  onClick={() => setCommentFocus(v => !v)}
                  className={`w-11 h-6 rounded-full transition-colors ${commentFocus ? 'bg-brand-primary' : 'bg-dark-600'}`}
                >
                  <span className={`block w-5 h-5 bg-white rounded-full transition-transform mx-0.5 ${commentFocus ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
              {commentFocus && pegaMode && (
                <p className="text-xs text-gray-500">Modo Pega ativo — o foco em comentários fica em espera (os dois brigam por formato).</p>
              )}
```

- [ ] **Step 4: Verifique**

```bash
node --check api/server.js
npm run build
node -e "const s=require('fs').readFileSync('api/server.js','utf8');
  const ok = s.includes('commentFocus && !pegaMode') && s.includes('\${commentFocusInstruction}\${pegaInstruction}');
  console.log('commentFocus ligado no userPrompt:', ok); process.exit(ok?0:1)"
```
Esperado: build verde e `true`.

- [ ] **Step 5: Commit**

```bash
git add api/server.js src/pages/Speeches.jsx
git commit -m "feat(pf1): modo foco em comentarios na geracao de falas (gatilho de baixo esforco)"
```

---

### Task 6: Aplicar a doutrina no PocketBase de **staging** (sem deploy)

**Files:** nenhum arquivo do repo. Só dados no PB de staging.

**Interfaces:**
- Consumes: o texto exato de `CAPTIONS_FACTORY` (Task 3) e de `SPEECHES_FACTORY` (Task 4).
- Produces: `content` **e** `default_content` de `ai_prompts.captions` e `ai_prompts.speeches` de staging iguais às constantes (ambos extraídos da mesma constante — correção exigida do parecer).

> **Por que existe:** D-1. Sem isto, o deploy do código **não muda nada** — o override do PB vence. E este passo, sozinho, já entrega a correção §2.1 do handoff sem subir código.

- [ ] **Step 1: Fotografe o estado atual (rollback)**

```bash
mkdir -p docs/plans/pf1-rollback
for k in captions speeches; do
  curl -s -A 'pf-plan/1.0' \
    "https://staging-prompt-factory-pb.readclarito.com/api/collections/ai_prompts/records?filter=(key='$k')" \
    -o docs/plans/pf1-rollback/staging-$k.before.json
done
grep -c . docs/plans/pf1-rollback/staging-*.json
```

- [ ] **Step 2: Aplique pela UI do app (caminho preferido — sem superuser)**

Entre em `https://staging-prompt-factory.readclarito.com/prompt-factory/ai-prompts` com a conta **admin** do Alex (a tela "Prompts IA" é `adminOnly`). Cole o texto novo em **System Prompt — Legendas** e em **System Prompt — Falas** e salve cada um. **Se a tela permitir editar o texto de "Restaurar padrão" (`default_content`), cole o MESMO texto lá** — os dois campos precisam ficar idênticos (correção exigida do parecer).

Alternativa por API (se a UI não estiver acessível) — `PATCH` in place, nunca delete/recreate:

```bash
set -a; . ~/.secrets/pb-superuser-staging.env; set +a
PB=https://staging-prompt-factory-pb.readclarito.com
TOK=$(curl -s -A 'pf-plan/1.0' -H 'Content-Type: application/json' -X POST \
  "$PB/api/collections/_superusers/auth-with-password" \
  -d "{\"identity\":\"$PB_SUPERUSER_EMAIL\",\"password\":\"$PB_SUPERUSER_PASSWORD\"}" \
  | python3 -c 'import json,sys;print(json.load(sys.stdin)["token"])')
# o texto vem do próprio código, para não haver divergência de digitação:
python3 - "$PB" "$TOK" <<'PY'
import json,re,subprocess,sys
pb,tok=sys.argv[1],sys.argv[2]
src=open('api/server.js',encoding='utf-8').read()
def const(name):
    m=re.search(r'const %s = `(.*?)`\n'%name, src, re.S)
    return m.group(1)
for key,rid,name in [('captions','tuqmssgmvujp6jo','CAPTIONS_FACTORY'),
                     ('speeches','hd6mw891f8nznoj','SPEECHES_FACTORY')]:
    # Correção exigida do parecer: os DOIS campos vêm da mesma constante —
    # 'default_content' alimenta o botão "Restaurar padrão" e não pode divergir.
    body=json.dumps({'content':const(name),'default_content':const(name)}).encode()
    out=subprocess.run(['curl','-s','-A','pf-plan/1.0','-X','PATCH',
        '-H','Content-Type: application/json','-H','Authorization: '+tok,
        f'{pb}/api/collections/ai_prompts/records/{rid}','--data-binary','@-'],
        input=body,capture_output=True)
    print(key,'->',json.loads(out.stdout)['key'],'ok')
PY
```

> ⚠️ **`User-Agent` é obrigatório** em toda chamada ao PB público — o WAF do Cloudflare devolve 403 para UAs default de biblioteca (`Python-urllib`). Use sempre `-A`.
> ⚠️ **Não use `POST`** nesses registros (cria duplicata e o índice único de `key` quebra o cache do Express).
> ℹ️ `default_content` **não é lido pelo Express** (`refreshPromptCache` só olha `content`) — ele só alimenta o `placeholder` da tela e o botão "Restaurar padrão". **Correção exigida do parecer: enviar os DOIS campos no mesmo PATCH, extraídos da mesma constante, e comparar os dois byte a byte no Step 3.** Se o `default_content` ficar para trás, "Restaurar padrão" devolve a doutrina velha depois do deploy.

- [ ] **Step 3: Prove que o texto entrou e bate com o código**

```bash
python3 - <<'PY'
import json,re,urllib.request
src=open('api/server.js',encoding='utf-8').read()
def const(name):
    return re.search(r'const %s = `(.*?)`\n'%name, src, re.S).group(1)
def fetch(rid):
    req=urllib.request.Request(
      f'https://staging-prompt-factory-pb.readclarito.com/api/collections/ai_prompts/records/{rid}',
      headers={'User-Agent':'pf-plan/1.0'})
    return json.load(urllib.request.urlopen(req))
for rid,name in [('tuqmssgmvujp6jo','CAPTIONS_FACTORY'),
                 ('hd6mw891f8nznoj','SPEECHES_FACTORY')]:
    rec=fetch(rid); code=const(name)
    # Correção exigida do parecer: compara AMBOS os campos byte a byte com a
    # mesma constante que originou o PATCH do Step 2.
    ok = rec['content'] == code and rec['default_content'] == code
    print(rid, 'content == código:', rec['content'] == code,
          '| default_content == código:', rec['default_content'] == code)
    if not ok: raise SystemExit(1)
cap=fetch('tuqmssgmvujp6jo')
print('doutrina presente em captions:', all(x in cap['content'] for x in
  ['UNA SOLA acción → COMENTAR','BAJO ESFUERZO','PROHIBIDO','PRECEDENCIA']))
PY
```
Esperado: `True` para `content` **e** para `default_content` dos dois registros, e exit 0. (Rode **depois** da Task 3 estar commitada; antes disso o texto do código ainda é o antigo.)

---

### Task 7: Deploy do staging + validação ponta a ponta

**Files:** nenhum. É operação.

- [ ] **Step 1: Suba o código para o staging**

```bash
git push origin main
```
O staging **deploya sozinho** (GitHub App). **NÃO** dispare o curl da API no mesmo ciclo — push + API no mesmo commit já derrubou o app para 503 (armadilha registrada no `CLAUDE.md`).

- [ ] **Step 2: Confirme que o deploy do push rodou (não presuma)**

```bash
ssh alex@druska "docker exec coolify-db psql -U coolify -tAc \"SELECT deployment_uuid,is_webhook,is_api,substring(commit,1,8),status,created_at FROM application_deployment_queues d JOIN applications a ON a.id::varchar=d.application_id WHERE a.uuid='nlcuerhphhsx5colix4qteam' ORDER BY created_at DESC LIMIT 3\""
```
Esperado: uma linha `is_webhook=t` com o commit que você acabou de pushar e `status=finished`. Se o build falhar por flakiness, **pushe um commit novo** (`git commit --allow-empty`) em vez de chamar a API.

- [ ] **Step 3: Prove por conteúdo (hash local não serve)**

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://staging-prompt-factory.readclarito.com/prompt-factory/
BUNDLE=$(curl -s https://staging-prompt-factory.readclarito.com/prompt-factory/ | grep -o 'assets/index-[^"]*\.js' | head -1)
curl -s "https://staging-prompt-factory.readclarito.com/prompt-factory/$BUNDLE" | grep -c 'Foco em comentários'
curl -s https://staging-prompt-factory.readclarito.com/api/health
```
Esperado: `200`, contagem ≥ 1 (o toggle novo está no bundle servido) e health OK.

- [ ] **Step 4: Gere legendas de verdade pela API do staging**

Use uma conta `users` real (não superuser) — as rotas exigem JWT de `users` (`requireAuth`, `api/server.js:122`):

```bash
set -a; . ~/.secrets/pb-imagestudio-testuser.env 2>/dev/null; set +a
PB=https://staging-prompt-factory-pb.readclarito.com
TOK=$(curl -s -A 'pf-plan/1.0' -H 'Content-Type: application/json' -X POST \
  "$PB/api/collections/users/auth-with-password" \
  -d "{\"identity\":\"$PB_USER_EMAIL\",\"password\":\"$PB_USER_PASSWORD\"}" \
  | python3 -c 'import json,sys;print(json.load(sys.stdin)["token"])')
curl -s -X POST https://staging-prompt-factory.readclarito.com/api/generate-captions \
  -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json' \
  -d '{"speeches":[
    {"speech_text":"Le pido a Dios que el perdón sincero abre las puertas a la felicidad.","emotion_category":"fé"},
    {"speech_text":"¿Qué prefieres… una declaración o una acción?","emotion_category":"romance"},
    {"speech_text":"No hace falta tocarte para que lo sientas.","emotion_category":"sedução leve"}]}' \
  | python3 -m json.tool
```

**Critério de aceite (leia os 3 CTAs):**
- cada CTA pede **só** comentar — nenhum "guarda", "comparte", "etiqueta", "sigue";
- cada CTA tem termo de carinho + 👇 + 1-2 emojis quentes;
- nenhum CTA pede história/experiência/resposta longa;
- os 3 CTAs **não se repetem** entre si.

**O modelo PODE falhar as regras mesmo com o prompt correto** (correção exigida do parecer) — o critério de aceite não é garantido pelo texto do prompt. Se algum critério falhar, ajuste `content` **e** `default_content` no PB (mesma constante, como na Task 6) e repita — leva 60s para o cache do Express expirar (`PROMPT_CACHE_TTL_MS`). **Ajustar o override até o critério ficar verde é requisito do aceite ANTES de promover (Task 8): não promova com critério vermelho.**

- [ ] **Step 5: Gere falas com `commentFocus` ligado**

```bash
curl -s -X POST https://staging-prompt-factory.readclarito.com/api/generate-speeches \
  -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json' \
  -d '{"quantity":6,"commentFocus":true,"existingSpeeches":[]}' | python3 -m json.tool
```
**Critério de aceite:** 6 falas voltam (nenhuma foi descartada pelo filtro), nenhum `cta_type` é `experiencia`, e cada fala termina em gatilho respondível em 1-3 palavras. Mesma regra do Step 4 (correção exigida do parecer): o modelo pode falhar o formato mesmo com o prompt correto — ajuste o override e repita; critério verde é requisito antes de promover.

⚠️ Se **menos de 6** voltarem, o modelo emitiu `experiencia` e o filtro derrubou (só acontece no caminho `json_object`, com provider sem structured output). Ver R-3.

- [ ] **Step 6: Salve uma fala pela UI de staging**

Abra `/prompt-factory/falas`, gere um lote pequeno com o toggle novo ligado e **salve**. Confirma que o PocketBase aceita os `cta_type` gerados (nenhum 400 de `validation_invalid_value`) — é a prova de que não introduzimos valor fora do `SelectField`.

- [ ] **Step 7: Gere um lote no Bulk e olhe 5 legendas**

Em `/prompt-factory/bulk`, gere um lote de vídeo. Abra 5 prompts na fila e confirme: **toda** legenda tem um bloco de CTA (inclusive as de fala-pergunta, que antes saíam sem nenhum) e nenhuma tem duas perguntas seguidas.

---

### Task 8: Promoção para produção (**só depois do OK explícito do Alex**)

**Files:** nenhum. É operação.

- [ ] **Step 1: Peça o OK do Alex** com o resultado das Tasks 7.4–7.7 colado. Peça **só com o critério de aceite verde**: se o modelo falhou regras mesmo com o prompt correto, o override já deve ter sido ajustado e revalidado (correção exigida do parecer) — não promova com critério vermelho.

- [ ] **Step 2: Fotografe o estado da prod (rollback)**

```bash
for k in captions speeches; do
  curl -s -A 'pf-plan/1.0' \
    "https://prompt-factory-pb.readclarito.com/api/collections/ai_prompts/records?filter=(key='$k')" \
    -o docs/plans/pf1-rollback/prod-$k.before.json
done
ssh contabo "docker exec coolify-db psql -U coolify -tAc \"SELECT substring(commit,1,8),status,created_at FROM application_deployment_queues d JOIN applications a ON a.id::varchar=d.application_id WHERE a.uuid='marv90lu59ix8894wbjzqaqe' ORDER BY created_at DESC LIMIT 3\""
```
Guarde o commit atual da prod — é o alvo de rollback do código.

- [ ] **Step 3: Deploy da prod (API, um único disparo)**

```bash
curl -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-contabo.token)" \
  "https://coolify.readclarito.com/api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe"
```
Acompanhe até `finished` na mesma query do Step 2. Confirme por conteúdo:

```bash
BUNDLE=$(curl -s https://prompt-factory.readclarito.com/prompt-factory/ | grep -o 'assets/index-[^"]*\.js' | head -1)
curl -s "https://prompt-factory.readclarito.com/prompt-factory/$BUNDLE" | grep -c 'Foco em comentários'
```

- [ ] **Step 4: Aplique os dois prompts no PB de prod**

Mesmo procedimento da Task 6, trocando o host por `https://prompt-factory-pb.readclarito.com`, o env por `~/.secrets/pb-superuser-prod.env` e os ids por `5lnfnjku2sc2a6b` (captions) / `wsgob7wdmjii9an` (speeches). **O PATCH envia `content` e `default_content` da mesma constante e o pós-check compara ambos byte a byte, exatamente como na Task 6.** Preferir a UI `/prompt-factory/ai-prompts` da prod.

- [ ] **Step 5: Repita as validações 7.4 e 7.5 contra a prod** e cole o resultado no handoff de volta.

- [ ] **Step 6: Atualize `docs/plans/HANDOFF.md`** com o que subiu, os números medidos e o rollback.

---

## Ordem de execução (resumo)

| Fase | O quê | Ambiente | Reversível em |
|---|---|---|---|
| **A** | Tasks 1-5 (código + testes), commits atômicos | local | `git revert` |
| **B** | Task 6 — PATCH `ai_prompts` (`content` + `default_content`) no **staging** | staging (PB) | 1 clique ("Restaurar padrão") ou PATCH do `.before.json` |
| **C** | Task 7 — push → deploy automático + validação ponta a ponta | staging (app) | redeploy do commit anterior |
| **D** | Task 8 — deploy da prod + PATCH `ai_prompts` da prod (`content` + `default_content`) | prod | `git_commit_sha=<sha anterior>` + redeploy; PB volta pelo `.before.json` |

**PB-only vs código:**
- **Só PB, sem deploy:** o system prompt de captions e o de falas (Task 6/8.4). É o único pedaço que muda o comportamento da IA **sem** subir código, e o único com rollback instantâneo.
- **Só código, exige deploy:** os CTAs de piso, a regra de anexação, o enum de `cta_type`, o `commentFocus` e o toggle da UI.

---

## Testes afetados / adicionados

| Arquivo | Situação |
|---|---|
| `src/lib/__tests__/generateCaption.test.js` | **Modificado.** Asserts (6b) e (6c) reescritos (a semântica que testavam mudou por decisão D-2), (6d) novo, bloco (9) novo com ~370 asserts sobre o catálogo inteiro. Baseline 21 → ~400. |
| `src/lib/__tests__/imageEngine.test.js` (242) | **Não deve mudar.** Usa `mockGenerateCaption` próprio (linha 97). Se mover, algo saiu do lugar. |
| `src/lib/__tests__/exportUtils.test.js`, `exportVideos.test.js` | **Não devem mudar.** Usam legendas literais. |
| `formality.test.js`, `promptEngine.falaPool.test.js`, `promptEngine.speechLayers.test.js`, `userGuards.test.js`, `pbFieldErrors.test.js` | **Não devem mudar.** Nenhum toca legenda ou CTA. |
| `api/server.js` | **Sem cobertura automatizada** — o repo não tem teste de servidor. Coberto pelas checagens estáticas das Tasks 3-5 e pela validação viva da Task 7 (R-5). |

Comando da suíte (não existe `npm run test` — ver Global Constraints):

```bash
for f in src/lib/__tests__/*.test.js; do echo "== $f"; node "$f" | tail -2; done
npm run build
```

---

## Riscos

**R-1 — Impressão digital compartilhada com o Weuker.** O system prompt é copiado quase literal (é o pedido do handoff) e inclui os exemplos de CTA dele. Como as duas operações falam com o **mesmo público**, CTAs muito parecidos ficam visíveis lado a lado. Mitigação já embutida: os exemplos do prompt vêm com "NO copies estos ejemplos: crea CTAs NUEVOS", o número de exemplos foi reduzido de 5 para 3, e **os CTAs de piso são texto 100% original**. Se o Alex quiser distância maior, o passo é trocar os 3 exemplos por 3 CTAs nossos — mudança de dados, 1 minuto, sem deploy.

**R-2 — O `guideSection` continua puxando para o lado errado.** `src/lib/competitor-style-guide.json` traz "Convite para compartilhar uma experiência ou opinião pessoal" entre os GATILHOS, e é concatenado **depois** do system prompt nos dois endpoints. A cláusula PRECEDENCIA (D-7) trata isso por instrução, não por remoção — e instrução não é garantia. **Sinal de que falhou:** captions da Task 7.4 pedindo experiência. **Correção definitiva (fora da PF-1):** filtrar os gatilhos proibidos ao montar `guideSection`, lembrando que `deploy/refresh/refresh-style-guide.js` regenera o JSON.

**R-3 — Provider sem structured output pode encolher o lote.** Com `supportsStructuredOutput=false`, o caminho é `json_object` + `validateAndFilterSpeeches`, que **descarta** o item cujo `cta_type` não está na lista. Se o modelo insistir em `experiencia` (não está mais no prompt, mas pode alucinar), o lote volta menor sem erro visível. É o comportamento que já existia para qualquer valor inválido — não estamos piorando, mas ficou mais provável. **Detecção:** Step 7.5 conta quantas voltaram. **Se acontecer com frequência**, a correção mínima é coagir `experiencia → opiniao_direta` antes do filtro, em vez de descartar.

**R-4 — 75,7% das legendas ganham uma linha nova.** É o efeito pretendido (D-2), mas é a maior mudança de superfície do plano. Legendas **já gravadas** em `generated_prompts`/`image_prompts` **não mudam** — a legenda é materializada no momento da geração. O efeito é só nos prompts novos. Reverter é trocar uma linha (`promptEngine.js`) e redeployar.

**R-5 — `api/server.js` não tem teste.** As Tasks 3-5 são verificadas por `node --check` + grep + validação viva no staging. Um erro de digitação numa template string só aparece na Task 7. Por isso a Task 7 é obrigatória antes da 8 — e por isso o Step 7.4/7.5 lê a **saída real** do modelo, não só o status HTTP.

**R-6 — Deploy duplicado.** Push e API no mesmo ciclo já derrubou app para 503 (staging e jrnetwork). O plano usa **push** para staging e **API** para prod, nunca os dois no mesmo commit. Se o build do push falhar, o certo é **pushar um commit novo**, não chamar a API.

**R-7 — Divergência código ↔ PB.** Depois desta PF há duas cópias do mesmo texto (constante no código, `content`/`default_content` no PB). Se alguém editar só uma, o comportamento diverge silenciosamente entre "restaurar padrão" e o estado atual. Mitigação: o Step 6.3 compara **os dois campos** byte a byte com a constante; repita essa comparação sempre que mexer no prompt.

---

## O que NÃO fazer

1. **Não remova `experiencia` do `SelectField` do PocketBase.** 279 registros usam. Remover quebra qualquer update futuro deles.
2. **Não adicione valor novo ao enum `cta_type`** (por exemplo `palavra_chave`) sem uma migração no PB nos dois ambientes — o save da IA volta 400 e o operador vê "falha ao salvar" sem explicação. (D-6)
3. **Não mexa em `CAPTION_FROM_SPEECH_TEXT`.** É a PF-10 que decide a hipótese.
4. **Não faça `--wipe` + reimport em nada.** Só PATCH in place.
5. **Não regenere as legendas dos prompts já gerados.** É outra tarefa (backfill por PATCH em `generated_prompts`, com o acoplamento `c_<id>` do autopost em jogo), e não está no escopo da PF-1.
6. **Não edite `deploy/pocketbase/pb_migrations/1700000015_v4_schema_foundation.js`.** A regra do repo é adicionar migração, nunca editar uma já aplicada. (Consequência aceita: um PB reconstruído do zero volta com o texto antigo em `ai_prompts` — está anotado como pendência abaixo.)
7. **Não mexa em `scripts/import-faith-speeches.py`** nem no badge de `experiencia` em `src/pages/GeneratedPrompts.jsx:262`: o primeiro é histórico já executado, o segundo existe para os legados.
8. **Não adicione `'fé'` a `CANONICAL_EMOTIONS`** — isso é PF-5 (fé no vídeo), não PF-1.
9. **Não toque em `hashtagSets` nem no formato de saída** `hook\n\ncta\n\n.\n.\n.\n<hashtags>` — o export e o autopost dependem dele.
10. **Não dispare deploy na prod** antes do OK explícito do Alex.

---

## Rollback

| Camada | Como voltar | Tempo |
|---|---|---|
| Prompt no PB (captions/speeches) | Botão **"Restaurar padrão"** em `/ai-prompts` (grava `content=''` → o Express cai no factory) **ou** PATCH com `content` **e** `default_content` de `docs/plans/pf1-rollback/<amb>-<key>.before.json` | segundos (+60s de cache) |
| Código no staging | redeploy do commit anterior | ~2 min |
| Código na prod | `git_commit_sha=<sha do Step 8.2>` + redeploy pela API | ~3 min |
| Só a regra de anexação (D-2) | reverter as 2 linhas de `promptEngine.js` e redeployar | 1 commit |

⚠️ Atenção ao "Restaurar padrão" **entre** a Task 6 e o deploy correspondente: nesse intervalo o factory ainda é o texto **antigo**, então restaurar = voltar à doutrina velha. Depois do deploy, restaurar passa a devolver a doutrina nova.

---

## Cobertura do handoff

| Item do handoff | Onde |
|---|---|
| §4.1 `ai_prompts` no PB, sem deploy, com o texto novo na íntegra | Task 3 (texto) + Task 6 (staging) + Task 8.4 (prod); PATCH envia `content` e `default_content` da mesma constante e o pós-check (Step 6.3) compara ambos byte a byte; o estado prévio `content == default_content` já foi verificado e registrado na tabela de contexto |
| §4.2 `captionTemplates` + `generateCaption`, determinismo, formato, `CAPTION_FROM_SPEECH_TEXT` intacto | Tasks 1 e 2 |
| §4.3 aposentar `experiencia` | Task 4 (D-4) |
| §4.3 adicionar `commentFocus` | Task 5 (D-5) |
| §4.3 impacto de `cta_type` (json_schema, validação, filtros) | Task 4 Steps 1 e 3 + D-4 + R-3 |
| §4.3 falas legadas com `experiencia` não quebram | D-4 — a validação só roda na geração (`api/server.js:151`, chamada só em `generateBatch`); o `SelectField` fica intacto |
| §6 ordem de execução (PB-only vs código) | §Ordem de execução |
| §6 testes afetados/adicionados | §Testes afetados |
| §6 riscos e o que NÃO fazer | §Riscos + §O que NÃO fazer |
| §6 como verificar em staging antes da prod | Tasks 6 e 7 |

## Pendências deixadas de fora (candidatas a PF futura)

- Filtrar os gatilhos proibidos de `guideSection` na montagem (R-2) — hoje tratado só por instrução de precedência.
- `cta_type='palavra_chave'` para o padrão "Comenta 'YO CREO'", com migração no PB (D-6).
- Migração nova de `ai_prompts` para que um PB reconstruído do zero já nasça com a doutrina (item 6 do "não fazer").
- Backfill das legendas de prompts já gerados (R-4 / item 5).
- Reclassificar os 279 `cta_type='experiencia'` legados (não afeta geração, só relatório).
