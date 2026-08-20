# HANDOFF — estudo comparativo da esteira (Weuker × nosso)

**Aberto:** 2026-08-19 · **Estado:** estudo **concluído e commitado**; três decisões pendentes.
**Documento-mãe:** `docs/plans/ESTEIRA-COMPARATIVO-2026-08-19.md` (447 linhas, commit `fdcc352`).
**Antecedentes:** `ESTUDO-YESBOOSTER-2026-08-18.md` e `RASTREIO-APP-YESBOOSTER-2026-08-18.md`.

> **Leia primeiro isto se estiver com pressa:** o estudo está pronto e não precisa ser refeito. O
> que falta são **três decisões do Alex** (§4) e depois transformar a fila P1..P6 em planos de
> implementação (§5). O desvio para a máquina `artur` (§3) foi consequência de uma decisão do
> estudo — separar a higienização — e não é assunto novo.

---

## 1. O que este estudo é

Comparativo **item a item** da esteira inteira — prompts/legendas → vídeo → higienização →
agendamento/postagem → mensageria/métricas — entre o app do Weuker (`yesmidia`/yesbooster) e o
nosso conjunto (prompt-factory + yesbot). Estrutura: espinha por estágio, apêndices tela a tela dos
dois lados com veredito por linha, e capacidades transversais fechando.

**Fronteira que o Alex definiu e que o documento usa:** o **yesbot** faz mensagens e postagem; o
**prompt-factory** gera prompts e legendas.

**Regra de conduta observada:** leitura pura no servidor dele. Nada escrito, movido ou disparado no
app do Weuker, em nenhum momento.

---

## 2. As conclusões (não precisam ser reabertas)

1. **Postagem × mensageria NÃO precisam de hosts separados.** Medido em 19/08: host do yesbot com
   8 vCPU/23 GB, load 0.32, os três processos PM2 a **0% de CPU e 64 MB cada**. As duas cargas são
   I/O. A separação que compra algo já existe: filas BullMQ distintas, worker `yesbot-autopost`
   dedicado e prioridade explícita `publish=1 / stage=10`.
2. **A fronteira que exige máquina própria é higienização × todo o resto.** O ffmpeg é o único
   consumidor real de CPU da esteira — e é o estágio que ainda não temos.
3. **Não fundir a geração dentro do yesbot.** Os dois ganhos reais da fusão não exigem fusão: o
   passo manual de exportação some publicando o manifesto por código, e a atribuição fecha pelo
   `code` que já existe dos dois lados. Fundir faria a parte de menor risco (geração, que muda toda
   semana) ditar o ritmo de deploy do host que manda DM real.
4. **A fila priorizada P1..P6** está no §6 do documento-mãe. P1 e P2 são independentes entre si;
   P6 depende de P3.

---

## 3. Por que desviamos para o `artur` (e o que mudou lá)

A decisão 2 acima obrigou a escolher **em qual máquina** a higienização roda. Isso virou um
levantamento do parque inteiro, e dentro dele o `artur` apareceu com problema.

**Escolha final: `morgana`** (`10.0.0.160`, ThinkPad T440p, i5-4300M, HDD 7200 rpm, ociosa).
Recusadas com razão registrada no §4 do documento-mãe: druska (40 containers de staging), artur
(disco 5400 rpm e 81% cheio), desklime (CPU mais fraca — fica como **reserva declarada**), Contabo
(é a prod, load 2.46), runcloud (**é máquina do Weuker**, não nossa).

**O que foi feito no artur, com autorização explícita do Alex:**

| Ação | Resultado |
|---|---|
| `docker stop jellyfin` | Estava a **108% de CPU e 5,3 GB de RAM por 15 dias** em laço de refresh de metadados sobre biblioteca IPTV `.strm`, batendo em `SQLite Error 5: database is locked`. Precisou de `SIGKILL` (exit 137). Load do artur: **3,25 → 0,18** |
| `docker stop minidlna` | Acumulava **47.022 reinícios** em laço (`MiniDLNA is already running. EXITING.`) |
| `rsync` do conjunto crítico | **19 GB** copiados para `morgana:/home/alex/backup-artur/solange` — `obsidian-vault`, `transcripts`, `colab`, `videos-fonte`. **0 erros**, contagem conferida: 189/189, 731/731, 259/259, 44/44 |

Os dois containers têm política `unless-stopped` e foram parados manualmente → **não voltam no
boot**.

