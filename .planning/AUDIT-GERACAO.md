# Auditoria do Motor de Geração — prompt-factory

**Data:** 2026-06-03
**Origem:** revisão do fluxo BULK após Alex gerar 55 prompts em prod e notar a roupa "ausente".
**Base de evidência:** schema + dados reais de prod (`https://pb.institutosintonia.com.br`), `promptEngine.js`, `BulkGenerator.jsx`, `PromptGenerator.jsx`.

## Estado atual (números reais de prod)

- 11 personas = 11 archetypes (1:1).
- Pool ativo por archetype: **10 cenários · 5 roupas · 25 falas**.
- Falas: 723 ativas. Intensidade: **1→229, 2→364, 3→130, 4→0**. `emotion_category` com **22 variantes** (deveria ter 7).
- 55 `generated_prompts` salvos (geração BULK de teste). **0** sem `outfit_id`, **0** sem `wearing` no texto.
- Campos legados mortos: `persona_id` em scenarios/outfits (ignorado pelo motor), `scenario_match` em outfits (campo nem existe mais no schema).

## O que entra no prompt vs. o que é cadastrado mas ignorado

| Bloco | Campos usados | Cadastrados mas **fora** do prompt |
|---|---|---|
| persona | appearance, hair, beard, eyes, body, skin_texture | age, nationality, emotional_energy, voice_style, personality_rules |
| cenário | scenario_description (+name no título) | environment_type, time_of_day, visual_mood |
| roupa | outfit_description | color_palette, style |
| fala | speech_text, language | emotion_category, intensity_level, engagement_goal, target_audience (só seleção) |
| técnico | technical_text | — |
| regras | negative_rules | — |
| legenda | caption | — |

---

## Itens para decisão

### Item 1 — Roupa sem rótulo próprio + em português
A roupa não some: `buildPrompt()` cola o `outfit_description` no fim da linha `**cenario:**` depois de `, wearing`. Dois problemas: (a) não há campo `**roupa:**` próprio — fica escondido; (b) o texto está em **português** enquanto o cenário está em inglês.
**Status:** ⬜ a discutir

### Item 2 — Campos cadastrados que nunca entram no prompt
voice_style, emotional_energy, personality_rules (persona); environment_type, time_of_day, visual_mood (cenário); color_palette, style (roupa). São preenchidos no app mas o motor não os usa. Decidir: entram no texto ou viram só metadado de organização?
**Status:** ⬜ a discutir

### Item 3 — Slot 20:00 pede intensidade 4 que não existe
Os slots filtram **só a fala** por intensidade. O slot 20:00 pede `[3,4]`, mas há 0 falas nível 4 e só 130 nível 3 → cai no fallback (qualquer fala, ignorando intensidade). Intensidade hoje é preferência fraca, não regra.
**Status:** ⬜ a discutir

### Item 4 — Roupa↔cenário não casa (campo morto)
A lógica tentava casar roupa com a categoria do cenário via `scenario_match`, mas o campo não existe mais → 100% das roupas caem no fallback = escolha aleatória dentro do archetype. Não há critério roupa↔cenário.
**Status:** ⬜ a discutir

---

## Revisão à luz do Google Flow (ver FLOW-DOCS.md)

**Descoberta central:** o **Character do Flow trava rosto + ROUPA + voz** "estritamente consistentes entre gerações". O app foi feito pra **variar roupa por cenário** → conflito direto. Isso reenquadra os 4 itens.

**Plano do Alex (1 projeto/página + Character por persona):** sólido pra consistência facial, MAS depende de validação empírica e tem furos operacionais.

### Item 1 revisado
- Separar `**wardrobe:**` + traduzir roupa pro inglês **continua válido** — pro modo "prompt completo" E como fonte de verdade pra criar Characters.
- Se a persona virar Character (`@nome`), o bloco de aparência ("handsome") **sai do prompt** e vira input de criação do Character UMA vez.
- Arquitetura proposta: campo `flow_character_handle` na persona = **toggle automático** (preenchido → modo @character; vazio → modo prompt completo). 1 condicional no buildPrompt, sem UI extra. Esforço de código ~1h.

### Furos do crítico (resolver ANTES de investir setup manual)
1. **ALTO — roupa travada:** indefinido se o prompt sobrescreve a roupa do Character. **Testar.**
2. **ALTO — fluxo "cola 5 e processa":** 1 projeto/página quebra o paste único multi-página. Alternativa: **1 projeto com N Characters**.
3. **ALTO — gap de imagens:** Character precisa de 1-2 imagens; o app só tem texto. De onde vêm as imagens consistentes?
4. **MÉDIO — voz:** voz custom é Omni Flash, não Veo 3.1; fala é espanhol. Compatibilidade?
5. **MÉDIO — setup/manutenção manual:** 11 Characters; funcionário não tem acesso ao Flow.
6. **MÉDIO — esforço Item 1:** vira metadado interno SE a roupa for travada.

### Testes empíricos que destravam tudo (Alex, ~30-40 min no Flow)
- **T1 (roupa):** criar 1 Character, gerar 2-3 vídeos com roupas DIFERENTES no prompt → o Veo respeita a roupa do prompt ou a do Character?
- **T2 (imagem/close-up):** criar Character com imagem close-up de rosto (sem corpo/roupa) → ele evita travar uma roupa?
- **T3 (voz):** gerar com Veo 3.1 Fast usando Character → a voz custom é aplicada? Espanhol soa bem?
- **T4 (consistência):** 5 vídeos do mesmo Character em cenários diferentes → rosto bate?

## Validação empírica no Flow (2026-06-03, telas do Alex)

- ✅ **Roupa NÃO trava:** 5 vídeos gerados com o prompt cru do app (sem Character) → mesmo rosto silver fox em 5 looks/cenas diferentes. O Veo segue a roupa do prompt.
- ✅ **Consistência facial já boa** sem Character; com Character cadastrado, melhora.
- ✅ **Agente do Veo traduz a roupa PT→EN sozinho** (mas mandar EM inglês é mais confiável).
- ✅ **Fluxo "cola 5 e processa em paralelo" funciona.** Topologia escolhida: **1 projeto único com todos os Characters**.
- ⚠️ Criar Character colando o prompt inteiro (persona+cena+roupa) **contamina** a imagem de referência com cena/roupa. Character deve ser criado só com a descrição da PESSOA, fundo neutro.

## Sequência de trabalho (decidida)

1. **(A) Prompt de criação de Character** — EM ANDAMENTO. Botão na página Personas que copia um texto limpo (só a pessoa, inglês, fundo neutro, sem cena/roupa) pra colar no "Describe your character" do Flow. + hint da voz sugerida (voice_style).
2. **(B) Modo `@character` no prompt do dia** — campo `flow_character_handle` na persona = toggle automático; buildPrompt dropa o bloco de aparência e emite `@Nome`.
3. **(C) Item 1 original** — separar `**wardrobe:**` + traduzir outfits PT→EN no banco + system prompt de generate-outfits em inglês.
4. **(D) Otimização** — mover `technical_specifications` + `negative_rules` pras "Agent Instructions" do projeto Flow → encolher o prompt do dia.
5. **Itens 2/3/4 da auditoria** (campos ignorados, slot intensidade 4, scenario_match morto) — depois.

## Decisões (preenchido conforme discussão)

- **Item 1 / approach Flow:** adotar Characters do Flow (1 projeto, N personagens). App gera o prompt de criação (A) e, depois, o prompt do dia em modo @character (B). Roupa varia pelo prompt (validado).
