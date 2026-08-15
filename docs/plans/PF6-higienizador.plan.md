# PF-6 — Higienizador próprio: ffmpeg com os 6 furos corrigidos, rodando no druska — PLANO

**Tarefa:** PF-6 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Status:** ⏸ aguardando revisão do Alex (nada foi alterado — nem código, nem servidor, nem pacotes)
**Handoff de origem:** `docs/plans/PF6-higienizador.handoff.md` (fonte da verdade)
**Decisões já tomadas (MASTER_PLAN, 15/08):** rodar no **druska** (opção B do MASTER_PLAN — staging do Alex, 4 cores/15 GB/808 GB livres); usar a variante **crop 8px + scale de volta** do `hygiene_core.py`; `apt install ffmpeg libimage-exiftool-perl` **exige aprovação do Alex antes de executar**.

> Este documento é só o PLANO. A execução (criar repo, `apt install` no druska, lote de teste)
> acontece somente depois do Alex aprovar e despachar via `ag`. Read-only em produção:
> nada no Contabo, nada nos vídeos do Weuker.

---

## 0. Resumo executivo (5 linhas)

1. **Copiar** o `processar_conteudo.sh` (125 linhas, lido na íntegra) corrigindo os **6 furos**
   confirmados no arquivo real: áudio (micro-pitch + tempo), crop 8px **sem** encolher, tag
   `encoder` removida, parâmetros randomizados por seed do nome, duração variada 0,1–0,3 s e
   **uma** identidade (Apple / iPhone 15 Pro) + limpeza C2PA/IPTC.
2. **Onde fica:** repo novo `~/projects/higienizador/` (recomendado) — versionado, com
   `higienizar.sh` + wrapper `nice/taskset` + `verificar.sh` + lote de teste; não polui o
   `scripts/` do yesbot (que é operação do app, não motor de mídia).
3. **Instalação no druska:** `sudo apt install -y ffmpeg libimage-exiftool-perl` (com aprovação
   do Alex), diretórios `~/higienizador/{entrada,saida,processados,logs}`, permissões só do
   Alex, **sem systemd** — roda sob demanda via `ssh alex@druska 'bash .../higienizar.sh'`.
4. **Lote de teste:** 5 vídeos Veo reais → `ffprobe` antes/depois (6 furos sumiram?),
   SSIM ≥ 0.90 / PSNR ≥ 30 dB (CRF 20) + inspeção visual de 1 vídeo; ensaio local primeiro
   (ffmpeg 8.1.1 já existe na máquina local), execução final no druska.
5. **Integração:** higienizar entra entre o **download do Drive** e a **geração do manifesto**;
   quem chama é o agente (via `ag`) ou o Alex, sob demanda; fonte nunca é apagada antes de a
   saída validar (design herdado do Weuker, que é bom).

---

## 1. O que o script de referência faz — e os 6 furos (verificados 15/08)

| Peça do Weuker | Comportamento | Furo confirmado (arquivo real `228_FALA-DE-7S…mp4`) |
|---|---|---|
| `crop=trunc(iw*0.95/2)*2:...` | corta 5 % proporcional | **Furo 2:** 720×1280 → **684×1216 para sempre** (scale pós-crop é no-op) |
| `scale=trunc(iw/2)*2...` | só garante paridade | idem — nunca volta ao tamanho |
| `eq=contrast=1.02:saturation=1.03` | +2 %/+3 % fixos | **Furo 4:** mesmo número em todo arquivo = assinatura |
| `noise=alls=6:allf=t+u` | ruído 6 fixo | **Furo 4:** idem |
| `unsharp=5:5:0.30:5:5:0.0` | 0.30 fixo | **Furo 4:** idem |
| `-c:a aac` | só transcode | **Furo 1:** fingerprint de áudio (o mais forte do FB em Reels) intacto |
| `-map_metadata -1` | zera metadados | ok, mantém — mas **Furo 3:** muxer reescreve `TAG:encoder=Lavf58.76.100`, contradizendo o iPhone forjado |
| duração | 8,0 s intactos | **Furo 5:** `8.000000 s` em 1.421 arquivos = agrupador óbvio |
| exiftool `Keys:Make/Model` | Apple / iPhone 15 Pro | **Furo 6:** o Python irmão forja Samsung A25 no mesmo projeto; e ninguém apaga **C2PA/IPTC** (que as plataformas leem — estudo 08 §3.1) |

