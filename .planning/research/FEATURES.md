# Feature Research — v3.0: Fluxo de Producao Solo + Variacao de Geracao

**Domain:** Content-ops tool — gerador de prompts Veo3 + legendas para Reels de Instagram
**Researched:** 2026-06-11
**Confidence:** HIGH (Veo3/Flow prompting), HIGH (CTA Instagram), MEDIUM (pool-depletion UX — baseado em padroes de ferramentas analogas, nao literatura especifica de speech pools)

---

## Feature Landscape

### Table Stakes — O que o Alex espera que funcione

Features que, se faltarem, o fluxo diario quebra.

| Feature | Por que e esperado | Complexidade | Notas |
|---------|--------------------|--------------|-------|
| Copiar proximos 5 prompts como bloco para clipboard | O loop diario e: abrir Flow, colar o bloco. Sem isso, cada prompt e copiado manualmente — 5 cliques viram 1 | MEDIUM | Depende do campo `status` em `generated_prompts` + ordenacao por slot; o formato "Flow agent" ja existe no export MD — reusar a mesma funcao de serializacao |
| Feedback visual imediato apos copiar ("Copiado!") | Toda acao de clipboard sem feedback parece quebrada | LOW | `navigator.clipboard.writeText` retorna Promise; mostrar estado `copied` por 2s depois do `.then()` — nao depende de resposta do servidor |
| Marcar prompts como "copiados" (estado persistente) | Sem estado persistido, o Alex nao sabe o que ja foi para o Flow quando reabre a aba | MEDIUM | Campo `status` em `generated_prompts` (ex: `draft` → `copied`); PocketBase update direto; rollback em caso de erro de clipboard e necessario |
| Aviso quando pool de falas esta baixo antes de gerar | Gerar e descobrir que nao ha falas disponíveis no meio do processo e pior que ser avisado antes | MEDIUM | Contar registros `available` na collection `speeches` antes de iniciar geracao; threshold sugerido: < 20 falas = warning, < 5 = bloquear com confirmacao |
| Fala usada nao volta ao pool na mesma rodada | Repetir a mesma fala em 2 prompts do dia destroi a ilusao de variedade | LOW | Coluna `used_at` (timestamp) ou campo booleano `used` em `speeches`; a query de geracao filtra `used = false` |

### Differentiators — O que separa esta v3 das anteriores

Features que entregam valor real alem do funcionamento basico.

| Feature | Valor | Complexidade | Notas |
|---------|-------|--------------|-------|
| Personagens situacionais descartaveis (filha, mae, cachorro, estranhos) | Veo3 performa bem com 1-2 personagens principais + 1 personagem secundario solto; cenas com relacao familiar criam narrativa mais rica e retencao no Reel | MEDIUM | Tratar como fragmento de cenario, nao como personagem persistente — sem `@handle`, sem wardrobe fixo. Adicionar como variante de `scenario_type` ou campo extra no catalogo de cenarios |
| Cenas com veiculo (carro, aviao, helicoptero) | Distingue o conteudo de cenarios caseiros; Veo3 suporta descricao de interiores de veiculo como ancora de ambiente (cor do interior, textura do banco, janela) | MEDIUM | O modelo de prompt de veiculo e: tratar o veiculo como ancora de ambiente + descritor de movimento de camera (ex: "shaky POV shot inside car", "aerial tracking shot following helicopter") — adicionar como categoria de cenario com template proprio |
| Cenas em movimento com o sujeito principal (caminhando, interagindo) | Reels com sujeito estatico fatiguem; movimento de camera + sujeito aumenta retencao | LOW | Veo3 aceita descritores de acao diretos: "tracking shot following [subject] walking down a street", "POV walking through market". Adicionar como dimensao de variacao no catalogo de cenarios |
| CTAs de pergunta direta ao espectador (nao "te atreves a") | Perguntas A/B e de opinioes direta geram mais comentarios organicos que desafios genericos; reduz vicio do "te atreves a" que o Alex quer eliminar | LOW | Adicionar como categoria de fala com subtipo `cta_question`; templates especificos (ver secao de CTAs abaixo) |
| Live refs de concorrentes na geracao (B-02) | Alimentar `competitor_refs` dinamicamente em vez do style-guide estatico fecha o gap entre o que os concorrentes fazem hoje e o que o prompt sugere | HIGH | Requer: (a) coleta de novos refs periodicamente, (b) embedding/filtro por relevancia ou (c) amostragem por score. Alta complexidade — ver PITFALLS |

