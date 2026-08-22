# Parecer de revisão — PF-1 e PF-2

**Data:** 2026-08-15  
**Escopo:** diff real de `main..pf-1-doutrina-cta` e `main..pf-2-fix13`; nenhuma alteração, merge, push ou operação contra staging/prod foi feita nesta revisão.

## Evidências verificadas

- `git diff --check` sem erros nas duas branches.
- Simulação de merge PF-1 → PF-2 resolveu sem conflito (`git merge-tree --write-tree`).
- Build e todos os testes de `src/lib/__tests__` passaram nos worktrees das duas branches: PF-1, 9 arquivos (incluindo os 413 asserts de `generateCaption`); PF-2, 10 arquivos (incluindo os 39 asserts novos de `environmentGuard`).
- O mapa PF-2 tem 70 entradas únicas (39 `keep`, 17 `edit_desc`, 14 `reclassify`). Seus 31 registros alteráveis têm reverso um-a-um no mapa de rollback, com os campos antes/depois invertidos corretamente.

## PF-1 — Doutrina de CTA

**Veredito: APROVADO COM CORREÇÕES.**

O diff implementa a doutrina no piso real usado por `generateCaption`: os nove grupos, inclusive `fé` e `pega`, estão no bundle; os CTAs não interrogativos voltam a ser anexados às falas que já são perguntas; e a guarda do plano 010 continua coberta. O teste é contra o módulo empacotado por esbuild, não uma réplica. `generateCaption` continua atendendo seus três consumidores identificados (`buildPrompt`, `imageEngine` e o caminho de fallback/template).

O endpoint mantém compatibilidade com os registros legados de `cta_type='experiencia'`: só proíbe a geração nova. A enumeração usada no schema e no filtro pós-parse é a mesma. O PATCH de `ai_prompts` usa apenas PATCH in-place, grava `content` e `default_content`, relê para conferir byte a byte e exige `PF1_PROD_OK=sim` para escrever em produção. Está adequado e idempotente no resultado.

### Problemas

**Bloqueante**

- Nenhum no código da branch.

**Importante**

- O aceite de saída real da IA ainda não existe: o provider de staging está sem crédito. Os 413 asserts provam o catálogo determinístico, mas não provam que o modelo obedecerá ao factory/override. Isso impede promoção a produção, não o merge do código isoladamente.

**Menor**

- A branch remove `docs/plans/REVISAO-CODIGO-PF.handoff.md`, arquivo fora do escopo funcional e que contém a instrução de revisão. A remoção deve sair da branch antes da integração, salvo decisão explícita de aposentar o documento.

### Recomendação

Pode integrar PF-1 primeiro, depois de preservar o handoff. Em staging, antes de qualquer promoção, verificar o bundle servido, recarregar/ativar o provider e executar os aceites de legendas, falas, persistência no PocketBase e lote Bulk descritos no handoff. Produção continua dependente de aprovação explícita e do snapshot prévio.

## PF-2 — FIX 1/3

**Veredito: REJEITADO.**

O núcleo do `promptEngine` está correto: `camera_style`, disclaimer e `environment_guard` entram no prompt; a guarda é null-safe, usa os 11 valores reais de `TIME_OF_DAY_TO_BUCKET`, e a ordem lean/não-lean está testada contra o bundle real. A classificação também é coerente com a auditoria: sem spec ativa `vehicle`, manter os 26 cenários vehicle com linguagem selfie não cria conflito hoje; o rollback dos 31 ajustes é correto; e não inativar duplicatas sem investigar uso é a decisão prudente.

Contudo, há uma falha de proteção de produção no novo script de PATCH, suficiente para reprovar a integração até correção.

### Problemas

**Bloqueante**

- `scripts/pf2-fix-scenario-selfie.mjs` aceita qualquer `PB_URL` e executa escrita com apenas `--commit`. Com credenciais de produção e `PB_URL=https://prompt-factory-pb.readclarito.com`, o comando altera produção sem um gate técnico equivalente a `PF1_PROD_OK=sim`. O handoff exige aprovação do Alex, mas o código não a impõe. Deve recusar produção sem confirmação explícita e verificável, mantendo o dry-run como padrão.

**Importante**

- O caminho normal de exportação por template descarta o disclaimer e `camera_style`: `renderTemplate` classifica-os como `header`/`meta` e não os emite. Ele é usado em `GeneratedPrompts` e `ProductionQueue` quando há template selecionado. O novo teste (13) confirma e congela a perda; não a corrige. `environment_guard` sobrevive por acaso de ordenação, dentro do bloco técnico. Como disclaimer e estilo de câmera são requisitos novos do prompt entregue ao Veo, é preciso preservá-los no template ou deliberadamente redesenhar o contrato de exportação e sua paridade.

- A decisão de manter vehicle é válida somente enquanto não existir uma spec ativa `camera_type='vehicle'`. O JSON registra a condição, mas não há guarda operacional que impeça a criação dessa spec sem reauditar os 26 cenários. Registrar essa dependência como gate de cadastro/deploy ou cobri-la por teste/alerta antes da futura spec.

**Menor**

- Assim como PF-1, a branch remove `docs/plans/REVISAO-CODIGO-PF.handoff.md` sem relação com o escopo.

### Avaliação dos quatro achados do handoff

1. **`renderTemplate` descarta disclaimer/camera_style:** concordo com o diagnóstico, mas não com tratar apenas o teste como resolução; o teste hoje documenta uma perda material no caminho por template.
2. **Não há spec vehicle ativa:** concordo com não editar os vehicles agora. O fallback efetivo é selfie; a ressalva precisa virar proteção futura.
3. **Duplicatas editadas, não inativadas:** concordo. Sem consulta de uso recente e aprovação explícita, inativação seria uma alteração de estado indevida.
4. **35 `situational_character` em produção:** concordo que a validação visual de staging — incluindo esse tipo — é obrigatória antes de produção; o staging com dois registros não é amostra suficiente.

### Recomendação

Não integrar PF-2 até corrigir o gate de produção do script e decidir/implementar a preservação dos campos no export por template. Depois disso, integrar PF-2 após PF-1. Em staging: fazer dry-run do mapa, confirmar que reaplicação é no-op, validar prompts e 2–3 vídeos (ao menos um `situational_character`), e somente então considerar o PATCH de produção com novo dry-run, aprovação explícita e rollback disponível.

## Ordem e promoção

1. PF-1, após retirar a remoção acidental do handoff e completar os gates de staging; a falta de crédito bloqueia promoção, não a segurança do merge.
2. PF-2, somente após resolver os dois itens importantes acima, com prioridade para o gate de produção bloqueante.
3. Nunca promover apenas pelo verde da suíte: repetir em staging os aceites de saída do modelo/visual e validar conteúdo servido pelo deploy. Produção requer aprovação explícita, snapshot e dry-run sem drift.