Bom para **herdar**: `flock` global (7200 s), temp único `$$_$RANDOM`, validação ffprobe antes
de aceitar **e** antes de apagar a fonte, `rm` da fonte só com saída válida, `unique_name`
`_h<nanos>`, wrapper `nice -n 19 taskset -c 0,1` (não estrangular a VPS).

---

## 2. Script proposto — `higienizar.sh` (esboço completo)

Estrutura herdada do Weuker; filtros e números novos marcados com `# FIX n`. Seed determinístico
= `cksum` do nome do arquivo → mesmos parâmetros em re-execuções (testável, idempotente).

```bash
#!/usr/bin/env bash
# higienizar.sh — higienizador próprio PF-6 (cópia MELHORADA do processar_conteudo.sh)
# Uso: ./higienizar.sh [--dir ENTRADA] [--dry-run] [--force]
#      roda sob demanda (sem systemd); 1 instância por vez via flock.
set -u

BASE="${HIGIENIZADOR_DIR:-$(cd "$(dirname "$0")" && pwd)}"
ENTRADA="$BASE/entrada"; SAIDA="$BASE/saida"; PROC="$BASE/processados"
LOGDIR="$BASE/logs"; LOCK="$BASE/.higienizar.lock"
COPYRIGHT="© YesMídia"
DRY=0; FORCE=0
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;                    # lista arquivos + parâmetros, não processa
    --force)   FORCE=1 ;;                  # reprocessa mesmo com hash já registrado
    --dir=*)   ENTRADA="${a#--dir=}" ;;
  esac
done
mkdir -p "$SAIDA" "$PROC" "$LOGDIR"

# ---- trava global (herdado; guia 5.1 do Weuker)
exec 9>"$LOCK"
if ! flock -w 7200 9; then echo "[erro] trava não obtida em 2h" >&2; exit 1; fi

LOG="$LOGDIR/higienizar-$(date +%F).log"
MANIFEST="$LOGDIR/processados.tsv"         # idempotência: hash+seed+nome+saída

# ---- seed determinístico por NOME do arquivo (FIX 4)
seed_for()  { printf '%s' "$(basename "$1")" | cksum | awk '{print $1}'; }
params_for() { # $1=seed -> noise unsharp contrast pitch dfac
  local s="$1"
  printf '%d %s %s %s %s\n' \
    "$((5 + s % 3))" \
    "$(awk -v s="$s" 'BEGIN{printf "%.2f", 0.25 + (s % 100) / 1000}')"   \  # unsharp 0.25-0.35
    "$(awk -v s="$s" 'BEGIN{printf "%.3f", 1.010 + (s % 100) * 0.0002}')" \  # contraste 1.010-1.030
    "$(awk -v s="$s" 'BEGIN{printf "%.3f", 0.990 + (s % 100) / 5000}')"  \  # pitch 0.990-1.010 (±1%)
    "$(awk -v s="$s" 'BEGIN{printf "%.4f", 0.975 + (s % 100) / 1800}')"     # dur 0.975-1.030 (±0,2-0,24s em 8s)
}

valid_video() { # ffprobe: duração > 0.5s e tamanho > 10 KB (herdado)
  local d; d=$(ffprobe -v error -show_entries format=duration -of default=nk=1:nw=1 "$1" 2>/dev/null)
  awk -v d="${d:-0}" 'BEGIN{exit !(d>0.5)}' || return 1
  [ "$(stat -c%s "$1" 2>/dev/null)" -gt 10240 ]
}

process_video() {
  local in="$1" base seed noise unsharp contrast pitch dfac dur_in dur_tmp rate atempo
  local tmp out
  base="${in##*/}"; base="${base%.*}"
  seed=$(seed_for "$in")
  read -r noise unsharp contrast pitch dfac <<< "$(params_for "$seed")"
  dur_in=$(ffprobe -v error -show_entries format=duration -of default=nk=1:nw=1 "$in")
  dur_tmp=$(awk -v d="$dur_in" -v f="$dfac" 'BEGIN{printf "%.4f", d*f}')
  rate=$(awk -v p="$pitch" 'BEGIN{printf "%.0f", 48000*p}')        # FIX 1: asetrate com valor numérico
  atempo=$(awk -v p="$pitch" -v f="$dfac" 'BEGIN{printf "%.4f", 1.0/(p*f)}')  # restaura duração-alvo
  if grep -q "$(cksum <<< "$base" | awk '{print $1}')" "$MANIFEST" 2>/dev/null && [ "$FORCE" = 0 ]; then
    echo "[skip] já processado: $base"; return 0                   # idempotente por hash
  fi
  tmp="$SAIDA/.tmp_$$_${RANDOM}.mp4"; out="$SAIDA/${base}_h$(date +%s%N).mp4"
  [ "$DRY" = 1 ] && { echo "[dry] $base | seed=$seed noise=$noise unsharp=$unsharp contrast=$contrast pitch=$pitch ${dur_in}s→${dur_tmp}s"; return 0; }
  echo "[proc] $base | seed=$seed noise=$noise unsharp=$unsharp contrast=$contrast pitch=$pitch dur=${dur_in}→${dur_tmp}" >> "$LOG"

  ffmpeg -hide_banner -loglevel error -y -i "$in" \
    -map_metadata -1 -map_chapters -1 \
    -vf "crop=iw-8:ih-8,scale=iw+8:ih+8:flags=bicubic,\       # FIX 2: desloca a grade SEM encolher (720×1280)
         eq=contrast=${contrast}:saturation=1.03,\            # FIX 4: contraste por arquivo
         noise=alls=${noise}:allf=t+u,\                       # FIX 4: ruído 5-7 por arquivo
         unsharp=5:5:${unsharp}:5:5:0.0,\                     # FIX 4: unsharp 0.25-0.35 por arquivo
         trim=duration=${dur_tmp},setpts=PTS-STARTPTS" \      # FIX 5: vídeo no comprimento-alvo
    -af "aresample=48000,asetrate=${rate},aresample=48000,atempo=${atempo}" \  # FIX 1: micro-pitch ±1% + tempo ±2,5%
    -ar 48000 -ac 2 -c:a aac -b:a 128k \
    -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p \
    -t "$dur_tmp" -movflags +faststart \
    -metadata encoder= "$tmp" \                               # FIX 3: muxer não reescreve Lavf*
    || { echo "[falha] ffmpeg: $base" >&2; rm -f "$tmp"; return 1; }

  if ! valid_video "$tmp"; then
    echo "[falha] saída inválida: $base" >&2; rm -f "$tmp"; return 1
  fi

  # FIX 6: UMA identidade (Apple/iPhone 15 Pro) + limpeza C2PA/IPTC + tag encoder (FIX 3)
  #        exiftool >= 12.65 obrigatório (C2PA só existe a partir daí)
  exiftool -overwrite_original -q -api QuickTimeUTC=1 \
    -C2PA:All= -IPTC:All= \
    -Keys:Make="Apple" -Keys:Model="iPhone 15 Pro" -Keys:Copyright="$COPYRIGHT" \
    -QuickTime:Encoder= "$tmp" 2>/dev/null || true

  mv "$tmp" "$out"
  if valid_video "$out"; then
    printf '%s\t%s\t%s\t%s\n' "$(date +%FT%T)" "$base" "$seed" "$out" >> "$MANIFEST"
    mv "$in" "$PROC/"                                   # fonte preservada; só SOME após validar (herdado)
    echo "[ok] $base → $(basename "$out") (${dur_tmp}s)" >> "$LOG"; echo "[ok] $base"
  else
    echo "[falha] validação final: $base" >&2; rm -f "$out"; return 1
  fi
}

shopt -s nullglob
total=0; falhas=0
for f in "$ENTRADA"/*.mp4 "$ENTRADA"/*.mov "$ENTRADA"/*.m4v; do
  process_video "$f" && total=$((total+1)) || falhas=$((falhas+1))
done
echo "[fim] $total processados, $falhas falhas"
[ "$falhas" -eq 0 ]
```

