# DESPACHO — PF-2 FIX 1/3 (para o claude CODAR)

**Worktree:** /home/alex/projects/pf2 (branch pf-2-fix13)
**Referência técnica aprovada:** /home/alex/projects/pf2/docs/plans/PF2-fix1-3-cenario-spec.plan.md
**Parecer final:** /home/alex/projects/pf2/docs/plans/REVISAO-PF-2026-08-15.md (APROVADO)

## Prompt para colar no claude

```
Você vai IMPLEMENTAR a tarefa PF-2 (FIX 1/3) no prompt-factory, neste worktree
(/home/alex/projects/pf2, branch pf-2-fix13).

REQUISITOS (alto nível):
1. FIX 1 — casar a spec técnica com o cenário: ~76 cenários ativos têm linguagem de
   selfie ("camera held at selfie angle", "films himself") mas recebem spec Cinematic
   Walk/vehicle. Corrigir a seleção (pickCompatibleTechSpec) e/ou os dados.
2. FIX 3 — injetar environment_type (indoor/outdoor) e time_of_day do cenário no prompt
   Veo3 (anti-alucinação de clima), via buildEnvironmentGuard, inclusive em leanMode.
3. Emitir **camera_style:** no prompt (hoje é dead code — computado mas nunca emitido).
4. Adicionar o disclaimer "100% fictional character" no cabeçalho do prompt.
5. Corrigir o SCENARIOS_FACTORY (api/server.js) para não pedir "encuadre selfie" em
   cenário não-solo.
6. DADOS: identificar os ~76 cenários conflitantes (query no PB) e propor PATCH por caso
   — só PATCH in place, NUNCA wipe (ids c_<id> compartilhados com autopost). Aplicar em
   STAGING, não em prod, sem aprovação explícita.

Critérios de aceite: (a) todo prompt gerado tem camera_style, environment_guard e
disclaimer; (b) nenhum cenário ativo com linguagem selfie recebe spec walk/vehicle;
(c) testes do módulo REAL via bundle esbuild (padrão generateCaption.test.js — NÃO
existe npm run test; loop: node src/lib/__tests__/*.test.js); (d) TIME_OF_DAY_TO_BUCKET
tem 11 valores — usar o mapa real como fonte única; (e) ordem final dos blocos correta
em lean e não-lean.

CONSULTE o plano aprovado PF2-fix1-3-cenario-spec.plan.md para o detalhe técnico e siga-o.
O parecer REVISAO-PF-2026-08-15.md seção PF-2 tem o veredito.

REGRAS:
- Trabalhe SÓ no worktree /home/alex/projects/pf2, na branch pf-2-fix13.
- Commit na branch conforme avança. NÃO faça merge, NÃO faça push.
- NÃO toque em produção sem aprovação explícita.
- NÃO altere nada fora do escopo PF-2 (não toque em captionTemplates/doutrina de CTA —
  isso é PF-1, outro agente).
- Ao terminar: escreva docs/plans/PF2-execucao-handoff.md com o que mudou (arquivos/linhas),
  testes rodados e o que falta (gates de staging/prod).
```
