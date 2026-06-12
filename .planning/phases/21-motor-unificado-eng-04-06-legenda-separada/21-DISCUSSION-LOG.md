# Phase 21: Motor Unificado (ENG-04..06 + legenda separada) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-12
**Phase:** 21-motor-unificado-eng-04-06-legenda-separada
**Areas discussed:** Separação da legenda, Toggle Legenda IA, Aviso de conflito manual

---

## Separação da legenda

| Option | Description | Selected |
|--------|-------------|----------|
| final_prompt sem legenda (Recomendado) | Só o texto do prompt Veo3; caption em campo separado | ✓ |
| final_prompt mantém a legenda | Continua com tudo + caption duplicado para query/export | |

**User's choice:** final_prompt sem legenda

---

| Option | Description | Selected |
|--------|-------------|----------|
| Dois textareas empilhados | Prompt em cima, Legenda embaixo, cada um com botão Copiar | ✓ |
| Campo único com separator visual | | |
| Você decide | Claude escolhe o layout | |

**User's choice:** Dois textareas empilhados

---

| Option | Description | Selected |
|--------|-------------|----------|
| Retorna { prompt, caption } (Recomendado) | buildPrompt() muda de string para objeto | ✓ |
| buildPrompt fica só texto, novo buildCaption() separado | Dois exports distintos | |

**User's choice:** Retorna { prompt, caption }

---

## Toggle Legenda IA

| Option | Description | Selected |
|--------|-------------|----------|
| Caption template já preenchido (Recomendado) | buildPrompt() retorna { prompt, caption } via generateCaption(speech); sem chamada à API | ✓ |
| Textarea vazio | Caption fica em branco até o usuário ativar o toggle IA | |

**User's choice:** Caption template já preenchido

---

| Option | Description | Selected |
|--------|-------------|----------|
| Chama o endpoint já na Phase 21 (sem auth) | POST /api/generate-captions sem Bearer por enquanto | ✓ |
| Só a UI na Phase 21 (Recomendado) | Phase 22 conecta o endpoint real com Bearer token | |

**User's choice:** Chama o endpoint já na Phase 21 (sem auth)
**Notes:** Usuário escolheu a opção NÃO-recomendada — decidiu conectar o endpoint já na Phase 21 sem auth, sabendo que Phase 22 adiciona o Bearer.

---

| Option | Description | Selected |
|--------|-------------|----------|
| Só o Gerar Prompt manual (Recomendado) | Random Generate sempre usa template | ✓ |
| Ambos (Manual e Random) | Toggle IA afeta qualquer geração | |

**User's choice:** Só o Gerar Prompt manual

---

| Option | Description | Selected |
|--------|-------------|----------|
| Junto ao textarea da Legenda (Recomendado) | Toggle como label ao lado do título "Legenda" | ✓ |
| No header da página | Junto ao botão Random Generate | |
| Você decide | Claude escolhe o posicionamento | |

**User's choice:** Junto ao textarea da Legenda

---

## Aviso de conflito manual

| Option | Description | Selected |
|--------|-------------|----------|
| Intensidade da fala fora do slot (Recomendado) | Promover checkAlerts 'info' → 'warning'; cenas/roupas não têm intensidade própria | ✓ |
| Roupa fora da formalidade do slot | dress_code vs formality_target do slot | |
| Ambos (fala + roupa vs slot) | Dois tipos de conflito | |

**User's choice:** Intensidade da fala fora do slot

---

| Option | Description | Selected |
|--------|-------------|----------|
| Só ao clicar Gerar Prompt | Mesmo padrão atual do checkAlerts | |
| Ao mudar a fala (Recomendado) | useEffect reativo no selectedSpeechId + selectedSlot | ✓ |

**User's choice:** Ao mudar a fala (reativo)

---

| Option | Description | Selected |
|--------|-------------|----------|
| Sim, promover para type:'warning' (Recomendado) | Aviso amarelo com AlertTriangle — consistente com Success Criteria #2 | ✓ |
| Não, manter type:'info' | Permanece azul/neutro | |

**User's choice:** Promover para type:'warning'

---

## Claude's Discretion

Nenhuma área ficou ao critério do Claude — todas as decisões foram explicitamente feitas pelo usuário.

## Deferred Ideas

- **Bearer token no endpoint de caption**: Phase 22 (OPS-05)
- **Conflito dress_code/formalidade do outfit vs slot**: considerado mas fora do escopo — slot defaults não têm `formality` preenchido