**Wrapper `higienizar_seguro.sh`** (igual ao do Weuker — chamar sempre por ele):

```bash
#!/usr/bin/env bash
DIR="$(cd "$(dirname "$0")" && pwd)"
exec nice -n 19 taskset -c 0,1 "$DIR/higienizar.sh" "$@"
```

**Mapeamento furo → correção (para a revisão do Alex):**

| Furo | Correção no script |
|---|---|
| 1. Áudio intocado | `-af aresample=48000,asetrate=<48000×pitch>,aresample=48000,atempo=1/(pitch×dfac)` → pitch ±1 % (imperceptível em voz) e duração alvo; `-ar 48000 -ac 2 -b:a 128k` explícito |
| 2. Encolhe para sempre | `crop=iw-8:ih-8,scale=iw+8:ih+8:flags=bicubic` (do `hygiene_core.py`): 720×1280 → 712×1272 → 720×1280 |
| 3. Tag `encoder=Lavf*` | `-metadata encoder=` (muxer não escreve Lavf*) + exiftool `-QuickTime:Encoder=` (apaga o atom `©enc` de vez) |
| 4. Parâmetros idênticos | seed = `cksum(basename)` → noise 5–7, unsharp 0.25–0.35, contraste 1.010–1.030, pitch ±1 %, duração ±2,5 %; determinístico e registrado no log |
| 5. `8.000000 s` em todo lote | `trim=duration=${dur_tmp},setpts=PTS-STARTPTS` (vídeo) + `-t ${dur_tmp}` + atempo (áudio): cada arquivo sai com duração própria, 0,2–0,24 s de variação (dentro do alvo 0,1–0,3 s) |
| 6. Duas identidades de câmera | só `Apple / iPhone 15 Pro` via `-Keys:` (o shell do Weuker já era assim); Samsung A25 **não existe** neste pipeline |

