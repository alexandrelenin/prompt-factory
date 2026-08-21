# Estudo — geração de legendas: o prompt do app do Weuker × o nosso motor

**Data:** 2026-08-21 · **Perímetro:** só a legenda — o prompt dele que abastece o pool do app de
postagem (`yesmidia`) e os nossos dois (três) caminhos de legenda no prompt-factory.
**Método:** leitura do código dos dois lados + **medição em PRODUÇÃO** (`generated_prompts`,
3.640 registros) — leitura autorizada pelo Alex em 21/08, **nenhuma escrita**.
**Precede:** `ESTUDO-YESBOOSTER-2026-08-18.md` (§4 e §5, o prompt dele transcrito) e
`ESTEIRA-COMPARATIVO-2026-08-19.md` (§2.1 e §2.4, a esteira inteira).

> **Resumo em uma linha:** a nossa doutrina de legenda é melhor que a dele — e **não chegou à
> produção**. Zero das 2.860 legendas em prod usam o catálogo de CTA da PF-1; 85% vêm de um
> **espelho congelado em Python** cuja trava de drift está vermelha no repo.

---

## 1. As duas features não são a mesma coisa

| | **Dele** — `yesmidia` (app de postagem) | **Nosso** — prompt-factory |
|---|---|---|
| Onde vive o prompt | string estática no **frontend**, `/opt/yesmidia/webapp/static/app.js:485`, com botão de copiar | system prompt no **servidor**, `api/server.js:499` (`CAPTIONS_FACTORY`), sobreponível em runtime pela coleção `ai_prompts` (`getSystemPrompt`, cache 60s) |
| Quem executa | humano: cola no ChatGPT, copia 200 legendas separadas por `---`, cola de volta | `/api/generate-captions` chama o provider (`ai_providers`), `json_schema` strict → `hook`/`cta`/`hashtags` |
| Lote | **200 de uma vez, num único contexto** | 20 por chamada (`src/pages/BulkGenerator.jsx:552`), cada lote **cego** para os anteriores |
| Saída | pool `.txt` por conta/idioma, FIFO destrutivo, dedupe no append | registro no PB, pareado por identidade (`c_<id>`) |
| Custo / dependência | zero (assinatura do ChatGPT dele) | provider pago e frágil (modelo de raciocínio estourando `max_tokens`) |
| Superfície | Facebook | Instagram Reels |

Vale registrar a ironia de origem: a doutrina de CTA que **nós** usamos (uma ação, baixo esforço,
proibido "cuéntame tu historia") foi copiada do **fork do prompt-factory** dele, não deste app. O
prompt do app de postagem é **mais velho e mais fraco** que a doutrina dele mesmo — pede
"comentar, etiquetar o reaccionar" na mesma linha, exatamente o multi-ação que a PF-1 tirou do
nosso.

### 1.1 Nós temos três caminhos de legenda, não dois

1. **IA** — `CAPTIONS_FACTORY` (`api/server.js:499`), doutrina PF-1 completa.
2. **Piso sem IA** — `generateCaption` (`src/lib/promptEngine.js:147`), catálogo `captionTemplates`
   (47 CTAs), determinístico por seed da fala, com a fala virando gancho (plano 010,
   `CAPTION_FROM_SPEECH_TEXT = true`).
3. **Importador** — `scripts/colleague_import/captions.py`, que se declara "espelho de
   `promptEngine.js`". **É este que produziu 85% das legendas de produção** — e está congelado na
   doutrina anterior à PF-1.

O caminho 3 não aparecia em nenhum comparativo anterior. É o que manda hoje.

---

## 2. O que foi medido em prod (2.860 legendas)

`generated_prompts`: 3.640 registros, **2.860 com legenda**, 780 sem (todas de junho —
475 `generated`, 300 `posted`, 5 `video_ready`; legado pré-legenda, não é regressão).

| grupo | n | mediana | p90 | CTA depois do char 125 | CTAs distintos | top-1 | top-10 | nomeia a ação | multi-ação | com `?` | legendas únicas |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **todas** | 2.860 | 190 | 254 | 30% | 459 | 11% | 50% | 65% | 15% | 78% | 73% |
| template ANTIGO (importador) | 2.436 | 201 | 256 | 35% | **37** | 13% | 59% | 75% | 15% | 78% | 68% |
| IA pré-PF-1 (jun/jul) | 424 | 156 | 187 | 0% | 422 | 0% | 3% | **8%** | 15% | 82% | 100% |
| **template PF-1** | **0** | — | — | — | — | — | — | — | — | — | — |

