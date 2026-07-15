# Feature Research — v4.0: Gestão de Inteligência Artificial

**Domain:** Ferramenta de gestão de IA para um gerador de prompts Veo3 + legendas Instagram (single-tenant, operador único + funcionários)
**Researched:** 2026-06-12
**Confidence:** HIGH (análise direta do código existente e dos quatro domínios de features), MEDIUM (LLM-as-judge — padrão relativamente maduro mas nenhuma fonte canônica cobre exatamente este caso de uso)

---

## Contexto do Sistema Existente

O app tem quatro tipos de geração, todos em `api/server.js` com system prompts hardcoded como constantes JS:

| Constante | Endpoint | Tamanho aprox. |
|-----------|----------|---------------|
| `SYSTEM_PROMPT` | `/api/generate-speeches` | ~1.8 KB (+ `guideSection` dinâmico) |
| `CAPTION_SYSTEM_PROMPT` | `/api/generate-captions` | ~0.4 KB |
| `SCENARIO_SYSTEM_PROMPT` | `/api/generate-scenarios` | ~0.9 KB |
| `OUTFIT_SYSTEM_PROMPT` | `/api/generate-outfits` | ~0.5 KB |

A montagem do prompt Veo3 é local (sem LLM) via `buildPrompt()` em `promptEngine.js`. O dedup de falas é feito no Express (lista de existingSpeeches passada ao LLM) e no `generateSlotPrompt` (camadas de `usedSpeechIds`).

---

## Feature Landscape

### Categoria A: Gestão de Prompts

#### Table Stakes (Alex espera que funcione)

| Feature | Por que é esperado | Complexidade | Notas |
|---------|-------------------|--------------|-------|
| Editar qualquer um dos 4 system prompts como texto livre | Os prompts são a "receita" da geração; sem edição no app, Alex precisa de acesso SSH/código para qualquer ajuste | MEDIUM | PB collection `ai_prompts` com campos `key` (enum: speeches/captions/scenarios/outfits), `content` (text), `updated_at`. Express lê em startup ou por request; leitura lazy + cache em memória é suficiente |
| Editar o template de montagem do prompt Veo3 (`buildPrompt`) | O template Veo3 é tão estratégico quanto os system prompts — controla ordem das seções, labels, modo lean | HIGH | Diferente dos system prompts (string injetada no LLM), `buildPrompt` é código JS que interpola variáveis. Para tornar editável: extrair como template string com placeholders ({persona}, {scenario}, etc.) persistido no PB; Express/frontend interpola na hora. Maior risco de quebra se Alex deletar um placeholder |
| Botão "Restaurar padrão" por prompt | Segurança para o Alex experimento e estrague o prompt | LOW | Armazenar o valor padrão hardcoded no Express como fallback; ao restaurar, overwrite o registro PB com o valor original |
| Preview do prompt renderizado antes de salvar | Feedback imediato de que a edição não quebrou o formato | MEDIUM | Para system prompts: sem preview real útil (o output depende do LLM). Para o template Veo3: preview com dados fake/fixture é possível e valioso — mostra o output do buildPrompt com persona/cenário/fala de exemplo |

#### Differentiators (valor extra, não obrigatório para v4)

| Feature | Valor | Complexidade | Notas |
|---------|-------|--------------|-------|
| Variáveis/placeholders no system prompt (`{{archetype}}`, `{{guide_section}}`) | Permite que o prompt se adapte ao arquétipo da persona sem duplicar prompts por arquétipo | HIGH | Requer parser de template no Express; aumenta superfície de erro; útil só se Alex realmente quiser prompts por arquétipo. Adiar para v5+ |
| Histórico de versões do prompt (diff entre versões) | Capacidade de voltar para uma versão anterior sem restaurar o padrão fábrica | HIGH | ANTI-FEATURE para este contexto (ver abaixo) |
| Testar o prompt com uma chamada de LLM real dentro da tela de edição | Validação real antes de salvar — mais confiável que preview com fixtures | HIGH | Custo extra de tokens; fluxo de UX complexo (loading, resultado, cancelar); adiável para v5 |

#### Anti-Features (parecem boas, criam problemas)