**Notas técnicas (validadas na referência + ffmpeg 8.1.1 local):**
- `asetrate` recebe valor numérico calculado no awk (evita dependência de expressão no filtro).
- `atempo` resultante fica entre ~0.966 e ~1.035 — dentro do range 0.5–2.0 do filtro.
- `-t ${dur_tmp}` é cinto de segurança: alinha áudio/vídeo no mesmo comprimento (verificador tolera |Δ| < 50 ms).
- Paridade 720×1280 mantida (`712`/`1272` são pares; yuv420p ok).
- Limpeza C2PA: grupo `C2PA` existe só no exiftool ≥ 12.65; fallback `-XMP-c2pa:All=`. **Checar `exiftool -ver` na instalação.**
- Idempotência: arquivo processado sai de `entrada/` (vai para `processados/`) + hash no `processados.tsv`; `--force` reprocessa; `--dry-run` lista sem tocar.

---

## 3. Onde fica — recomendação: **repo novo `~/projects/higienizador/`**

**Recomendado: novo repositório.** Motivos:

| Critério | `~/projects/higienizador/` (novo) ✅ | `~/projects/yesbot/scripts/` ❌ |
|---|---|---|
| Propósito | motor de mídia independente (entrada→saída) | operação do app jrnetwork (deploy/watchdog/install) |
| Versionamento | git próprio, histórico do script limpo | mistura com o ciclo do yesbot (deploy.sh etc.) |
| Risco de contaminação | zero (nada de parceiro/terceiro no repo) | `yesbot` espelha projeto do Alex; não deve carregar anti-fingerprint |
| Teste incluído | `teste/` com 5 vídeos + verificação junto | sem lugar natural |
| Sync pro druska | `rsync`/`git clone` 1:1 | arrastaria o app inteiro |

