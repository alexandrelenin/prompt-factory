# 010 — Padrão vencedor de legenda + pool de falas de fé

_2026-08-02. Feito e no ar em prod (dado puro, sem deploy)._

## O achado

O que faz os posts do Weuker performarem **não é a imagem** — é a legenda. Está
declarado nos cabeçalhos dos próprios arquivos-fonte:

- `COPIAR_500_PROMPTS_VIDEO_CAMPEOES_SEM_MAO_2026-07-25.md`:
  > _Baseado no relatório de engajamento real (**+62.000 comentários analisados**).
  > Padrão: **1ª pessoa + Fé/Deus + Amor Maduro + CTA direta ('AMÉN' / 'YO CREO' / 'SÍ')**._
- `COPIAR_500_PROMPTS_IMAGEM_VIRAL_FE_CORACAO_2026-07-13.md`:
  > _Réplica em escala do pack campeão (**posts 1.000+ comentários** da Corazones que
  > Conectan): **gestos vencedores** = mão no coração, presente com fita azul/dourada,
  > rosa vermelha, mãos em gratidão._
  > _Legendas: **padrão fé + CTA de palavra-chave ('AMÉN'/'Yo creo'/idade) + pergunta direta**._

⚠️ **Não são posts com texto na imagem.** O prompt de imagem dele diz literalmente
`no text, no watermark`. A frase vive na **legenda**; a imagem é um retrato quente
com um dos 4 gestos vencedores. O mecanismo é **isca de comentário por palavra-chave**.

## O buraco que isso revelou

| | fé/Deus | CTA de palavra-chave | pergunta direta | legendas distintas |
|---|---|---|---|---|
| 1500 vídeos | 792/1500 | 1100/1500 | 1500/1500 | — |
| 500 imagens (antes) | **0/500** | 333/500 | 250/500 | **24** (!) |

As imagens escaparam do padrão porque o arquivo-fonte de imagem **não traz fala
nenhuma** (são 500 linhas `🎨 PROMPT:` e nada mais), então o import preencheu com
`caption_from_templates` genérico — 24 legendas repetidas ~21× cada.

Causa raiz no motor: **`generateCaption(speech)` nunca lê `speech.speech_text`** —
só usa `emotion_category` pra sortear um template fixo (e com `Math.random`, o que
o torna não-determinístico). As legendas boas dos vídeos vieram do import, que
escreve a fala direto via `caption_from_fala`.

## O que foi feito

**Passo 1 — pool de falas de fé.** 521 falas únicas extraídas dos 3 arquivos de
vídeo (368 + 133 + 97), **520 inseridas** em `speeches`
(`scripts/import-faith-speeches.py`). Palavras-chave mais frequentes: AMÉN 53,
YO CREO 50, FE 43, GRACIAS DIOS 43, PAZ 43.

🔑 **Isolamento por construção:** elas entram com `emotion_category='fé'`, uma
categoria **nova**. Nenhum `posting_slots` de vídeo pede `'fé'` (eles pedem conexão
emocional / vulnerabilidade / curiosidade / pergunta direta / romance / nostalgia /
sedução leve), então **o motor de vídeo nunca as seleciona**. Os `image_slots` têm
`emotion_categories` **vazio** (= sem filtro), então as imagens as usam. Alimenta a
imagem sem mexer no vídeo.

**Passo 2 — legendas das 500 imagens regeradas** (`scripts/build-image-captions.mjs`
+ `scripts/patch-image-captions.py`), no formato `caption_from_fala`: fala de fé
(que já traz o CTA de palavra-chave) + pergunta direta + hashtags. Pareamento
fala↔post estável por índice sobre ordem `página → data → code` (nada de random).

**Passo 3 — 20 posts em `quote`** (1 a cada 25, espalhados pelas 8 páginas) para
teste A/B: o formato com a frase **em overlay na imagem**, que o pack do Weuker não
usa mas o app suporta. Já existe um `image_slots` de quote às 19:30.

## Resultado verificado (500)

| | antes | depois |
|---|---|---|
| legendas distintas | 24 | **500/500** |
| menção de fé/Deus | 0/500 | **488/500** |
| CTA de palavra-chave | 333/500 | 340/500 |
| pergunta direta ¿…? | 250/500 | **500/500** |
| `image_kind` | 500 photo | 480 photo + **20 quote** |

Quote: 20/20 com `Text overlay (Spanish…)` no prompt e 20/20 sem `text`/`caption`
no negative (o `OVERLAY_SUPPRESSORS` do plano 008 funcionando). Photos mantêm
`4:5 --ar 4:5` 480/480. Persona da página preservada 500/500. **Ids e códigos
`IMG-C-` intactos** (invariante do autopost).

## Rollback

- Legendas/kind/prompt: `docs/plans/010-captions-rollback.json`
- Falas inseridas: filtrar `speeches` por `emotion_category='fé'` (ou
  `legacy_id~'weuker-fe-'`) e apagar
- Estado anterior das imagens (persona do colega): `009-fix-images-rollback.json`

## Aberto

- **Medir o A/B**: photo (480) vs quote (20) — qual puxa mais comentário.
- **`generateCaption` ignora o texto da fala.** Enquanto for assim, todo lote novo
  gerado pelo app sai com legenda de template, não no padrão vencedor. Corrigir o
  motor para usar `speech_text` é o próximo passo óbvio — e aí o pool de fé passa a
  valer para tudo que o app gerar sozinho, não só para este lote corrigido à mão.