| Feature | Por que evitar | Alternativa |
|---------|---------------|-------------|
| Versionamento completo com histórico, branches e diff | Para um operador único editando 4-5 prompts, isso é Git reimplementado dentro do app. Complexidade de implementação alta, utilidade diária perto de zero | "Restaurar padrão" cobre 95% do caso de uso de "voltei atrás". Se quiser histórico, o próprio Git do repo tem a versão hardcoded anterior |
| Prompts por persona/arquétipo (ex: prompt diferente para Rancheiro vs Médico) | Multiplica o número de registros que Alex precisa manter. O system prompt atual já instrui o LLM a ser coerente com o arquétipo via contexto injetado | Injetar o arquétipo como variável na instrução do usuário (já é feito em generateScenarios e generateOutfits) |
| Editor de código (Monaco/CodeMirror) para o template buildPrompt | Over-engineering para um template string que muda raramente | Textarea grande com monospace; se Alex quebrar o template, "Restaurar padrão" conserta |

---

### Categoria B: Gestão de Modelos

#### Table Stakes

| Feature | Por que é esperado | Complexidade | Notas |
|---------|-------------------|--------------|-------|
| Configurar base_url + API key + model name por provedor (OpenAI-compat) | Google, OpenRouter e Minimax todos expõem API OpenAI-compat. Trocar modelo hoje exige editar `.env` no servidor | MEDIUM | PB collection `ai_providers` com campos `name`, `base_url`, `api_key` (criptografado ou enviado só via HTTPS), `model`, `enabled`. Express lê o provedor ativo no startup (ou por request para ser hot-reloadável) |
| Escolher qual modelo/provedor roda cada tipo de geração | Alex pode querer Google Gemini para cenários e gpt-4o para speeches | MEDIUM | PB collection `ai_generation_config` com campos `generation_type` (enum: speeches/captions/scenarios/outfits), `provider_id` (FK para ai_providers). Express consulta na hora de executar o endpoint |
| Ativar/desativar um provedor sem apagar suas credenciais | Testar um novo provedor temporariamente sem perder o config do atual | LOW | Campo `enabled` (boolean) em ai_providers; geração usa o provedor ativo do tipo correspondente; se nenhum ativo, fallback para OpenAI hardcoded |

#### Differentiators

| Feature | Valor | Complexidade | Notas |
|---------|-------|--------------|-------|
| Exibir custo estimado da última geração por tipo | Alex já vê `estimated_cost` na resposta atual (calculado no Express). Mostrar isso na UI de configuração cria consciência de custo por modelo | LOW | O Express já calcula e retorna `estimated_cost`. Só falta a UI exibir e talvez persistir o histórico de custo no PB |
| Testar conectividade do provedor (ping/health) na tela de config | Feedback imediato se a key ou a base_url estão corretas antes de usar em produção | MEDIUM | Fazer uma chamada mínima (ex: `models` endpoint ou uma completion de 1 token) ao salvar ou via botão "Testar conexão"; exibir sucesso/erro |
| Fallback automático de modelo (se provedor A falha, usa B) | Resiliência sem intervenção manual quando um provedor tem instabilidade | HIGH | Lógica de retry + fallback no Express; requer definir ordem de prioridade dos provedores. Adiar — a instabilidade de um único provedor é rara e o Alex pode trocar manualmente |

#### Anti-Features

| Feature | Por que evitar | Alternativa |
|---------|---------------|-------------|
| Comparação side-by-side de outputs de dois modelos | Útil para benchmarking de modelos em geral; inútil no ritmo diário de operação — Alex não quer fazer avaliação A/B no meio do fluxo | Testar um modelo por vez, observar qualidade subjetiva por alguns dias, decidir |
| Exibir latência e tokens em tempo real durante a geração | Nice-to-have que distrai; as gerações já são rápidas o suficiente | `estimated_cost` na resposta já cobre a percepção de custo |
| Roteamento dinâmico por custo (cheapest-first) | Otimização prematura; o volume desta operação não justifica nem $5/mês de diferença entre modelos | Escolha manual pelo Alex |

---

### Categoria C: IA Revisora (LLM-as-judge)

#### Contexto: relação com o sistema de dedup/anti-repetição existente

O sistema já tem dedup em múltiplas camadas:
- **Dedup de falas no Express**: lista `existingSpeeches` passada ao LLM antes de gerar
- **Dedup cross-session no engine**: `usedSpeechIds` em `generateSlotPrompt` (ladder de camadas 0-4)
- **Anti-repetição de cenário**: cap de 2 usos por dia por cenário em `usedScenarioCount`
- **Anti-repetição de roupa**: `OUTFIT_DAILY_CAP = 2` por dia

**Conclusão de design**: a IA revisora NÃO deve substituir o dedup do engine — o dedup determinístico é barato, rápido e não consome tokens. A IA revisora funciona como uma camada de auditoria qualitativa sobre o que já passou pelo dedup. Relação: **augmentar, não substituir**.

#### Table Stakes