Quebrando o grupo do importador pelo formato do gancho:

| | n | mediana | gancho mediana | CTA depois do char 125 |
|---|---:|---:|---:|---:|
| gancho = **a fala** (`caption_from_fala`, é o formato do motor hoje) | 1.500 | **235** | 128 | **57%** |
| gancho = template curto | 936 | 157 | 48 | 0% |

**Referência dele** (estudo de 18/08): mediana **107** chars na conta de volume (A), 173 (B),
221 (C); o CTA mais frequente da operação inteira dele aparece 37× em ~1.300 = **3%**.

---

## 3. Achados

### 3.1 🚨 A doutrina PF-1 não chegou à produção — e não é deploy atrasado

**Zero** das 2.860 legendas em prod usam algum dos 47 CTAs do catálogo atual. 2.436 (85%) usam os
37 CTAs do catálogo **antigo**, que só existe hoje em `scripts/colleague_import/captions.py`.

Não é o bundle velho: verifiquei por conteúdo no bundle servido
(`https://prompt-factory.readclarito.com/prompt-factory/assets/index-DNELmJVo.js`) — as frases da
PF-1 estão lá (`escríbeme algo bonito aquí`, `Comenta AMÉN si crees`) e as antigas sumiram
(`Etiqueta a esa amiga…`, `Guarda este video…` = 0 ocorrências). O código está no ar.

**A causa é a rota:** o volume de produção entrou pelo **importador Python**, não pelo app — e o
app está parado desde então **porque a operação está em fase de teste** (confirmado pelo Alex em
21/08; é decisão, não falha). Quando a geração pelo app voltar, ela volta com a PF-1 e o parque
existente continua com a doutrina velha: os dois catálogos vão conviver na mesma conta. A
doutrina viaja no motor JS; a produção sai pelo espelho Python. Mesmo defeito de forma que o dele
— doutrina num lugar, legenda produzida em outro — só que no nosso caso os dois lugares são
nossos e um deles ninguém olha.

### 3.2 🚨 A trava de drift do espelho está VERMELHA no repo

`scripts/__tests__/test_captions.py::test_espelho_dos_templates_bate_com_o_motor_js` **falha
agora** (`47 == 37` → AssertionError; 7 passam, 1 falha). O comentário no topo do módulo diz
"Não edite aqui sem editar lá — test_captions.py quebra se divergirem": quebrou, e a divergência
foi para produção assim mesmo.

Pior: **a trava só compara `hook`, nunca `cta`**. Se as duas listas tivessem o mesmo tamanho, a
troca inteira dos CTAs (que é o que a PF-1 fez) passaria despercebida.

### 3.3 O CTA cai abaixo da dobra em 57% do formato atual

O plano 010 mandou a **fala** virar o gancho. A fala é longa: gancho mediano de **128 chars**,
legenda mediana de **235**. Resultado: em **57%** dessas legendas o CTA — que a nossa própria
doutrina chama de "lo más importante de la legenda" — só aparece depois do corte do "ver mais".
No formato dele (2 linhas de poema + linha de CTA, mediana 107) o pedido está sempre visível.

Nos caminhos de gancho curto (template curto e IA) o número é **0%**. Ou seja: o problema não é a
doutrina, é o comprimento do gancho.

### 3.4 A nossa concentração de CTA é pior que o vazamento dele

Ele: CTA mais frequente = 3% da operação (e é vazamento do exemplo do prompt — defeito dele).
Nós: **um único CTA cobre 11%** das legendas ("¿Tú sí? Déjame saber en los comentarios." 318×) e
os **top-10 cobrem 50%**. No grupo do importador são **37 CTAs para 2.436 legendas**.

A frase que repetimos — "ele opera um repertório, nós operamos uma doutrina" — não se sustenta na
saída medida: no eixo do CTA a nossa variedade é **menor** que a dele.

### 3.5 Vazamento do exemplo: o texto não vazou, o esqueleto vazou

Os 3 CTAs de exemplo do `CAPTIONS_FACTORY` aparecem **0 vezes** literalmente (exato, sem emoji e
como substring). O `NO copies estos ejemplos` segurou o texto.

