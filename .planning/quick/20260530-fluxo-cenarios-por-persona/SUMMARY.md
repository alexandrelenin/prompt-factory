---
type: quick
slug: fluxo-cenarios-por-persona
created: 2026-05-30
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
commit: 924d007
files_modified:
  - src/pages/BulkGenerator.jsx
  - src/lib/promptEngine.js
---

# Quick: Fluxo usa cenários da própria persona — concluído

## Problema corrigido
O filtro `s.persona_id === persona.id || !s.persona_id` misturava os cenários da persona com os 150
genéricos legados. Como 150 >> próprios, a escolha aleatória pegava genérico ~97% das vezes
(rancheiro Mateo caía em Ferrari/jato). A coerência do B-02 não chegava ao prompt final.

## Mudança (own-first com fallback)
3 pontos passam a usar SÓ os cenários da própria persona; caem nos genéricos apenas se a persona
ainda não tiver os seus:
- `BulkGenerator.jsx` caminho persona-only (~163) e por página (~247)
- `promptEngine.js` `generateRandomPrompt` (~192, usado no PromptGenerator single)

## Verificação
- `npm run build` (vite) OK.
- Simulação node: persona COM próprios → usa só os próprios; persona SEM próprios → 150 genéricos fallback. ✅
- Commit 924d007, push origin; deploy disparado via Coolify (deployment uu28ij2tv4kgmpjtng4aoom8).

## Teste (Alex)
Após deploy: Bulk Generator numa página cuja persona já tem cenários próprios (ex: Mateo, 5 cenários)
→ os prompts devem usar só os cenários do rancho/arquétipo dele, não Ferrari/jato.

## Fora de escopo (próximo)
Outfits (45) e speeches (597) ainda são legado do Weuker — aplicar o mesmo own-first / des-Weukerizar
fica para os próximos itens.