| Feature | Por que é esperado | Complexidade | Notas |
|---------|-------------------|--------------|-------|
| Toggle global on/off da revisão IA | Desativar em sprint de volume alto sem recompilar o app | LOW | Campo `enabled` em PB collection `ai_reviewer_config`; Express respeita antes de fazer a chamada de revisão |
| Checagem de palavras proibidas (lista configurável) | Garantia mínima de que nenhuma fala gerada contém termos que o Alex listou como inaceitáveis | MEDIUM | Checagem pode ser puramente determinística (string match / regex) sem chamar LLM; mais rápida e mais barata. Lista configurável via PB. Gasta tokens de LLM só para as outras checagens |
| Flag aprovar/rejeitar + score + justificativa por item | Output estruturado para que o Alex possa ver por que um item foi rejeitado | MEDIUM | Usar Structured Outputs (já é o padrão do app) para garantir schema `{approved: bool, score: 0-10, reason: string}` |
| Checagem de repetição de fala (semântica) | O dedup determinístico bloqueia repetição literal, mas não sinônimos/paráfrases; a IA revisora pode pegar "Eres especial" e "Eres única" como repetição semântica | MEDIUM | Passar as últimas N falas aprovadas como contexto; instrução ao revisor: "verifique se a nova fala é semanticamente muito similar a qualquer uma da lista" |
| Checagem de coerência de contexto (fala condiz com arquétipo/slot) | Evitar, por exemplo, uma fala extremamente vulgar num slot das 08:00 ou uma fala de "sedução leve" com intensidade 1 num slot das 20:00 | MEDIUM | Passar arquétipo, slot, intensidade esperada e categoria como contexto; o revisor julga se o item é coerente |

#### Differentiators

| Feature | Valor | Complexidade | Notas |
|---------|-------|--------------|-------|
| Revisão inline (antes de salvar no PB) vs revisão batch (sobre items já salvos) | Inline = barreira de qualidade no fluxo. Batch = auditoria retroativa. Inline é o modo padrão em ferramentas LLM-as-judge | MEDIUM | Para este app: revisão inline faz mais sentido (o Alex vê o resultado antes de aceitar). Batch como modo complementar para auditar o que já está no banco |
| Painel de itens rejeitados com opção de aceitar mesmo assim (override) | Alex pode não concordar com o revisor; override manual com justificativa preserva o controle | MEDIUM | Campo `reviewer_status` (pending/approved/rejected/override) + `reviewer_reason` em `generated_prompts`; botão "Aceitar mesmo assim" grava `override` |
| Limiar de score configurável (ex: rejeitar se score < 7) | Alex ajusta o nível de exigência do revisor | LOW | Campo `rejection_threshold` em `ai_reviewer_config` |

#### Anti-Features

| Feature | Por que evitar | Alternativa |
|---------|---------------|-------------|
| Revisar cenários e roupas com IA | O pool de cenários/roupas é curado manualmente pelo Alex e não muda no fluxo diário — revisão seria redundante e cara | Revisão focada em falas e captions, que são gerados em volume e mudam toda sessão |
| Substituir dedup determinístico por IA | O engine de dedup é O(N) sem custo de tokens e cobre 100% dos casos de repetição literal. LLM como juiz de dedup primário adiciona latência e custo sem ganho proporcional | Manter dedup determinístico; IA revisora como camada semântica adicional |
| Revisão automática de todo o histórico no banco | Chamar LLM sobre centenas de falas existentes = custo alto de tokens para ganho pontual | Revisão ativa só sobre itens gerados na sessão atual |
| Score numérico granular (0-100) | Falsa precisão. Um score de 73 vs 74 não significa nada para um LLM não calibrado | Score em escala 0-10 com faixas semânticas (ex: <4 = rejeitar, 4-7 = revisar, >7 = aprovar) |

#### Onde no fluxo o revisor roda

O padrão LLM-as-judge inline tem três posicionamentos possíveis:

1. **Imediatamente após a geração, antes de salvar**: Alex vê o resultado do revisor junto com o item gerado. Pode aceitar, rejeitar ou fazer override antes de persistir. Custo: +1 chamada de LLM por geração. Latência: ~1-2s adicionais.
2. **Em batch ao final da sessão de geração**: Alex gera N itens, todos são salvos, e então o revisor roda em batch. Mais eficiente em tokens (1 chamada de contexto maior), mas itens ruins já estão no banco.
3. **On-demand (botão "Revisar" por item)**: Alex escolhe quando chamar o revisor. Controle máximo, sem latência automática.

**Recomendação para v4**: posicionamento 1 (inline, antes de salvar) para falas geradas pela IA; posicionamento 3 (on-demand) como opção complementar. O posicionamento 2 pode ser adicionado como modo "revisão em lote" no painel de Falas.