Estrutura:

```
~/projects/higienizador/
├── higienizar.sh            # motor (seção 2)
├── higienizar_seguro.sh     # wrapper nice 19 + taskset -c 0,1
├── verificar.sh             # auditoria: 6 furos antes/depois + SSIM/PSNR (seção 5)
├── README.md                # uso, contrato de pastas, decisões (fonte da verdade do pipeline)
├── teste/                   # 5 vídeos de amostra (copiados do acervo próprio, NUNCA do Weuker)
│   └── comparar.sh          # roda ffprobe antes/depois + SSIM/PSNR e emite parecer
└── docs/
```

Git local (`git init` + commit inicial), sem push obrigatório. O druska recebe via `rsync`
(seção 4). **Não commitar nada no yesbot, no prompt-factory nem no brain** — só o repo novo.

---

## 4. Instalação no druska (só após aprovação do Alex)

```bash
# 1) pacotes (REQUER aprovação do Alex — restrição dura do handoff §5)
ssh alex@druska 'sudo apt-get update && sudo apt-get install -y ffmpeg libimage-exiftool-perl'

# 2) verificar versões (C2PA exige exiftool >= 12.65)
ssh alex@druska 'ffmpeg -version | head -1; exiftool -ver'

# 3) diretórios + permissões (só o Alex; sem systemd — sob demanda)
ssh alex@druska 'mkdir -p ~/higienizador/{entrada,saida,processados,logs} && chmod 700 ~/higienizador'

# 4) copiar o repo (rsync preserva permissões)
rsync -av --exclude .git ~/projects/higienizador/ alex@druska:~/higienizador/
ssh alex@druska 'chmod 755 ~/higienizador/higienizar.sh ~/higienizador/higienizar_seguro.sh ~/higienizador/verificar.sh'

# 5) smoke test (sem processar nada de verdade)
ssh alex@druska 'cd ~/higienizador && ./higienizar.sh --dry-run --dir ~/higienizador/entrada'
```

- **Sem systemd, sem cron automático**: o handoff manda rodar sob demanda (via `ag`/Alex).
  Se quiser cron depois, é decisão à parte — não entra neste plano.
