# Requirements: prompt-factory-db — v4.0 Gestão de Inteligência Artificial

**Defined:** 2026-06-13
**Core Value:** Dados do Alex precisam viver fora do browser — persistir num banco real, sincronizar entre devices, e permitir login de funcionário sem expor dados de outras operações.
**Milestone Goal:** Dar ao Alex controle sobre a camada de IA do app — editar os prompts internos, trocar de modelo/provedor, revisar automaticamente itens gerados, e configurar templates de exportação.

## v4 Requirements

Requisitos desta milestone. Cada um mapeia para uma fase do roadmap.

### Gestão de Prompts (PROMPT)

- [x] **PROMPT-01**: Alex pode editar como texto livre cada um dos 4 system prompts (`speeches`, `captions`, `scenarios`, `outfits`) numa tela do app, e a geração passa a usar o texto salvo
- [x] **PROMPT-02**: Alex pode restaurar o valor padrão de fábrica de qualquer prompt com um clique
- [x] **PROMPT-03**: Edições de prompt refletem na geração em até ~60s (Express lê do PB com cache TTL), sem restart do container
- [x] **PROMPT-04**: Alex pode editar o conteúdo de instrução estática usado na montagem do prompt VEO3 (instruções do agente / regras negativas / labels); a estrutura de montagem do `buildPrompt` permanece no código
- [x] **PROMPT-05**: Se o prompt salvo estiver vazio ou inválido, a geração cai automaticamente no padrão de fábrica (nunca quebra a produção)

### Gestão de Modelos (MODEL)

- [x] **MODEL-01**: Alex pode cadastrar provedores OpenAI-compat (nome, `base_url`, `model`, referência à env-key, enable/disable) numa tela do app
- [x] **MODEL-02**: Alex pode escolher qual provedor/modelo roda cada tipo de geração (`speeches`/`captions`/`scenarios`/`outfits`); fallback para OpenAI se nenhum ativo
- [x] **MODEL-03**: API keys ficam no env do servidor (o PB guarda apenas o nome da variável) — nunca expostas ao frontend
- [x] **MODEL-04**: Se o provedor selecionado não suportar `json_schema`, a geração degrada para `json_object` com validação pós-parse (nunca grava dado corrompido no PB)
- [x] **MODEL-05**: Estudo de viabilidade documentado (GO/NO-GO) de usar CLI de IA no servidor via OAuth — fatos técnicos, riscos (ToS / expiração de token / manutenção) e recomendação

### IA Revisora (REVIEW)

> Escopo: revisão sobre **falas e captions** (itens gerados em volume). Cenários e roupas ficam fora (pool curado manualmente — ver Out of Scope).

- [x] **REVIEW-01**: Alex pode ligar/desligar a revisão IA globalmente (toggle)
- [x] **REVIEW-02**: A revisão produz, por item, nota (0–10) + flag aprovar/rejeitar + justificativa
- [x] **REVIEW-03**: Checagem de palavras proibidas via lista configurável, com match determinístico (sem LLM)
- [x] **REVIEW-04**: Checagem semântica de repetição de fala (paráfrases/sinônimos) sobre as falas recentes
- [x] **REVIEW-05**: Checagem de coerência de contexto (item condiz com arquétipo / slot / intensidade esperada)
- [x] **REVIEW-06**: A revisão usa um modelo dedicado configurável (slot próprio no roteamento, independente do modelo de geração)
- [x] **REVIEW-07**: A revisão roda de forma assíncrona e nunca bloqueia o salvamento do item

### Templates de Exportação (EXPORT)

- [x] **EXPORT-01**: Alex pode criar e nomear templates de exportação
- [x] **EXPORT-02**: Em cada template, Alex escolhe quais partes incluir/omitir (nome da página, slot, separador, cena, fala, legenda, roupa, technical_spec)
- [x] **EXPORT-03**: Alex pode ordenar as partes do template
- [x] **EXPORT-04**: Alex pode marcar um template como padrão
- [x] **EXPORT-05**: Alex pode trocar de template no momento do export (dropdown), sem ir à página de config
- [x] **EXPORT-06**: O template vale tanto para exportação Markdown quanto para cópia ao clipboard
- [x] **EXPORT-07**: O template padrão preserva o formato atual usado com o Google Flow agent (não quebra o fluxo em produção)

