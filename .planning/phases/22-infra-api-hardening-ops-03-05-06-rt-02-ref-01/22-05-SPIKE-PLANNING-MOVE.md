# Spike: Atrito de Mover `.planning/` para o Repo do App

**Executado:** 2026-06-12
**Plano:** 22-05 Task 1
**Requisito:** OPS-06 (D-13)

---

## Veredicto: ALTO

Mover `.planning/` do repo `prompt-factory-db` para `prompt-factory` exigiria:
- Atualização de **155 ocorrências** de caminhos absolutos hardcoded em 57 arquivos
- Perda das memórias do projeto Claude acumuladas em todo o v3 (atadas ao path `-home-alex-projects-prompt-factory-db`)
- Desconexão entre CLAUDE.md (permanece em `prompt-factory-db`) e o working tree do GSD
- Nenhum mecanismo automático de re-resolução para os planos ainda pendentes (22-01, 22-02, 22-04, 23-02)

---

## Item 1 — Caminhos Absolutos

**Método:** `grep -r "/home/alex/projects/prompt-factory-db" .planning/ --include="*.md"`

| Categoria | Arquivos afetados | Ocorrências |
|-----------|-------------------|-------------|
| Referências a `.planning/` (leitura de contexto em `read_first`, `@`-refs, `<verify>`) | 57 | 132 |
| Referências a arquivos do repo fora de `.planning/` (ex.: `22-04-PLAN.md` → `deploy/refresh/`) | incluídos nos 57 acima | 23 |
| **Total de ocorrências de caminhos absolutos** | 57 arquivos | **155** |

**Origem:** o GSD planner gera `read_first` e `<verify>` com paths absolutos no momento da criação do plano (fase de planning). Não há mecanismo de substituição automática — cada path precisaria de edição manual ou sed.

**Arquivos com maior número de referências absolutas:**
- `22-01-PLAN.md` — 10 ocorrências
- `22-04-PLAN.md` — 8 ocorrências
- `19-01-PLAN.md` / `19-05-PLAN.md` — 10–13 ocorrências cada
- `22-PATTERNS.md` — 4 ocorrências (inclui paths de arquivos de código)

**Planos ainda PENDENTES de execução com caminhos absolutos:**
- `22-01-PLAN.md` (10 refs), `22-02-PLAN.md` (5 refs), `22-04-PLAN.md` (8 refs) — todos na fase 22
- `23-02-PLAN.md` (2 refs) — fase 23
- Total de planos pendentes com paths que quebrariam: **4 de 5 pendentes**

---

## Item 2 — Como o GSD Resolve `.planning/`

**Método:** inspeção do source `gsd-sdk/sdk/dist/query/helpers.js` (`findProjectRoot`)

O SDK usa `findProjectRoot(cwd)` com a seguinte lógica (verificada no source):

1. Se o `cwd` já contém `.planning/` → retorna `cwd` como raiz (caso mais comum)
2. Sobe na árvore de diretórios até 10 níveis:
   - Se um pai tem `.planning/config.json` com `sub_repos` listando o segmento atual → usa o pai
   - Se `.planning/config.json` tem `multiRepo: true` E há `.git` no caminho → usa o pai
   - Heurística: pai tem `.planning/` AND há `.git` em algum ancestor → usa o pai
3. Se nenhum critério bater → retorna `cwd` sem alteração

**Impacto do move:**

Se `.planning/` for movido para `prompt-factory`:
- Ao rodar `/gsd:*` com cwd em `prompt-factory` → SDK acha `.planning/` corretamente (caso 1)
- Ao rodar `/gsd:*` com cwd em `prompt-factory-db` → SDK **não acharia** a `.planning/` porque:
  - `prompt-factory-db` é **irmão** de `prompt-factory` (ambos em `/home/alex/projects/`), não filho
  - O heurístico sobe para `/home/alex/projects/` → não há `.planning/` ali → falha silenciosamente e retorna `cwd` = `prompt-factory-db`
  - O GSD criaria um NOVO `.planning/` vazio em `prompt-factory-db` no primeiro uso

**Solução teórica disponível:** usar `--project-dir /home/alex/projects/prompt-factory` em todos os comandos `gsd-sdk query`, mas isso exigiria modificar todos os templates e prompts de execução que são gerados com o cwd atual.

**Sem `sub_repos`:** o `config.json` do projeto não tem `sub_repos` configurado — o mecanismo de resolução multi-repo não está ativo. Para funcionar, seria necessário adicionar `sub_repos: ["prompt-factory-db"]` ao `config.json` do `prompt-factory`, mas isso só cobriria o SDK, não as invocações de Claude Code que usam o CLAUDE.md e o cwd do terminal.

---

## Item 3 — Tamanho e Compatibilidade com o `.git` do Destino