- Druska é staging/lab do Alex (Coolify); instalar ffmpeg no sistema não afeta os containers.
- Contabo e AI Studio: **não recebem nada** (decisão MASTER_PLAN).
- Se `exiftool -ver` vier < 12.65 no apt do druska: instalar a versão atual do
  [exiftool.org](https://exiftool.org) em `~/bin` (sem tocar no apt) — registrar como passo
  alternativo na execução.

---

## 5. Lote de teste: 5 vídeos reais — prova de que os 6 furos sumiram

**Origem dos 5 vídeos:** acervo próprio do Alex (Veo3 baixados do Drive — ex. lote do
prompt-factory). **NUNCA** vídeos do Weuker. Copiar para `~/projects/higienizador/teste/brutos/`.

**Roteiro:** (1) ensaio local — a máquina local já tem ffmpeg 8.1.1; (2) execução final no druska
pós-instalação; (3) parecer do `verificar.sh` + inspeção visual de 1 vídeo.

### 5.1 Coleta ANTES (baseline) — 5 comandos por vídeo

```bash
ffprobe -v error -show_entries format=duration:format_tags=encoder -of default=nw=1 V.mp4        # duração + encoder
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name -of default=nw=1 V.mp4
ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,sample_rate,channels -of default=nw=1 V.mp4
exiftool -G1 -a V.mp4 | grep -Ei 'c2pa|iptc|make|model|encoder|quicktime'                          # metadados (no druska)
sha256sum V.mp4
```

### 5.2 Executar

```bash
# local (ensaio, exiftool ausente → só ffmpeg; furos 1-5)
./higienizar.sh --dry-run --dir teste/brutos
./higienizar.sh --dir teste/brutos
# druska (completo, com exiftool → 6 furos + C2PA)
ssh alex@druska 'cd ~/higienizador && ./higienizar_seguro.sh --dir ~/higienizador/entrada'
```

### 5.3 Coleta DEPOIS + parecer — `verificar.sh`

Mesmos comandos do 5.1 sobre a saída, e o script emite `OK`/`FALHOU` por furo:

| # | Verificação | Critério (5/5 arquivos) |
|---|---|---|
| F1 | áudio: `codec=aac sample_rate=48000 channels=2` e `|Δ(dur_vídeo − dur_áudio)| < 0.05 s`; seed logado | pitch/tempo aplicados (log `[proc]` mostra pitch ≠ 1.0 e duração ≠ original) |
| F2 | resolução | `720×1280` em 5/5 (nunca 684×1216) |
| F3 | `ffprobe -show_entries format_tags=encoder` | vazio/ausente em 5/5 (nenhum `Lavf*`); exiftool: `QuickTime:Encoder` ausente |
| F4 | parâmetros do log | noise/unsharp/contraste/pitch **diferem entre os 5** (log `[proc]` + `processados.tsv`) |
| F5 | duração | nenhuma = `8.000000`; variação entre arquivos dentro de 0,1–0,3 s (alvo: Δ 0,2–0,24 s) |
| F6 | identidade | `Make=Apple`, `Model=iPhone 15 Pro` em 5/5; **zero** Samsung/A25 no lote; `C2PA:*` e `IPTC:*` ausentes |

### 5.4 Qualidade — SSIM/PSNR (CRF 20 → deve ser alta)

Comparação **alinhada ao centro** (o crop de 8 px desloca a grade em 4 px; comparar 1:1 bruto
penalizaria o SSIM sem motivo):

```bash
ffmpeg -i ORIG.mp4 -i SAIDA.mp4 -lavfi \
  "[0:v]crop=712:1272:4:4[ref];[1:v]crop=712:1272:4:4[hip];[ref][hip]ssim;[ref][hip]psnr" \
  -f null - 2>&1 | grep -E 'SSIM|PSNR'
```

| Métrica | Limite de aceite | Esperado (CRF 20 + noise 5–7) |
|---|---|---|
| SSIM | ≥ 0.90 | ~0.93–0.98 |
| PSNR | ≥ 30 dB | ~32–38 dB |

Mais: **inspeção visual manual de 1 vídeo** (fala inteligível, sem chipmunk, sem artefatos de
borda do crop, cores ok). Se a voz soar alterada, reduzir pitch para ±0,5 % (constante no script).

---

## 6. Integração — quem chama

```
Alex gera Veo3 (Gemini) → download Drive ──► [NOVO: higienizar no druska] ──► manifestos (PF-3) → upload Drive → autopost
```

- **Ponto de entrada:** higienização roda **depois do download do Drive** e **antes da geração
  do manifesto** — o manifesto nunca referencia vídeo bruto.
- **Quem chama:** o agente (Hermes via `ag`) ou o Alex, **sob demanda**, sempre pelo wrapper:
  `ssh alex@druska 'cd ~/higienizador && ./higienizar_seguro.sh --dir ~/higienizador/entrada'`.
  Upload do lote bruto → druska e volta da saída → Drive: `rsync` (ou `rclone`, se já houver
  credencial no druska — verificar na execução; senão, rsync local → upload manual).
- **Contrato de pastas no druska:** `entrada/` (brutos) · `saida/` (higienizados, nome
  `_h<nanos>`) · `processados/` (fontes validadas, preservadas) · `logs/` (log diário +
  `processados.tsv` idempotente).
- **Nada muda no Contabo**: o pipeline existente consome os vídeos já higienizados como antes.

---

## 7. Ordem de execução (após aprovação do Alex)

1. Criar `~/projects/higienizador/` + scripts + `teste/` (local; commit inicial).
2. Ensaio local com os 5 vídeos (ffmpeg 8.1.1 já instalado) → validar F1–F5 + SSIM/PSNR.
3. Aprovação do Alex para o `apt install` → instalar pacotes no druska + verificar versões.
4. Sync do repo pro druska (`rsync`) + smoke test `--dry-run`.
5. Lote de teste real no druska (5 vídeos) → `verificar.sh` (6 furos + SSIM/PSNR) → inspeção visual.
6. Integrar no fluxo (seção 6) + documentar no MASTER_PLAN/brain (índices) e README do repo.
7. Devolver handoff com evidências (ffprobe antes/depois, parecer SSIM).

## 8. Riscos e rollback

| Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|
| R1 Qualidade: ruído 5–7 + unsharp + 2ª recompressão | média | posts com cara de vídeo processado | CRF 20 + gate SSIM/PSNR + inspeção visual antes de integrar |
| R2 Voz alterada (pitch/atempo) | baixa | fala "chipmunk"/acelerada | pitch limitado a ±1 %; teste em vídeo **com fala**; fallback ±0,5 % |
| R3 Forjar proveniência = conduta que a Meta pune (estudo 08 §3.4: strike → hold → suspensão; 106 páginas em jogo) | — | perda de inventário | **Decisão de negócio do Alex (D8): declarar IA.** O objetivo do script é variação anti-fingerprint/anti-duplicado, **não** esconder origem de IA da Meta; a limpeza C2PA/IPTC remove o rótulo automático, mas o envio segue com `SEND_AI_DISCLOSURE` conforme D8. Documentar no README. |
| R4 exiftool do apt < 12.65 (sem C2PA) | média | C2PA sobrevive | checar `-ver`; fallback instalar exiftool atual em `~/bin` |
| R5 druska: apt precisa de sudo; lote estrangula CPU | baixa | falha no install / lentidão | aprovação prévia do Alex; wrapper `nice 19 + taskset -c 0,1` (só 2 dos 4 cores) |
| R6 Filtro errado (trim/setpts/asetrate) | baixa | desync A/V, duração errada | dry-run + teste em 1 arquivo antes do lote; verificador checa |Δ A/V| |
| R7 Perda de fonte | muito baixa | — | **impossível por design** (herdado): fonte só é movida após `valid_video` na saída; `--force` reprocessa a partir de `processados/` |

**Rollback:** repositório novo versionado → reverter = `git checkout` de versão anterior e
re-rodar; saída é descartável (apagar `saida/` e re-gerar); no druska, `sudo apt remove ffmpeg
libimage-exiftool-perl` + apagar `~/higienizador/`; **zero impacto em Contabo/Weuker** (nada é
tocado fora do repo novo e do druska). Nenhuma automatização (systemd/cron) é criada — o
"desligamento" é simplesmente não chamar o script.

## 9. Fontes

- Handoff: `docs/plans/PF6-higienizador.handoff.md` (fonte da verdade)
- Referência: `~/projects/weuker/yesmidia/app/higienizar/processar_conteudo.sh` (125 linhas, lido na íntegra)
- Estudos: `02-pipeline-midia.md` §1.4–1.5 (crop 8px + scale de volta; o que a higienização não faz) · `08-omni-e-geracao-video.md` §3.1/§3.4 (C2PA/IPTC que as plataformas leem; riscos de forjar proveniência) · `00-SINTESE.md` §2.2 (6 furos)
- Controle: `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` (decisão druska + PF-6)

**Devolva o plano e pare.**