O único lote gerado com o prompt PF-1 (18/08, 40 legendas) mostra o esqueleto reaparecendo:
`déjame un comentario` 4×, `quiero leer tu comentario` 2× → **6/40 (15%)**, incluindo
`Quiero leer tu comentario, preciosa 😘👇` contra o exemplo `Quiero leer tu comentario, mi amor 😏👇`
— trocou o termo de carinho e o emoji, manteve a frase. **Amostra de 40: indício, não conclusão.**

### 3.6 O lote PF-1 desobedece o próprio prompt em 45% dos CTAs

Dos 40 CTAs gerados sob a doutrina nova:

| regra do prompt | resultado |
|---|---|
| termo de carinho | 39/40 ✅ |
| 👇 | 40/40 ✅ |
| sem `?` | 36/40 ✅ |
| CTAs distintos | 39/40 ✅ |
| CTA acima da dobra | 40/40 ✅ |
| **"OBLIGATORIO: nomear a ação (comenta/coméntame/comentario/escríbeme)"** | **22/40 — 45% violam** |
| **insinuações que o prompt lista como proibidas** | 3/40 (`Quiero leerte aquí`, `Dime algo aquí`) |
| **"PROHIBIDO: cuéntame tu historia"** | 1/40 (`Cuéntame tu historia favorita aquí, mi vida`) |

A regra existe, está em maiúsculas, e **não há validação que a aplique**:
`validateAndFilterCaptions` (`api/server.js:202`) só confere que os três campos são strings
não-vazias. A doutrina é conselho, não contrato.

### 3.7 Quatro defeitos de código expostos pela comparação

1. **Jogamos fora a estrutura que pedimos.** O `json_schema` devolve `hook`, `cta` e `hashtags`
   separados e `BulkGenerator.jsx:567` **concatena numa string** antes de salvar. Perdemos a
   granularidade que permitiria PATCH só do CTA e A/B por componente — que é exatamente o que o
   desenho em blocos dele (§4 do estudo de 18/08) tem de graça.
