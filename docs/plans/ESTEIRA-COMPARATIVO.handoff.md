# HANDOFF — estudo comparativo da esteira (Weuker × nosso)

**Aberto:** 2026-08-19 · **Atualizado:** 2026-08-20 · **Estado:** estudo **concluído e commitado**;
**D2 executado**; D1 e D3 seguem pendentes.
**Documento-mãe:** `docs/plans/ESTEIRA-COMPARATIVO-2026-08-19.md` (447 linhas, commit `fdcc352`).
**Antecedentes:** `ESTUDO-YESBOOSTER-2026-08-18.md` e `RASTREIO-APP-YESBOOSTER-2026-08-18.md`.

> **Leia primeiro isto se estiver com pressa:** o estudo está pronto e não precisa ser refeito. O
> que falta são **duas decisões do Alex** (§4 — D1 e D3; o D2 já foi executado em 20/08) e depois
> transformar a fila P1..P6 em planos de implementação (§5). O desvio para a máquina `artur` (§3) foi consequência de uma decisão do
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

### 3.1 O artur depois da limpeza (2026-08-20)

Executado o D2. O que ficou medido:

| Métrica | Antes | Depois |
|---|---|---|
| Disco usado (`/dev/sda2`, 904 GB) | 688 GB | **502 GB** |
| Livre | 171 GB | **356 GB** |
| Ocupação | 81% | **59%** |

**Consequência para a topologia:** metade da objeção ao artur caiu — ele foi recusado para a
higienização por "disco 5400 rpm **e** 81% cheio", e o "cheio" acabou. A **rotação do disco
continua**, então a **morgana segue sendo a escolha certa** para o PF-6; o artur melhora de
posição como reserva, junto com o desklime.

**Varredura do que sobrou de resíduo no artur** (feita na mesma passada):

| O que | Tamanho | Situação |
|---|---|---|
| `/mnt/storage/media/musica` | **71 GB** | É o segundo conjunto **sem cópia** já apontado no §4. Dado, não cache — não apagar sem decidir |
| `/mnt/storage/media/{Series,Filmes}_IPTV` | 3,0 GB + 306 MB | 23.288 pastas, mas quase tudo é `.strm` (ponteiro de texto). Apagar a biblioteca inteira libera ~3,3 GB — **não vale o esforço** |
| `/mnt/storage/minidlna` | 78 MB | Cache do container parado. Regenerável, irrelevante em espaço |
| `/mnt/storage/external-hd` | 0 (vazio) | **Não é ponto de montagem ativo** — diretório comum, nada montado, sem entrada no `fstab`. Não há o que desmontar |
| `/mnt/backup-preto` | 1,2 GB | ⚠️ **Está vivo.** Ver abaixo |

⚠️ **O `backup-preto` continua rodando sozinho.** Não é resíduo morto: há um timer systemd ativo,
`backup-samba-public.timer`, com **13 snapshots semanais** desde maio, última execução
**2026-08-16** e próxima agendada. É exatamente o "backup no mesmo disco físico" que o §3 apontou
como falso backup — e ele segue gravando no `sda2` toda semana. **Não foi mexido:** parar um job de
backup é decisão do Alex, e em espaço ele é inofensivo.

⚠️ **O HD externo do D1 não está no artur.** O `/mnt/storage/external-hd` existe (criado em 4 de
maio) mas está vazio e desmontado; `lsblk` só enxerga o disco interno. O HD já foi usado nesta
máquina em algum momento, mas está fisicamente desconectado — **conferir os marcadores do D1 exige
plugar o HD**.

---

## 4. Pendências — as decisões do Alex

| # | Decisão | Contexto | Recomendação |
|---|---|---|---|
| **D1** | **Destino dos 378 GB de `business`** — 🔎 **cópia CONFIRMADA por amostragem 2026-08-20:** Alex achou **os 3 marcadores no HD externo**. Falta a conferência de volume/idade (§4.1) | **364 dos 378 GB são `videos`** (96%); todo o resto soma ~14 GB. Não cabe na morgana (358 GB livres) nem no desklime (362 GB); a única que comporta é a **druska** (814 GB livres), cabo gigabit, ~1h30 de cópia. É o arquivo do negócio da Solange — nada disso se refaz | **Não copiar os 378 GB para a druska.** Com o marcador nº 1 presente, o grosso está salvo. Antes de fechar, rodar a conferência do §4.1 — 3 arquivos são amostra, não verificação |
| ~~**D2**~~ | ~~**Qual limpeza do jellyfin**~~ — ✅ **EXECUTADO 2026-08-20** | Alex decidiu "pode limpar". `/mnt/storage/jellyfin` apagado inteiro. Antes de apagar, os 4 arquivos **não regeneráveis** que moravam lá dentro foram salvos em `~/jellyfin-scripts-preservados/` no artur: `sync_iptv_vod.py`, `update_clean_m3u.py`, `iptv_live_clean.m3u`, `jellyfin-container-backup-1784434989.json` | **186 GB liberados.** Disco do artur: 688 → **502 GB** usados, 171 → **356 GB** livres, **81% → 59%**. Ver §3.1 |
| **D3** | **Ordem de execução da fila P1..P6** | O passo natural do estudo é virar planos de implementação, um por item | Começar por **P1** (classificar erro permanente na publicação — mudança pequena, no yesbot) e **P2** (PF-6 higienizador na morgana). São independentes e podem ser escritos em paralelo |