### Anti-Features — Nao construir

| Feature | Por que parece boa | Por que evitar | Alternativa |
|---------|--------------------|----------------|-------------|
| Personagens situacionais com identidade persistente (nome, wardrobe fixo, `@handle`) | Parece mais "rico" | Veo3 nao garante consistencia cross-session sem reference images; gerenciar identidade de personagens secundarios e mais overhead que valor — e o requisito diz explicitamente "nao sao personagens fixos persistentes" | Descrever inline no prompt: "a woman in her 50s, warm smile, casual clothes" — suficiente para o modelo |
| Pool de falas com requeue automatico (ciclar apos esgotamento) | Evita deplecao total | Rotacao silenciosa esconde o problema real: o pool precisa ser expandido. Reusar falas sem o Alex saber destroi o valor do tracking | Aviso explicito + acao manual: "Pool esgotado — gerar novas falas ou confirmar reutilizacao" |
| CTA "comenta [palavra-chave]" para automacao ManyChat | Automation via keyword comment tem apelo operacional | Instagram penaliza engagement bait direto (single-word/keyword CTAs). A propria plataforma clarificou que esses formatos podem reduzir alcance | Perguntas de opiniao ou A/B que geram comentarios genuinos |
| Copiar lote de > 5 prompts de uma vez | Parece economizar tempo | Flow tem limite pratico de processamento por sessao; colar 10+ prompts numa sessao nao acelera a producao, apenas complica o rastreamento do que foi processado | Manter o limite de 5 — coincide com o bulk existente (5/dia) |

---

## Detalhamento por Topico

### (a) Pool de Falas — Tracking de Uso e Deplecao

**Padrao recomendado: timestamp de uso com filtro de janela de tempo**

O padrao estabelecido em ferramentas de content-ops (SmarterQueue evergreen, sistemas de rotacao de content) e:
- Cada item do pool tem um estado de disponibilidade (`available` / `used`)
- Ao usar um item, registrar `used_at` (timestamp) e marcar `used = true`
- Query de geracao filtra `used = false` (ou `used_at < NOW() - intervalo de cooldown` se quiser ciclar)
- Para este projeto: cooldown infinito (fala usada nunca volta sem acao manual) e a escolha correta para um pool de ~2000 — evita surpresas

**Deplecao — threshold e UX:**
- Contar antes de gerar, nao durante
- Threshold conservador: warning em < 20 disponíveis, bloqueio suave em < 5
- Bloqueio suave = modal de confirmacao ("Apenas X falas disponíveis. Continuar?"), nao hard block
- Ao atingir 0: mostrar mensagem com CTA para gerar novas falas via IA (feature existente)

**Falas IA tem prioridade:**
- Campo `source` em `speeches` (ex: `ai_generated` vs `manual`)
- Query ordena: `source = 'ai_generated'` primeiro, depois `manual`, ambos filtrados por `used = false`
- Alternativa mais simples: campo `priority` (inteiro) — falas IA geradas recentemente recebem priority maior

**Dependencia existente:** `speeches` collection ja existe em producao. A migracao adiciona colunas `used` (bool) e `used_at` (datetime) via PocketBase migration.

---

### (b) Prompts Veo3/Flow — Cenas Multi-Personagem, Veiculos e Movimento

**Fonte:** Google DeepMind oficial (prompt-guide), Google Cloud Blog (Veo 3.1 ultimate guide). Confianca: HIGH.

**Estrutura de prompt para cena com personagem situacional:**
```
[Shot type] of [main subject, full description]. [Action verb + object/interaction].
[Secondary character]: [minimal description, 3-5 words] [action/reaction].
[Camera movement]. [Lighting/atmosphere]. [Audio: dialogue or ambient].
```

