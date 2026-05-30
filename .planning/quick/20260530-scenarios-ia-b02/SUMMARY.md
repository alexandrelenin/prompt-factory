---
type: quick
slug: scenarios-ia-b02
created: 2026-05-30
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
commit: 219757c
files_modified:
  - api/server.js
  - src/pages/Scenarios.jsx
---

# Quick (B-02): Scenarios com IA por arquétipo — concluído (aguardando deploy)

## O que foi feito
- **api/server.js**: endpoint POST `/api/generate-scenarios` (espelha `/api/generate-speeches`),
  gpt-4o-mini, system prompt de diretor de arte/cinematógrafo de Reels 9:16 (Veo3). Input:
  `{quantity, persona:{persona_name, archetype, nationality}, existingScenarios[]}`. Output JSON
  `[{scenario_name, scenario_description(EN), environment_type, time_of_day, visual_mood}]`.
- **src/pages/Scenarios.jsx**: botão "Gerar com IA" + modal inline (padrão Speeches). Escolhe persona
  ativa + quantidade → fetch endpoint → salva direto via `addItem('scenarios', ...)` com
  `persona_id` = persona escolhida e `scenario_code` único (`{persona_code}-S{n}`), status active →
  refetch + resultado (N gerados / custo). Mantém os 160 cenários atuais.

## Verificação
- `node -c api/server.js` OK; `npm run build` (vite) OK.
- Commit 219757c, push origin (alexandrelenin).
- **Deploy disparado via Coolify API** (UUID nlcuerhphhsx5colix4qteam, deployment ynv4cjtujbhvly5o5lvkugpw)
  com aprovação do Alex — endpoint subiu (HTTP 200).
- **Endpoint testado de ponta a ponta** (persona Mateo/rancheiro, qty=2): gerou cenários coerentes
  com o arquétipo (campo ao pôr do sol, celeiro rústico), descrição cinematográfica EN com framing
  selfie, variando env/time/mood. Custo ~$0.0002. (teste só gerou, não salvou no banco.)

## Próximo / teste (Alex)
- Após o deploy subir: tela Scenarios → "Gerar com IA" → escolher persona (ex: Mateo/rancheiro) →
  Gerar → conferir cenários coerentes salvos com persona_id. Hard-refresh (Ctrl+Shift+R).
- Itens seguintes da ordem do dia: botão "Gerar com IA" na tela Personas (+ /api/generate-personas);
  reorganizar o fluxo de geração (priorizar cenários da própria persona no Bulk Generator, já que
  agora há cenários por arquétipo).