2. **Desalinhamento legenda↔fala em provider sem structured output.**
   `validateAndFilterCaptions` **encurta o array**; o `forEach((c, j)) → results[i + j]`
   (`BulkGenerator.jsx:563-568`) assume índice preservado. Um item filtrado desloca todos os
   seguintes — a legenda vai para a fala errada. É o defeito que criticamos nele ("legenda e vídeo
   se encontram por acaso"), silencioso e do nosso lado. Nada no schema faz o modelo ecoar o índice.
3. **Falha de legenda é silenciosa.** `if (response.ok)` sem `else`: o lote que falha cai para
   template e ninguém conta — ao contrário do `dropped` que já sinalizamos para prompts.
4. **Sem memória entre lotes e sem dedupe.** Para falas mandamos a lista do que já existe
   ("NUNCA repitas frases que ya existen"); para legendas, **não** — o user message manda só as
   falas (`api/server.js:580`). Medido: **2.086 legendas distintas em 2.860 (73%)**; 320 textos
   repetidos, um deles 8×.

---

## 4. Prós e contras

### O que ele faz melhor

1. **Lote de 200 num contexto só** — `"Ninguna legenda puede repetirse"` só funciona porque as 200
   estão na mesma resposta. Os nossos 20 por chamada não se enxergam.
2. **Legenda curta** (mediana 107) — o CTA cabe antes da dobra por construção.
3. **Exigência de forma no corpo** — poema de verdade, metáfora, ritmo. Nós pedimos "prenda em 1
   segundo" e nada sobre construção figurada.
4. **Desenho fatorial** (conta @yesviral): 6 moldes × 25 variações, CTA fixo por bloco → dá para
   **atribuir desempenho** a molde/CTA/emoji.
5. **Dedupe na entrada** (`add_captions`, contra o pool e contra as usadas).
6. **Custo zero e sem dependência de provider** — o caminho manual nunca cai.

### O que nós fazemos melhor

1. **Doutrina versionada e editável em runtime** (`ai_prompts` + migrations), não string congelada
   no frontend. *(Com a ressalva do §3.1: versionada num caminho, congelada no outro.)*
2. **Doutrina medida e explícita** — uma ação, baixo esforço, proibições nomeadas, cláusula de
   **PRECEDÊNCIA** sobre o guia do concorrente.
3. **Pareamento por identidade** (`c_<id>`) contra o pareamento por ordem de fila dele — é o que
   deixa corrigir legenda com PATCH.
4. **Piso determinístico sem IA** — provider fora do ar não para a esteira; regerar não troca tudo.
5. **Revisor** (`/api/review-pending` + palavras proibidas). Ele não tem nada — tanto que
   `[POEMA NNNN]` é publicável no pool da equipe dele.

---

## 5. O que aproveitar, em ordem de valor

| # | Item | Origem | O que resolve | Esforço |
|---|---|---|---|---|
| 1 | **Fechar a rota do importador**: fazer o `captions.py` importar a doutrina de uma fonte única (ou gerar o catálogo a partir do JS no build) e **estender a trava de drift para os CTAs** | §3.1, §3.2 | a doutrina passa a valer para o que realmente vai ao ar | baixo |
| 2 | **Teto de comprimento com o CTA acima da dobra** — cortar/resumir o gancho (~90-110 chars), CTA em linha própria, hashtags fora do corpo | mediana 107 dele | 57% das legendas hoje escondem o CTA | baixo (prompt + piso) |
| 3 | **Validar o CTA no servidor** — rejeitar/regerar CTA que não nomeia a ação, que traga insinuação proibida ou "cuéntame tu historia" | §3.6 | 45% de violação silenciosa | baixo |
| 4 | **Passar as legendas recentes no lote** (como já fazemos para falas) + dedupe na ingestão | `"ninguna puede repetirse"` + `add_captions` | 27% de repetição | baixo |
| 5 | **Guardar `hook`/`cta`/`hashtags` em campos separados** e montar só na exportação | corrige §3.7.1 | destrava PATCH de CTA e A/B por componente | médio (schema PB) |
| 6 | **Desenho em blocos para atribuição** — CTA fixo por bloco de N, variando só o corpo | @yesviral | hoje a atribuição é zero | médio (depende do #5) |
| 7 | **Botão "copiar prompt para colar no ChatGPT/Flow"** — o caminho manual dele como plano B de custo zero | app dele inteiro | provider fora do ar ou estourando token | baixíssimo |
| 8 | **Exigir construção figurada no corpo** (metáfora/comparação), não só "prenda em 1 segundo" | prompt dele | qualidade do corpo | baixo |

**O que NÃO copiar:** pool `.txt` FIFO, pareamento por ordem de fila, prompt no frontend, CTA
multi-ação ("comentar, etiquetar o reaccionar"), e exemplo literal dentro do prompt sem rotação.

---

## 6. Aberto

- **Correlacionar com desempenho.** Tudo aqui é forma, não resultado. O `code` (`c_<id>`) já
  permite cruzar legenda com comentários — falta a fonte de métrica do nosso lado.
- **Vazamento de esqueleto** medido em 40 legendas. Refazer com um lote de verdade gerado pelo
  prompt PF-1 antes de mudar os exemplos.
- **A dobra do Instagram** foi tratada como ~125 chars (valor de referência de feed). Para Reels o
  corte é mais agressivo ainda — vale confirmar no app antes de calibrar o teto do item 2.
- **`caption_from_fala` × doutrina:** se a fala já traz CTA de palavra-chave (as 520 de fé
  trazem), o CTA do template vira o **segundo** pedido da mesma legenda. Não medi quantas têm dois.

---

## Anexo — como reproduzir a medição (read-only)

```python
# auth superuser (creds em ~/.secrets/pb-superuser-prod.env; use a URL PÚBLICA, o PB_URL do env é interno)
# ⚠️ Cloudflare bloqueia User-Agent padrão do urllib (403 / error 1010) — sete um UA explícito.
POST https://prompt-factory-pb.readclarito.com/api/collections/_superusers/auth-with-password
GET  .../api/collections/generated_prompts/records?perPage=500&fields=id,code,caption,production_date,status
```

Classificação da origem de cada legenda: extrair o 2º bloco (`\n\n`) antes do separador
`\n.\n.\n.\n` e comparar com os CTAs de `scripts/colleague_import/captions.py` (antigo) e com os
de `captionTemplates` em `src/lib/promptEngine.js` (PF-1). O que não bate com nenhum é IA.
Verificação do bundle de prod por conteúdo (nunca por hash — `VITE_PB_URL` é embutido):
`curl <bundle> | grep -c "escríbeme algo bonito aquí"`.