### 4.1 D1 — os 3 arquivos-marcador para procurar no HD externo

Caminhos relativos a `/mnt/storage/solange/business/` no artur. Um por área, para que a resposta
distinga **cópia completa** de **cópia parcial**:

| # | Caminho | Tamanho | Data | O que prova |
|---|---|---|---|---|
| 1 | `videos/videos-solange/Piscodrama 1 27_04_2019 10_19_58.mp4` | **5,40 GB** | 2019-04-27 | Maior arquivo do conjunto. `videos` é **364 dos 378 GB** — sem ele, a cópia não resolve o D1 por mais completa que pareça |
| 2 | `Fotos/IMG_20191207_162933.jpg` | 16,6 MB | 2019-12-07 | Cobre `Fotos` (3,0 GB) |
| 3 | `Projeto Livros/livro Solange/Pasta ebbok linha da vida/Links/capa.psd` | 82,0 MB | 2019-04-29 | Caminho fundo e nome distintivo — pega cópia que achatou a estrutura de pastas |

Como ler o resultado:

- **Só o nº 1 presente** → o grosso está salvo; D1 vira cópia de ~14 GB, cabe na morgana, druska sai da conversa.
- **nº 1 ausente, 2 e 3 presentes** → é backup de documentos, não do arquivo. Os 364 GB de vídeo seguem em cópia única e a recomendação da druska continua de pé.
- **Nada presente** → não é este o HD.

Conferir também a **data de modificação** do HD: cópia de 2020 não contém nada que entrou depois.

**Resultado (2026-08-20): os 3 marcadores ESTÃO no HD externo.** Logo o caso "só o nº 1 presente"
ou melhor se aplica: a cópia alcança o maior arquivo do conjunto e preserva a estrutura de pastas.
**A cópia de 378 GB para a druska está cancelada.**

⚠️ **O que isso ainda NÃO prova.** Três arquivos são **amostragem**, não verificação. Não provam
que os 364 GB de `videos` estão lá inteiros, nem que a cópia é recente. Concluir "está salvo" com
base só nisso é exatamente o risco assimétrico que este estudo existe para evitar. A conferência
que fecha o assunto, com o HD plugado (~10 min):

```bash
HD=/caminho/do/hd/.../business
du -sh "$HD"                                                   # esperado ~378G
du -sh "$HD"/* 2>/dev/null | sort -rh                          # bater com a tabela abaixo
find "$HD" -type f | wc -l                                     # contagem total
find "$HD" -type f -printf '%TY-%Tm-%Td\n' | sort | tail -1    # idade da cópia
```

Números do artur para comparar: `videos` **364 G**, `audio` 9,1 G, `Fotos` 3,0 G,
`[SMG] Material de estudo` 660 M, `Projeto Livros` 370 M, `Aulas` 362 M, `docsantigos` 361 M,
`ppt` 281 M, `Constelação- Quinta-ppt` 147 M, `mentoria-ferramenas` 59 M, `[SMG] Posts` 12 M,
`Constelações Familiares` 7,2 M.

**A linha que mais importa é a data do arquivo mais novo.** Total batendo com cópia parada em 2020
significa que tudo que entrou depois segue desprotegido.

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

3. **A correção nº 2 acima também estava errada** *(registrado 2026-08-20)*. Medido antes de
   apagar: `/mnt/storage/jellyfin` tinha **186 GB**, e a limpeza liberou exatamente isso (688 →
   502 GB usados). Ou seja, o "~190 GB" original **acertou a magnitude**; errada era só a
   **atribuição** — não era `cache/` (605 MB de fato) e sim `config/metadata/library` mais o
   `jellyfin.db` de 5,2 GB. Também é falso que "`du` não termina": **termina em ~13 min**.
   **O erro:** ao corrigir um número derivado, troquei-o por outro palpite em vez de medir, e
   apresentei a retratação com mais confiança do que a afirmação original merecia. A lição não é
   "duvide mais dos números" — é **meça antes de afirmar, inclusive quando estiver corrigindo**.
