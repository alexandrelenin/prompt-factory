# Os diagramas do processo

Três níveis do mesmo mapa. A prosa que manda é [`../PROCESSO.md`](../PROCESSO.md);
estes arquivos são a vista.

| Arquivo | Nível | Envelhece quando |
|---|---|---|
| `N1-etapas.mmd` | as 7 etapas + 2 trilhas de apoio, **sem nome próprio** | o negócio muda |
| `N2-passos.mmd` | os 41 passos dentro das etapas, ainda genéricos | o jeito de operar muda |
| `N3-instancia-hoje.mmd` | quem faz cada passo hoje, em que máquina, com que número | trocamos de host, app ou volume |

## Como editar

Cole o conteúdo em `mermaid.live`, no Mermaid Chart, no Obsidian ou na extensão do VS Code.

- **o texto de cada caixa está entre aspas**; `<br/>` quebra a linha dentro dela;
- no N3, a **última linha de cada caixa diz quem faz** — costuma ser o primeiro alvo de correção;
- **a cor vem das classes no fim do arquivo.** Para mudar o estado de um passo, mova o id dele de
  uma linha `class` para outra;
- os estados são: `auto` (roda sozinho), `pessoa` (a cada lote), `pausado` (cumpriu o papel, roda
  por onda), `quebrado` (não funciona ou não existe) e `externo` (fora da nossa vista).

> ⚠️ **Se der `Parse error on line 1: %%%%flowchart`** — a cópia perdeu as quebras de linha e os
> comentários do topo colaram uns nos outros. Por isso estes arquivos **começam direto no**
> **`flowchart`**, sem bloco de comentário no topo: cole de novo a partir do arquivo, não do
> texto renderizado.

## O que cada diagrama afirma

### N1 — as etapas

- Este diagrama descreve COMO A OPERAÇÃO FUNCIONA, não como ela está
- montada hoje. Ele continua válido se mudarmos de máquina, trocarmos de
- app, dobrarmos o número de páginas ou trocarmos a rede de anúncio.
- - nomes próprios (morgana, yesbot, 9 páginas) NÃO entram aqui — vão no N3
- - se uma caixa daqui deixar de existir, o modelo mudou de verdade
- N2-passos.mmd = os passos dentro de cada etapa
- N3-instancia-hoje.mmd = quem faz cada passo hoje, em qual máquina

### N2 — os passos

- Cada etapa do N1 vira uma sequência de passos. Continua sem nomes
- próprios: um passo é uma coisa que ALGUÉM OU ALGO precisa fazer, não
- o app que faz. Quem faz cada um está no N3.
- COMO EDITAR: acrescente, remova ou reordene passos dentro de cada
- subgraph. Se um passo não existe na nossa operação, deixe-o aqui mesmo
- assim — o N3 é que dirá "não temos".

### N3 — a instância de hoje

- Os mesmos passos do N2, agora com QUEM FAZ, EM QUE MÁQUINA e COM QUE
- NÚMERO. É o único dos três que envelhece: qualquer mudança de host,
- app ou volume invalida uma caixa daqui — e nenhuma do N1/N2.
- COR = ESTADO:  verde = roda sozinho | âmbar = pessoa a cada lote
- vermelho = quebrado ou inexistente | roxo = fora da nossa vista
- azul = cumpriu o papel e está pausado por decisão
- ATENÇÃO: pausado NÃO é quebrado. Passo episódico (por estoque ou por
- propriedade) fica parado entre as ondas — e isso é o funcionamento normal.
