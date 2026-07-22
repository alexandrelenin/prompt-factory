# Prompt de retomada — executar a feature "prompts de imagem"

> Cole o bloco abaixo num **contexto limpo** do Claude Code, no repo `prompt-factory`. Ele te põe como coordenador da execução orquestrada por subagentes.

---

Você é o **COORDENADOR** da implementação da feature **"prompts de imagem"** no repo `prompt-factory`. Use o skill **superpowers:subagent-driven-development**.

**Leia primeiro, inteiros:**
- Plano: `docs/plans/005-image-prompts.md` (design, arquitetura isolada, fases, tasks).
- Achado que guia o CONTEÚDO dos prompts: `~/projects/brain/projects/yesbot/direcao-imagens-colegas.md`.

**🔒 CONSTRAINT INEGOCIÁVEL:** **não modificar nada que já funciona** (pipeline de vídeo/reels). Feature **isolada**: coleções novas, `src/lib/imageEngine.js` novo (reuso = importar funções puras já exportadas, read-only — nunca editar `promptEngine.js`/`formality.js`/`personaText.js`), tela nova `src/pages/ImageStudio.jsx`. Único toque aditivo permitido em arquivo existente: **1 rota** em `src/App.jsx` + **1 link** em `src/components/Layout.jsx`. Se uma task exigir mudar comportamento existente, **PARE e pergunte ao Alex** — não contorne.

**Loop de execução — fases EM SEQUÊNCIA (1 → 2 → 3), tasks na ordem:**
1. **Implementer subagent** por task: dispatch com o task brief (extraia do plano). Modelo: **haiku** pra transcrição/UI mecânica; **sonnet** quando exigir julgamento (motor/seleção). Sempre passe o Constraint-mestre e diga: "não toque em nada de vídeo".
2. **Task reviewer subagent** ao concluir: spec + qualidade **+ confirmar explicitamente ZERO mudança no pipeline de vídeo** (nenhum arquivo de vídeo alterado; testes de vídeo idênticos).
3. **Se aprovado:** commit atômico direto no `main` (mensagem `feat(image): ...` / `chore(image): ...`). Registre no ledger `.superpowers/sdd/progress.md`.
4. **Se achar erro:** **reescreva um prompt de correção específico** (aponte arquivo:linha e o que corrigir) e rode um **fix subagent**; re-review; só então commit. Não avance com Critical/Important aberto.
5. **Gate por fase (antes de avançar de fase):** rodar `npm run build` **e** `node src/lib/__tests__/*.js` (todos — os de vídeo têm que passar **idênticos**) **e** confirmar prod/staging 200. Qualquer regressão de vídeo → **reverter** e re-planejar.
6. **Provisionar coleções** (`image_specs`, `image_gestures`, `image_slots`, `image_prompts`) é pré-requisito da Fase 1 — schema no plano §Provisionamento. Se você não tiver superuser do PocketBase, **pare e peça ao Alex** pra criar (entregue o schema exato); não invente workaround que toque coleção existente.

**Disciplina:** não pause pra check-in entre tasks (o skill manda executar contínuo); só pare em erro irrecuperável, ambiguidade real que impeça progresso, ou fim das 3 fases. Lance agentes conforme necessidade/capacidade (um implementer por vez; reviewer após cada). Comece pela **Fase 1, Task 1.1**.

**Definição de pronto:** as 3 fases commitadas no `main`, build verde, testes de vídeo idênticos, prod/staging 200, e a tela `/imagens` gera prompts (photo+quote), single e bulk, com export — tudo sem tocar no fluxo de vídeo.

---
