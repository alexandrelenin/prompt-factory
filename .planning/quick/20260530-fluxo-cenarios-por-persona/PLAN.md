---
type: quick
slug: fluxo-cenarios-por-persona
created: 2026-05-30
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
files_modified:
  - src/pages/BulkGenerator.jsx
  - src/lib/promptEngine.js
---

# Quick: Fluxo de geração usa cenários da própria persona (genérico só de fallback)

## Problema
Filtro atual `scenarios.filter(s => s.persona_id === persona.id || !s.persona_id || ...)` mistura os
cenários da persona com os 150 genéricos legados. Como 150 >> poucos próprios, a geração escolhe
genérico ~97% das vezes → rancheiro cai em Ferrari/jato (incoerente).

## Decisão (Alex, 2026-05-30)
Usar SÓ os cenários da própria persona; cair nos genéricos apenas se a persona ainda não tiver os seus.

## Mudança (3 pontos)
- BulkGenerator.jsx ~163 (caminho persona-only) e ~247 (caminho por página): own-first com fallback.
- promptEngine.js ~192 (generateRandomPrompt, usado no PromptGenerator single): idem.

Padrão:
```
const own = scenarios.filter(s => s.persona_id === persona.id [&& active])
const pool = own.length ? own : scenarios.filter(s => !s.persona_id || s.persona_id === 'all' [&& active])
```

## Verificação
- npm run build (vite); checagem lógica (rancheiro com cenários próprios não pega genérico).
- Alex testa no Bulk Generator após deploy.

## Fora de escopo
Outfits e speeches ainda são legado do Weuker (mesmo padrão own-first fica para depois).