---

### Categoria D: Templates de Exportação

#### Table Stakes

| Feature | Por que é esperado | Complexidade | Notas |
|---------|-------------------|--------------|-------|
| Criar e nomear templates de exportação | Alex tem formatos diferentes para Flow, para notas pessoais, para passar para funcionário | LOW-MEDIUM | PB collection `export_templates` com campos `name`, `parts` (JSON array ordenado), `is_default`, `owner` |
| Escolher quais partes incluir/omitir (nome da página, slot, separador, cena, fala, legenda, roupa, wardrobe, technical_spec) | Controle granular do output sem editar código | MEDIUM | `parts` como array de objetos `{key, label, enabled, order}` onde `key` é um enum canônico das seções disponíveis |
| Ordenar as partes (drag-and-drop ou setas up/down) | A ordem importa — o Flow agent lê o prompt de cima para baixo | MEDIUM | Drag-and-drop com `@dnd-kit/sortable` (já é padrão React) ou setas up/down (mais simples, suficiente para 8-10 partes) |
| Marcar um template como padrão | O Alex usa 90% do tempo um único formato — não quer selecionar manualmente toda vez | LOW | Campo `is_default` booleano; ao exportar, usa o template padrão se nenhum selecionado |
| Trocar de template no momento do export (sem ir à página de config) | Troca rápida de formato sem sair do fluxo de produção | LOW | Dropdown de seleção de template no botão/menu de export. Exibe os templates disponíveis |
| O template vale para Markdown export E cópia para clipboard | Um mesmo template cobre ambos os casos de uso | LOW | `exportAsMarkdown` e `copyToClipboard` em `exportUtils.js` recebem o texto serializado pelo template — a serialização é independente do destino |

#### Differentiators

| Feature | Valor | Complexidade | Notas |
|---------|-------|--------------|-------|
| Separador configurável entre seções | Alex pode querer `---`, linha em branco, `\n\n`, ou nada entre partes | LOW | Campo `separator` por template ou por parte; default `\n\n` |
| Preview do template com dados reais | Alex vê exatamente como vai ficar antes de exportar | MEDIUM | Renderizar o template com o último prompt gerado; sem chamada de API — só serialização local |
| Modo "somente fala + legenda" (mobile-first clipboard) | Para copiar rapidamente só a fala e a legenda no celular sem o bloco VEO3 completo | LOW | É um template pré-configurado com 2 partes ativas; não precisa de feature especial — só criar o template e marcar como favorito |

#### Anti-Features

| Feature | Por que evitar | Alternativa |
|---------|---------------|-------------|
| Editor de template Markdown com variáveis Handlebars/Mustache | Poder de expressão desnecessário para 8-10 campos fixos; cria nova linguagem de template que Alex precisa aprender | Array ordenado de partes toggle-on/off é suficiente para 100% dos casos de uso conhecidos |
| Templates compartilhados entre usuários (Alex + funcionários) | Funcionários não exportam — só operam a fila. Templates são pessoais de quem usa o export | Sem compartilhamento; `owner` = alex; funcionários não veem a tela de templates |
| Exportar para Google Docs / Notion / Airtable via integração | Scope explodido; o fluxo atual de "copiar → colar no Flow" funciona bem | Clipboard é o destino correto; integrações podem vir em v5 se houver demanda real |

---

## Dependências entre Features

```
[Gestão de Prompts — editar system prompt]
    └──requires──> [PB collection ai_prompts]
                       └──requires──> [Express lê do PB em vez de constante hardcoded]

[Gestão de Modelos — configurar provedor]
    └──requires──> [PB collection ai_providers + ai_generation_config]
                       └──requires──> [Express instancia OpenAI com base_url dinâmica]

[IA Revisora — revisão inline]
    └──requires──> [Gestão de Modelos] (precisa de um provedor configurado para o revisor)
    └──depends-on-but-does-NOT-replace──> [Dedup determinístico existente]
    └──augments──> [Anti-repetição do generateSlotPrompt]

[Templates de Exportação]
    └──requires──> [PB collection export_templates]
    └──replaces──> [exportUtils.js hardcoded] (exportAsMarkdown + copyToClipboard passam a usar template)
    └──independent-of──> [Gestão de Prompts, Gestão de Modelos, IA Revisora]

[Preview do template Veo3 buildPrompt]
    └──requires──> [Edição do template buildPrompt habilitada]
    └──requires──> [fixture de dados para persona/cenário/fala/roupa]
```

### Notas de dependência