Exemplo aplicado (filha dando conselho):
```
Medium shot of [persona description]. She sits at a kitchen table, 
reviewing her phone thoughtfully. A teenage girl, casual clothes, leans 
over her shoulder and points at the screen. Slow dolly forward. 
Warm morning light through window blinds. [Dialogue cue].
```

**Regra de ouro para personagens secundarios (HIGH confidence):**
- 1-2 personagens principais = qualidade alta
- Personagem secundario deve ter descricao MINIMA (3-5 adjetivos) para nao competir com o sujeito principal
- Nao usar `@handle` nem wardrobe detalhado para personagens descartaveis
- Acoes do personagem secundario devem ser reactivas, nao protagonistas

**Templates de veiculo (HIGH confidence — baseado em guias oficiais):**

| Tipo | Template de Camera | Elementos de Ancora |
|------|--------------------|---------------------|
| Carro (interior) | `shaky POV shot inside car`, `handheld tracking shot from passenger seat` | cor do painel, textura do banco, luz pela janela |
| Carro (exterior) | `tracking shot following car on highway`, `low-angle shot of car passing` | modelo nao-identificavel, cor, condicao da estrada |
| Aviao | `aerial wide shot from plane window`, `POV shot looking out oval window` | nuvens, asa visivel, luz de portalA |
| Helicoptero | `aerial tracking shot from helicopter`, `wide crane shot descending` | rotores visíveis ou nao, perspectiva urbana |

**Movimento do sujeito — descritores validados (HIGH confidence):**
- Caminhando: `tracking shot following [subject] walking through [location]`
- Interagindo com objeto: `close-up of [subject] running her hand over [object]`
- Interagindo com pessoa: `two-shot, [subject] turns to face [other person]`
- POV do sujeito: `POV shot walking through [location], [subject]'s hand visible reaching for [object]`

**Nota sobre Flow Character format (existente no app):**
- Personagens situacionais NAO devem ser Flow Characters (`@handle`)
- Flow Character = persona principal recorrente com wardrobe fixo
- Personagem situacional = descricao inline, descartavel por cena
- Esta distincao ja esta modelada na v2 — a v3 apenas adiciona templates de cena

---

### (c) CTAs de Engajamento — Perguntas que Geram Comentarios

**Fonte:** Literatura de Instagram marketing em espanhol + guias em ingles de 2025-2026. Confianca: MEDIUM-HIGH.

**O problema com "te atreves a...":**
- Formula challenge cria expectativa de participacao que poucos cumprem
- Cansa o algoritmo de visualizadores recorrentes
- Instagram clarificou (2024) que CTAs muito explicitos de engagement (single-word, keyword comment) podem reduzir alcance

**Formatos de alta performance para comentarios (em ordem de eficacia):**

1. **Pergunta A/B de escolha binaria** — maxima friccao zero
   - `"¿Cuál de las dos harías primero: A o B? Comenta abajo"`
   - `"¿A favor o en contra? Deja tu respuesta"`
   - `"¿Lo harías o no lo harías? Comenta"`

2. **Pergunta de experiencia pessoal** — gera historias, nao apenas respostas
   - `"¿Te ha pasado algo así? Cuéntame en los comentarios"`
   - `"¿Conoces a alguien así? Comenta el nombre si te parece"`
   - `"¿Cuándo fue la última vez que hiciste esto?"`

3. **Pergunta de opiniao com convite explicito**
   - `"¿Qué opinas tú? Déjame en comentarios"`
   - `"Dime si conocías esto — comenta"`
   - `"¿Estás de acuerdo? Escríbelo abajo"`

4. **Completar a frase** (engagement medio, pouca friccao)
   - `"Completa la frase: cuando me siento así, yo..."`
   - `"¿Cuál es tu [X]? Escríbelo abajo"`

**O que EVITAR (baseado em guidance do Instagram + literatura):**
- `"Comenta [palavra especifica] para receber [algo]"` — keyword engagement bait
- `"¿Te atreves a [X]?"` — formula gasta, baixa taxa de resposta real
- CTAs genéricos: `"Deja un comentario"` sem especificar o que comentar