**Tamanho real:** 2.6 MB (173 arquivos)

O `.git` do `prompt-factory` aguenta tranquilamente 2.6 MB de arquivos Markdown. Não há preocupação técnica aqui — repositórios Git tipicamente gerenciam gigabytes de código. **Este item é trivial e não representa atrito.**

---

## Item 4 — Conflito de `.planning/` no Destino

**Verificado:** `ls /home/alex/projects/prompt-factory/.planning`

```
NO CONFLICT: .planning does not exist in prompt-factory
```

O repo `prompt-factory` **não tem** `.planning/` — não há conflito de nomes ou merge de estruturas. Este item também não representa atrito.

---

## Item 5 — Impacto no Working Directory e Contexto do Agente

**CLAUDE.md:** O `CLAUDE.md` do projeto (em `prompt-factory-db/CLAUDE.md`) contém toda a stack, convenções e contexto do projeto. Se o agente executar com cwd em `prompt-factory`, o Claude carregaria o CLAUDE.md do `prompt-factory` (que não existe hoje — `echo "no CLAUDE.md in prompt-factory"`), perdendo todo o contexto.

**Memórias do projeto:** As memórias acumuladas do Claude (23 entradas em `/home/alex/.claude/projects/-home-alex-projects-prompt-factory-db/memory/MEMORY.md`) estão atadas ao path literal do projeto. Se o agente trabalhar em `prompt-factory`, usaria o diretório `/home/alex/.claude/projects/-home-alex-projects-prompt-factory/`, que **não existe**. Todo o contexto acumulado no v3 (credenciais PB, gotchas de filtros, smoke test users, padrões de deploy) estaria inacessível.

**Impacto prático:** Os planos PENDENTES (22-01, 22-02, 22-04, 23-02) foram escritos com cwd = `prompt-factory-db`. Executá-los de dentro de `prompt-factory` requereria:
1. Adaptar todos os `<verify>` e `read_first` com paths absolutos (155 ocorrências)
2. Replicar ou redirecionar o CLAUDE.md para o novo cwd
3. Migrar ou duplicar o MEMORY.md

---

## Item Adicional — Visibilidade do Repo Destino (T-22-18)

O repo `prompt-factory` é **privado** (`gh repo view alexandrelenin/prompt-factory --json visibility → PRIVATE`). Mover `.planning/` para lá não exporia o histórico de planejamento publicamente. Ameaça T-22-18 mitigada por design.

---

## Classificação do Atrito

| Critério | Status |
|----------|--------|
| `git mv` + ajuste de poucos paths | **FALHA** — 155 ocorrências em 57 arquivos |
| GSD continua achando `.planning/` | **FALHA** — repos são irmãos, não pai/filho; `sub_repos` não configurado |
| Conflito de `.planning/` no destino | OK — sem conflito |
| Tamanho | OK — trivial |
| Memórias Claude preservadas | **FALHA** — atadas ao path `-home-alex-projects-prompt-factory-db` |
| CLAUDE.md acessível | **FALHA** — `prompt-factory` não tem CLAUDE.md |
| Planos pendentes executáveis sem edição | **FALHA** — 4 de 5 planos pendentes com paths absolutos quebrados |

**Classificação: ALTO**

Critério explícito do plano: "ALTO = quebra comandos GSD, exige refactor de muitos paths absolutos, ou há `.planning/` conflitante no destino." — os dois primeiros critérios são atendidos (GSD não resolveria, 155 paths absolutos a corrigir).

---

## Recomendação

**Deferir OPS-06 para v4.**

Razões:
1. A execução ainda na fase 22 não é viável sem corrigir 155 ocorrências de paths hardcoded — trabalho que excede em muito o valor entregue (mover 2.6 MB de planejamento)
2. O mecanismo nativo de `sub_repos` do SDK poderia resolver a descoberta do `.planning/`, mas o CLAUDE.md e o MEMORY.md continuariam atados ao path do `prompt-factory-db` — seriam necessárias ações manuais adicionais fora do escopo do SDK
3. Fases 22-01, 22-02, 22-04 e 23-02 estão pendentes com paths que quebrariam imediatamente
4. O benefício (versionamento do `.planning/` no remote do app) é real mas não urgente — os dados de planejamento são de valor histórico, não operacional
5. D-13 (CONTEXT.md) prevê exatamente este cenário: "deferir para v4 sem bloquear o resto da fase"

**Caminho de menor resistência para v4:** ao iniciar v4, o Opus pode regerar os planos com cwd correto (prompt-factory), adicionando `sub_repos: ["prompt-factory-db"]` no `config.json` e migrando o CLAUDE.md. Os planos v3 que já foram executados (SUMMARYs existentes) ficam em `prompt-factory-db` como arquivo histórico — apenas o `.planning/` ativo de v4 estaria no repo com remote.