**O achado que motiva as pendências:** o artur não é servidor de mídia, é o **arquivo do trabalho**.
Quase 400 GB ali são `/mnt/storage/solange` (`business` 378 GB, `colab` 16 GB, `transcripts` 2,5 GB,
`videos-fonte` 923 MB, `obsidian-vault` 6,9 MB) mais `/home/alex` (17 GB) — e **não havia cópia em
lugar nenhum**: o Syncthing está ativo com **zero dispositivos pareados**, e o `/mnt/backup-preto`
é um diretório **no mesmo disco físico**. O HD tem **37.184 horas** (4 anos e 3 meses) de rotação;
SMART PASSED, zero setores realocados.

---

## 4. Pendências — as três decisões do Alex

| # | Decisão | Contexto | Recomendação |
|---|---|---|---|
| **D1** | **Destino dos 378 GB de `business`** | **Não cabe na morgana** (358 GB livres) nem no desklime (362 GB). A única máquina que comporta é a **druska** (814 GB livres). Cabo gigabit nos dois lados; ~1h30 de cópia. É o arquivo do negócio da Solange — Fotos, vídeos, Aulas, Constelações, Projeto Livros — nada disso se refaz | **druska agora**; esperar o disco novo mantém 378 GB em cópia única |
| **D2** | **Qual limpeza do jellyfin** | ⚠️ **Correção registrada:** o "cache de ~190 GB" que eu estimei por subtração **estava errado** — o `cache/` real tem **605 MB**. O volume está em `config/metadata/library` (256 pastas-balde de artwork baixado); `jellyfin.db` sozinho tem **5,2 GB**. `du` naquele diretório não termina em 15 min, de tantos arquivinhos. Tudo é regenerável (o Jellyfin rebaixa na próxima varredura) | **Limpa** (apagar `/mnt/storage/jellyfin` inteiro): o banco atual é justamente o que vivia travando, e a parte de mídia vai ser repensada. Medir com `df` antes/depois |
| **D3** | **Ordem de execução da fila P1..P6** | O passo natural do estudo é virar planos de implementação, um por item | Começar por **P1** (classificar erro permanente na publicação — mudança pequena, no yesbot) e **P2** (PF-6 higienizador na morgana). São independentes e podem ser escritos em paralelo |

Itens menores, sem decisão pendente: a morgana precisa só de `exiftool` (o `ffmpeg` 6.1.1 já está
lá); e a música do artur (71 GB) é o segundo conjunto sem cópia, se for coleção que importe.

---

## 5. Como retomar

```bash
# o estudo:
sed -n '1,60p' docs/plans/ESTEIRA-COMPARATIVO-2026-08-19.md      # §0 a §1
grep -n '^## ' docs/plans/ESTEIRA-COMPARATIVO-2026-08-19.md      # índice
# a fila que vira plano:
sed -n '/## 6. A fila/,/## 7./p' docs/plans/ESTEIRA-COMPARATIVO-2026-08-19.md
```

Acessos usados (todos por chave, sem senha): `ssh yesbooster` (app do Weuker, **somente leitura**),
`ssh root@82.197.65.46` (yesbot), `ssh contabo`, `ssh alex@druska`, `ssh morgana`, `ssh artur`,
`ssh desklime`. Fontes do app dele copiadas para análise ficaram no scratchpad da sessão (efêmero);
o que importa delas já está citado no documento-mãe.

**Próximo passo recomendado:** decidir D1 e D2 (são operacionais e rápidos), depois abrir o plano do
**P1** e o do **P2**.

---

## 6. O que NÃO é deste estudo

- **A7 — primeiro Reel com a identidade da Solange** (app `SolangePost`). Vive no repo **yesbot**:
  `docs/superpowers/runbooks/2026-08-19-identidade-usuaria-primeiro-post.md` e a linha A7 de
  `docs/ESTADO.md`. Está travado numa escolha de página: `El Caballero` foi descartada em 19/08
  porque a identidade da Solange não a alcança. **Nunca foi tratado nesta linha de trabalho** — foi
  procurado aqui por engano em 19/08.
- Qualquer ação no app do Weuker. O rastreio e o estudo servem como **fonte de padrão e de
  contraexemplo**, não como plano de trabalho na operação dele.

---

## 7. Correções registradas nesta linha de trabalho

Duas afirmações minhas caíram por confronto com fato, e ficam aqui para não voltarem:

1. **`solange` no app do Weuker é conta de teste** — não bebe do pool de legendas envenenado. O §8
   do rastreio foi retirado e o bloco equivalente do §1 reescrito. **O erro:** inferi consequência
   operacional da flag `isolado:false` sem confirmar se a conta publicava.
2. **O "cache de 190 GB" do jellyfin** era estimativa por subtração, não medição — ver D2. **O
   erro:** apresentei um número derivado com a mesma confiança de um número medido.