## Future Requirements

Reconhecidos, fora do roadmap atual.

### v4.1 (após validação)

- **MODEL-F1**: Botão "Testar conexão" do provedor (ping/health) na tela de config
- **EXPORT-F1**: Preview do template de exportação renderizado com dados reais antes de exportar
- **REVIEW-F1**: Override manual de rejeição do revisor ("aceitar mesmo assim" com justificativa)
- **REVIEW-F2**: Revisão em batch on-demand sobre itens já salvos no banco
- **MODEL-F2**: Exibir custo estimado por geração na UI de config de modelos

### v5+

- **PROMPT-F1**: `buildPrompt` como template estruturalmente editável (placeholders + ordem das seções) — alto risco de regressão, baixa frequência de edição
- **PROMPT-F2**: Variáveis/placeholders por arquétipo nos system prompts
- **MODEL-F3**: Fallback automático de modelo (provedor A falha → usa B)
- **PROMPT-F3**: Testar o prompt com chamada real de LLM dentro da tela de edição

## Out of Scope

Explicitamente excluído. Documentado para prevenir scope creep.

| Feature | Reason |
|---------|--------|
| Versionamento completo de prompts (histórico/branches/diff) | Git reimplementado dentro do app para 1 operador editando ~5 prompts; "restaurar padrão" + Git do repo cobrem o caso |
| Comparação side-by-side / A/B de modelos no fluxo | Benchmarking não cabe no ritmo diário; testar um modelo por vez e decidir por qualidade subjetiva |
| Roteamento dinâmico por custo (cheapest-first) | Otimização prematura; volume não justifica a diferença de custo entre modelos |
| Revisar cenários e roupas com IA | Pool curado manualmente, não muda no fluxo diário — revisão redundante e cara |
| Substituir o dedup determinístico por IA | Dedup do engine é O(N) sem custo de tokens e cobre 100% da repetição literal; revisor IA só augmenta (camada semântica) |
| Templates de exportação compartilhados entre usuários | Funcionários não exportam — só operam a fila; templates são pessoais (`owner=alex`) |
| Integração de export para Google Docs / Notion / Airtable | Scope explodido; clipboard → Flow funciona bem |
| Editor de template Handlebars/Mustache | Poder de expressão desnecessário para ~10 campos fixos; array ordenado toggle-on/off basta |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| PROMPT-01 | Phase 27 | Complete |
| PROMPT-02 | Phase 27 | Complete |
| PROMPT-03 | Phase 27 | Complete |
| PROMPT-04 | Phase 27 | Complete |
| PROMPT-05 | Phase 27 | Complete |
| MODEL-01 | Phase 28 | Complete |
| MODEL-02 | Phase 28 | Complete |
| MODEL-03 | Phase 28 | Complete |
| MODEL-04 | Phase 28 | Complete |
| MODEL-05 | Phase 28 | Complete |
| REVIEW-01 | Phase 30 | Complete |
| REVIEW-02 | Phase 30 | Complete |
| REVIEW-03 | Phase 30 | Complete |
| REVIEW-04 | Phase 30 | Complete |
| REVIEW-05 | Phase 30 | Complete |
| REVIEW-06 | Phase 30 | Complete |
| REVIEW-07 | Phase 30 | Complete |
| EXPORT-01 | Phase 29 | Complete |
| EXPORT-02 | Phase 29 | Complete |
| EXPORT-03 | Phase 29 | Complete |
| EXPORT-04 | Phase 29 | Complete |
| EXPORT-05 | Phase 29 | Complete |
| EXPORT-06 | Phase 29 | Complete |
| EXPORT-07 | Phase 29 | Complete |

**Coverage:**
- v4 requirements: 24 total
- Mapped to phases: 24
- Unmapped: 0 ✓

---
*Requirements defined: 2026-06-13*
*Last updated: 2026-06-13 — traceability preenchida pelo roadmap v4.0 (Phases 26–30)*
