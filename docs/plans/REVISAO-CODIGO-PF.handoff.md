# REVISÃO DE CÓDIGO — PF-1 + PF-2 (codex)

**Data:** 2026-08-15 · **O que revisar:** código REAL entregue nas branches (não planos).
**Como:** rode no repo principal /home/alex/projects/prompt-factory:

```
git diff main..pf-1-doutrina-cta --stat
git diff main..pf-2-fix13 --stat
# revisão profunda por arquivo:
git diff main..pf-1-doutrina-cta -- src/lib/promptEngine.js api/server.js src/pages/Speeches.jsx src/lib/__tests__/generateCaption.test.js
git diff main..pf-2-fix13 -- src/lib/promptEngine.js api/server.js src/lib/__tests__/promptEngine.environmentGuard.test.js scripts/pf2-fix-scenario-selfie.mjs
```

## Contexto (verificado, não confie em doc)

- PF-1 (doutrina de CTA): 42 CTAs de piso reescritos para 1 ação (comentar), baixo esforço;
  grupos novos fé/pega; CAPTIONS_FACTORY novo (2050 B); VALID_CTA_TYPES sem 'experiencia';
  commentFocus novo no /api/generate-speeches; regra de anexação corrigida (fala com "?"
  volta a ter CTA). Testes: 413 asserts (baseline 21). PATCH ai_prompts aplicado SÓ em staging
  (content+default_content, byte a byte). Prod intacta.
- PF-2 (FIX 1/3): camera_style emitido (era dead code), buildEnvironmentGuard novo (11 valores
  TIME_OF_DAY_TO_BUCKET), disclaimer 100% fictional, SCENARIOS_FACTORY sem "selfie em tudo".
  Dados: auditoria achou que NÃO existe spec vehicle ativa → conflito real era só movement
  (31 cenários) — PATCH aplicado em staging com mapa auditável + rollback. Prod intacta.

## O que verificar (por branch)

1. **Correção e segurança:** os diffs implementam o que os handoffs dizem? (leia
   docs/plans/PF1-execucao-handoff.md e PF2-execucao-handoff.md no worktree correspondente)
2. **Regressões não vistas:** PF-1 mexeu em generateCaption (usado em 3 lugares? export?);
   PF-2 mexeu na ordem dos blocos do prompt (quebra o parser do export? teste (13) cobre?).
3. **Testes:** os asserts novos provam o comportamento real (bundle, não réplica)? Algo
   importante ficou sem teste?
4. **Falhas de segurança/estado:** algo toca prod sem gate? PATCH script idempotente?
   rollback correto?
5. **Os 4 achados da PF-2** (renderTemplate descarta disclaimer/camera_style; sem spec
   vehicle; duplicatas editadas; prod 35 situational_character) — concorda com a decisão do
   agente (congelar via teste vs mudar)?

## Saída

Parecer por branch em docs/plans/REVISAO-CODIGO-PF-2026-08-15.md:
- Veredito: APROVADO | APROVADO COM CORREÇÕES | REJEITADO (por branch)
- Lista de problemas por severidade (bloqueante / importante / menor)
- Recomendação: pode mergear na main? ordem de merge (PF-1 antes de PF-2?) e o que testar
  em staging antes de prod.

REGRAS: NÃO altere código. NÃO faça merge. Só leia, teste (se precisar, num worktree
separado) e escreva o parecer.