- **Templates de exportação são independentes**: podem ser implementados em paralelo com as outras três categorias; não bloqueiam nem são bloqueados.
- **IA Revisora depende de Gestão de Modelos**: o revisor precisa de um provedor configurado (pode ser o mesmo da geração ou um modelo mais barato dedicado para revisão). Se Gestão de Modelos for adiada, o revisor pode usar o OpenAI hardcoded como fallback temporário.
- **Gestão de Prompts + Express hot-reload**: hoje o Express carece `server.js` com as constantes hardcoded. Para que a edição de prompts reflita sem restart, o Express precisa ler do PB a cada request (ou ter um mecanismo de invalidação de cache). Restart do container é aceitável para v4 se hot-reload for complexo.
- **buildPrompt como template editável é a feature mais arriscada**: `buildPrompt` é código JS que interpola variáveis com lógica condicional (leanMode, speakerIsCompanion, etc.). Torná-lo um template de texto com placeholders requer definir quais condicionais são preservadas como lógica fixa e quais viram partes toggle-on/off. Não é impossível, mas é o item de maior risco de regressão.

---

## MVP Recommendation (v4.0)

### Lançar com (v4.0 core)

- [ ] **Gestão de Prompts — system prompts (4 tipos)** — editar + restaurar padrão; sem versionamento, sem preview LLM real
- [ ] **Gestão de Modelos — provedor por tipo de geração** — base_url + key + model por tipo; toggle enable/disable
- [ ] **IA Revisora — palavras proibidas + semântica de fala** — inline antes de salvar; score 0-10 + aprovado/rejeitado + justificativa; toggle on/off
- [ ] **Templates de exportação** — criar/nomear/ordenar partes/padrão; dropdown no export

### Adicionar após validação (v4.1)

- [ ] **Teste de conectividade de provedor** — botão "Testar conexão" na tela de config de modelos
- [ ] **Preview do template de exportação** — renderizar com último prompt antes de exportar
- [ ] **Override manual de rejeição do revisor** — aceitar item mesmo com score baixo
- [ ] **Revisão em batch (on-demand)** — revisar N falas já salvas no banco

### Deferir para v5+

- [ ] **buildPrompt como template editável** — alto risco de regressão; baixa frequência de edição
- [ ] **Variáveis/placeholders por arquétipo nos system prompts** — só se Alex realmente quiser
- [ ] **Fallback automático de modelo** — instabilidade de provedor é rara
- [ ] **Teste de output com chamada real de LLM na tela de edição de prompts**

---

## Feature Prioritization Matrix

| Feature | Valor para Alex | Custo de implementação | Prioridade |
|---------|----------------|----------------------|------------|
| Editar system prompts (4 tipos) | HIGH | MEDIUM | P1 |
| Configurar provedor/modelo por tipo | HIGH | MEDIUM | P1 |
| Toggle on/off IA revisora | HIGH | LOW | P1 |
| Checagem de palavras proibidas (determinística) | HIGH | LOW | P1 |
| Revisão semântica de falas (LLM) | HIGH | MEDIUM | P1 |
| Templates de exportação (criar/ordenar/padrão) | HIGH | MEDIUM | P1 |
| Restaurar padrão por prompt | MEDIUM | LOW | P1 |
| Exibir custo estimado por geração na UI | MEDIUM | LOW | P2 |
| Teste de conectividade de provedor | MEDIUM | MEDIUM | P2 |
| Preview do template de exportação | MEDIUM | MEDIUM | P2 |
| Override manual de rejeição | MEDIUM | MEDIUM | P2 |
| Revisão batch retroativa | LOW | MEDIUM | P3 |
| buildPrompt como template editável | LOW | HIGH | P3 |
| Fallback automático de modelo | LOW | HIGH | P3 |

---

## Fontes

- Análise direta de `api/server.js` (4 system prompts hardcoded, modelo gpt-4o-mini fixo) — HIGH confidence
- Análise direta de `src/lib/promptEngine.js` (`buildPrompt`, `generateSlotPrompt`, dedup multicamada) — HIGH confidence
- Análise direta de `src/lib/exportUtils.js` (exportAsMarkdown, copyToClipboard, exportAllAsMarkdown) — HIGH confidence
- Padrão LLM-as-judge / constitutional AI — OpenAI evals, Anthropic "model grading" docs, padrão amplamente documentado em literatura de MLOps — MEDIUM confidence (nenhuma fonte cobre exatamente este caso single-tenant)
- Padrão OpenAI-compatible endpoint (base_url + api_key + model) — documentação oficial OpenAI, Google Gemini API, OpenRouter — HIGH confidence

---
*Feature research para: v4.0 Gestão de Inteligência Artificial*
*Pesquisado: 2026-06-12*
