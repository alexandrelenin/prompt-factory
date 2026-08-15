# PF-6 — Higienizador próprio: ffmpeg com furos corrigidos, rodando no druska — handoff

**Tarefa:** PF-6 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Fluxo:** Hermes monta handoff → **você (claude ou agy) escreve o PLANO antes de mexer** → Alex
revisa e despacha → execução → handoff de volta → Hermes verifica e registra.

> ⚠️ **NESTA ETAPA VOCÊ SÓ ESCREVE O PLANO** (`docs/plans/PF6-higienizador.plan.md`). Nada de
> instalar nada em servidor ainda.

---

## 1. Contexto verificado (15/08 — código real + arquivos reais + servidores ao vivo)

**O que o Weuker faz (lido na íntegra, `processar_conteudo.sh`, 125 linhas):**
`ffmpeg -map_metadata -1 -map_chapters -1 -vf "crop 5% + scale + eq=contrast 1.02:saturation
1.03 + noise=alls=6:allf=t+u + unsharp=5:5:0.30" -c:v libx264 -crf 20 -pix_fmt yuv420p -c:a aac
-movflags +faststart` + `exiftool` forjando `Apple / iPhone 15 Pro`. Proteções boas: flock global,
temp único, valida ffprobe antes de apagar a fonte, `nice 19 + taskset`.

**Furos CONFIRMADOS no arquivo real dele (15/08, ffprobe em 228_FALA-DE-7S…mp4):**
- `684×1216` (720×1280 → crop 5% PERMANENTE — encolhe para sempre)
- `8.000000 s` exato (agrupador óbvio)
- `encoder=Lavf58.76.100` (contradiz o iPhone forjado)
- áudio: só transcode AAC — **o fingerprint mais forte do FB em Reels fica intacto**
- parâmetros idênticos em todos os arquivos = assinatura em si
- duas identidades de câmera conflitantes no projeto (shell iPhone vs Python Samsung A25)

**Onde rodar (medido 15/08):**
- **druska** (staging, Alex): 4 cores, 15 GB RAM, 808 GB livres — **ffmpeg/exiftool NÃO
  instalados** (instalar: `apt install ffmpeg libimage-exiftool-perl`). Suficiente com
  `nice 19 + taskset -c 0,1` (padrão do Weuker).
- Contabo (prod do prompt-factory): NÃO carregar ffmpeg pesado aqui.
- AI Studio: não serve — é para gerar Veo, não re-encode em lote.

## 2. O objetivo

Script próprio de higienização (cópia MELHORADA do `processar_conteudo.sh`), rodando no druska,
que: (1) desloca a grade de pixels SEM encolher o vídeo (crop 8px + scale de volta, como o
`hygiene_core.py` dele), (2) corrige os 6 furos, (3) processa em lote a pasta de vídeos
(Drive → download → higienizar → upload de volta, ou pasta local), (4) valida antes de substituir.

## 3. Correções obrigatórias ao copiar (os 6 furos)

1. **Áudio:** além do AAC, aplicar micro-pitch/tempo (`atempo=0.98` + `asetrate` leve, ou
   `-af "aresample=48000,atempo=1.0/1.02"`) — variar sutilmente por arquivo.
2. **Crop sem encolher:** `crop=iw-8:ih-8,scale=iw+8:ih+8` (desloca a grade, mantém 720×1280).
3. **Encoder:** remover/sobrescrever a tag `encoder` (ex: `-metadata encoder=` ou exiftool
   limpando `Lavf*`) — não contradizer a câmera forjada.
4. **Parâmetros variáveis por arquivo:** randomizar leve (seed por nome do arquivo): intensidade
   de noise 5-7, unsharp 0.25-0.35, contraste 1.01-1.03 — sem assinatura uniforme.
5. **Duração:** variar micro (cortar/esticar 0,1-0,3 s no áudio+video, ou `trim`+`setpts`) — nada
   de `8.000000 s` em todo lote.
6. **Uma identidade de câmera só:** decidir (iPhone 15 Pro, como o shell dele) e usar em todo o
   pipeline; sem Samsung A25 no meio.
   + exiftool: `-api QuickTimeUTC=1`, `-Keys:Make/Model/Copyright`, e apagar C2PA/IPTC quando
   presente (o que as plataformas leem — ver estudo 08 §3.1).

## 4. Escopo do plano

1. Script (bash, copiando a estrutura de proteção dele): path de entrada/saída, flock, temp,
   validação, `nice/taskset`, log por arquivo, idempotente (não reprocessa já processado —
   marca por nome/hash), dry-run.
2. Onde fica: `~/projects/yesbot/scripts/` (já tem os scripts de operação) ou novo repo
   `~/projects/higienizador/` — recomendar.
3. Instalação no druska: ffmpeg + exiftool, diretórios, permissões (só o Alex), sem systemd
   (roda sob demanda via `ag`/cron).
4. Integração: quem chama (após download do Drive, antes do upload do manifesto); lote de teste
   com 5 vídeos → comparar ffprobe antes/depois → mostrar que os 6 furos sumiram.
5. Teste de qualidade: SSIM/pSNR entre original e higienizado (deve ser alto — CRF 20), e
   verificação manual de 1 vídeo.

## 5. Restrições duras

- Read-only em produção. Instalar ffmpeg no druska é OK (druska = staging/lab do Alex), mas o
  plano precisa da aprovação do Alex antes de executar `apt install`.
- Não tocar nos vídeos do Weuker (servidor dele). Não alterar nada no Contabo.
- O lote de teste não publica nada — só higieniza e compara.

## 6. Entregável do PLANO

- [ ] `docs/plans/PF6-higienizador.plan.md`: script proposto (ou esboço com todos os filtros),
  comandos de instalação druska, lote de teste, critérios de verificação (ffprobe + SSIM), riscos.

## 7. Ponteiros

| O quê | Onde |
|---|---|
| Script dele (ler ANTES de planejar) | `~/projects/weuker/yesmidia/app/higienizar/processar_conteudo.sh` (125 linhas) |
| Variante Python (crop sem encolher) | estudo `02-pipeline-midia.md` §1.4 (`hygiene_core.py`) |
| 6 furos (detalhados) | `~/projects/weuker/yesmidia/estudo/00-SINTESE.md` §2.2 |
| Riscos de forjar proveniência | `~/projects/weuker/yesmidia/estudo/08-omni-e-geracao-video.md` §3.4 |
| druska acesso | `ssh alex@druska` (staging, Coolify) |
| MASTER_PLAN | `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` |

**Devolva o plano e pare.**
