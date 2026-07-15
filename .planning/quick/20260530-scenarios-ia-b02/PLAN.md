---
type: quick
slug: scenarios-ia-b02
created: 2026-05-30
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
files_modified:
  - api/server.js
  - src/pages/Scenarios.jsx
---

# Quick (B-02): Scenarios com IA por arquétipo + endpoint

## Decisões (Alex, 2026-05-30)
- Geração POR arquétipo/persona (cenários coerentes com cada persona; salva com persona_id).
- Só o botão (Alex gera testando pela UI; sem one-shot meu).
- Manter os 160 cenários atuais (não deletar).

## Implementação
1. **api/server.js** — novo endpoint POST /api/generate-scenarios (espelha /api/generate-speeches):
   gpt-4o-mini, system prompt de "director de arte/cinematógrafo de Reels 9:16 para Veo3"; recebe
   persona (name/archetype via appearance/nationality) + quantity + existingScenarios (anti-repetição);
   retorna JSON [{scenario_name, scenario_description (EN cinematográfico), environment_type, time_of_day, visual_mood}].
2. **src/pages/Scenarios.jsx** — botão "Gerar com IA" no header + modal inline (padrão Speeches):
   seletor de persona (ativas) + quantidade → fetch endpoint → salva direto via addItem('scenarios', ...)
   com persona_id = persona escolhida, scenario_code único (persona_code + sequencial), status active →
   refetch + resultado (N gerados / custo).

## Verificação
- node -c no server; npm run build (vite); endpoint testado com curl (estrutura JSON) se viável.
- Alex valida gerando pela UI depois do deploy.

## Fora de escopo
One-shot de cenários; preview separado (segue padrão gera-e-salva do Speeches); mexer nos 160 atuais.