**Implicacao para o gerador:**
- Adicionar `cta_type` como campo na collection `speeches` (ou como tag/subtipo)
- Valores: `question_ab`, `question_experience`, `question_opinion`, `sentence_completion`, `challenge` (para manter compatibilidade com falas existentes)
- Template de geracao IA para novas falas deve instrucionar o modelo a variar entre tipos, com peso menor em `challenge`

---

### (d) UX de "Copiar Lote para Clipboard + Marcar como Copiado"

**Fonte:** Web.dev clipboard patterns, PatternFly, Cloudscape, flaming.codes UX study. Confianca: HIGH.

**Padrao consolidado na industria:**

```
Estado inicial:   [ Copiar 5 prompts ]  (botao CTA)
Durante copia:    [ Copiando... ]        (disabled + spinner, < 100ms na pratica)
Apos sucesso:     [ Copiado! (checkmark) ]  (por 2-3s, depois volta ao estado inicial OU muda para "Copiado em [hora]")
Apos erro:        [ Erro ao copiar. Tente novamente ] (estado de erro com retry)
```

**Estado persistido (diferenca critica para este app):**
- O feedback temporario ("Copiado!") e UX — some em 2s
- O estado persistido ("copiado em 14:32") e dado — salvo no PocketBase
- Separar os dois: UI state local para o feedback imediato, PocketBase update para o registro permanente
- Se o PocketBase update falhar, mostrar aviso separado — o clipboard ja foi preenchido, nao desfazer

**Visibilidade do estado na fila:**
- Prompts marcados como `copied` devem ter indicador visual na Production Queue (ex: icone de check, cor diferente ou badge)
- Nao esconder os prompts copiados por padrao — o Alex pode querer revisar o que foi para o Flow
- Opcao de filtro: "Mostrar apenas nao-copiados" (toggle simples)

**Formato do texto copiado:**
- Reusar exatamente a serializacao do export MD existente (formato Flow agent)
- Adicionar cabecalho com data/hora e quantidade: `// 5 prompts — 11 jun 2026, 14:32`
- Separador entre prompts: linha em branco dupla ou `---`
- O usuario (Alex) cola direto no Flow sem precisar editar

**Ordem de selecao dos 5:**
- Proximos por ordem de horario de slot (campo `posting_time` do slot associado)
- Filtrar apenas status `draft` ou `approved` — nao `copied`, nao `published`
- Se menos de 5 disponiveis: copiar os que existem e mostrar contagem real ("Copiados 3 de 5")

---

## Feature Dependencies

```
Copiar 5 prompts para clipboard
    requer ──> generated_prompts com campo status
    requer ──> serializacao Flow agent (ja existe no export MD)
    requer ──> posting_slots com horario (ja existe — Phase 13)

Marcar como copiado (status persistido)
    requer ──> campo status em generated_prompts
    melhora ──> filtro "nao-copiados" na Production Queue

Tracking de uso de falas
    requer ──> campos used + used_at em speeches
    requer ──> query de geracao filtrar por used = false
    melhora ──> aviso de deplecao pre-geracao

Aviso de pool baixo
    requer ──> tracking de uso de falas (count de available)
    melhora ──> CTA para gerar novas falas (feature existente)

Falas IA com prioridade
    requer ──> tracking de uso de falas
    requer ──> campo source ou priority em speeches

Personagens situacionais em cenas
    requer ──> catalogo de cenarios (ja existe — Phase 15)
    adiciona ──> novos scenario_type ou variantes com secondary_character

CTAs de pergunta (nao "te atreves a")
    requer ──> speeches com cta_type ou tag de subtipo
    adiciona ──> templates de geracao IA com instrucao de variacao

Live refs concorrentes (B-02)
    requer ──> competitor_refs existente (Phase 9)
    requer ──> logica de selecao dinamica na geracao (NEW — alta complexidade)
```

---

## Priorizacao

| Feature | Valor para Alex | Custo de Implementacao | Prioridade |
|---------|----------------|------------------------|------------|
| Copiar 5 prompts + feedback visual | ALTO — loop diario | MEDIO | P1 |
| Marcar como copiado (status persistido) | ALTO — rastreabilidade | MEDIO | P1 |
| Tracking de uso de falas (used/used_at) | ALTO — qualidade do output | BAIXO (migracao de schema) | P1 |
| Aviso de deplecao antes de gerar | MEDIO — previne surpresa | BAIXO | P1 |
| Falas IA com prioridade | MEDIO | BAIXO | P2 |
| CTAs de pergunta direta (cta_type) | MEDIO — diversidade de falas | BAIXO-MEDIO | P2 |
| Personagens situacionais (filha, mae, cachorro) | MEDIO — diversidade visual | MEDIO | P2 |
| Cenas com veiculo | MEDIO — diferenciacao | MEDIO | P2 |
| Cenas em movimento (tracking shot) | MEDIO | BAIXO (templates) | P2 |
| Live refs concorrentes ao vivo (B-02) | ALTO potencial | ALTO (nova logica de selecao) | P3 |

---

## MVP desta Milestone (v3.0)

**Entregar junto (interdependentes):**
- [ ] Campo `status` em `generated_prompts` (draft/copied/published)
- [ ] Botao "Copiar proximos 5" na Production Queue com feedback + persistencia
- [ ] Campos `used` / `used_at` em `speeches` + query de geracao filtrada
- [ ] Aviso de deplecao pre-geracao

**Entregar separado (independentes):**
- [ ] Templates de cena para personagens situacionais + veiculos no catalogo
- [ ] Subtipo `cta_type` em speeches + novos templates de CTA pergunta
- [ ] Movimento de camera como dimensao de variacao de cenario

**Defer para v3.x ou v4:**
- [ ] Live refs de concorrentes ao vivo (B-02) — alta complexidade, pesquisa de viabilidade separada
- [ ] Requeue automatico do pool de falas — anti-feature por design

---

## Dependencias de Features Existentes

| Feature Nova v3 | Depende de (ja em prod) |
|-----------------|------------------------|
| Copiar 5 prompts | `generated_prompts` collection, `posting_slots`, export MD format |
| Status persistido | `generated_prompts` collection + PocketBase SDK update |
| Tracking de falas | `speeches` collection (schema extension) |
| Deplecao warning | `speeches` collection count query |
| Personagens situacionais | `scenarios` catalogo (Phase 15), `scenario_type` field |
| CTAs de pergunta | `speeches` collection (schema extension) |
| Cenas em movimento | `scenarios` catalogo — novos registros de cenario |

---

## Sources

- [Google DeepMind — Veo 3 Prompt Guide](https://deepmind.google/models/veo/prompt-guide/) — HIGH confidence
- [Google Cloud Blog — Ultimate Prompting Guide for Veo 3.1](https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-veo-3-1) — HIGH confidence
- [Skywork — Multi-Prompt Consistency Veo 3.1](https://skywork.ai/blog/multi-prompt-multi-shot-consistency-veo-3-1-best-practices/) — MEDIUM confidence
- [Automateed — Call to Action Ideas for Reels (2026)](https://www.automateed.com/call-to-action-ideas-for-reels) — MEDIUM confidence
- [Solvetic — Mejores llamadas a la accion en Instagram Reels](https://www.solvetic.com/tutoriales/article/12281-mejores-llamadas-a-la-accion-en-instagram-reels/) — MEDIUM confidence
- [Social Media Today — Instagram clarifies single word CTAs](https://www.socialmediatoday.com/news/instagram-clarifies-advice-single-word-ctas-longer-reels/718151/) — HIGH confidence
- [Web.dev — How to copy text (Clipboard API)](https://web.dev/patterns/clipboard/copy-text) — HIGH confidence
- [Flaming.codes — UX study copy to clipboard](https://flaming.codes/posts/ux-study-copy-to-clipboard-action-web-api/) — MEDIUM confidence
- [PatternFly — Clipboard copy component](https://www.patternfly.org/components/clipboard-copy/) — HIGH confidence
- [SmarterQueue — Evergreen post recycling](https://help.smarterqueue.com/article/190-how-does-evergreen-post-recycling-work) — MEDIUM confidence (analogia de pool rotation)

---
*Feature research para: prompt-factory v3.0*
*Researched: 2026-06-11*
