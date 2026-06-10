# Content Diff: Weuker vs PB Prod

**Data:** 2026-06-10
**Task:** 260610-jg5 PLAN-2 Task 2
**PB Prod:** https://pb.institutosintonia.com.br

## Contagens por Collection

| Collection       | Total PB antes | Total Weuker | Únicos Weuker | Skipped (emoção) | Importados | Total PB depois |
|------------------|---------------|--------------|---------------|------------------|------------|-----------------|
| speeches         | 1164          | 1065         | 913           | 0                | 913        | 2077            |
| scenarios        | 410           | 290          | 121           | —                | 121        | 531             |
| outfits          | 173           | 68           | 20            | —                | 20         | 193             |
| technical_specs  | 1             | 4            | 3 novas       | —                | 3 criadas  | 4               |

## Critério de Dedup

**Método:** correspondência exata normalizada (sem fuzzy matching).

**Normalização aplicada:**
1. `unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode()`
2. `re.sub(r'\s+', ' ', result).strip().lower()`

Campo de dedup por collection:
- `speeches`: `speech_text`
- `scenarios`: `scenario_description`
- `outfits`: `outfit_description`

Um item do Weuker é importado apenas se seu texto normalizado NÃO estiver no set de textos normalizados do PB.

## Mapeamento de emotion_category

O PB do Alex possui 7 categorias canônicas (PT):
`conexão emocional`, `curiosidade`, `nostalgia`, `pergunta direta`, `romance`, `sedução leve`, `vulnerabilidade`

O Weuker usa 33 variantes (mix ES/PT). Mapeamento aplicado:

| Variante Weuker (normalizada) | Canônica PB |
|-------------------------------|-------------|
| conexão emocional, conexao emocional, conexion emocional | conexão emocional |
| curiosidade, curiosidad | curiosidade |
| nostalgia | nostalgia |
| romance, invitacion romantica, invitation romantica, afirmacion | romance |
| seducao leve, seduccion leve | sedução leve |
| vulnerabilidade, vulnerabilidad, motivacion | vulnerabilidade |
| pergunta direta, pregunta directa/direta, comentario, completa la frase, completacion de frase, eleccion a o b, encuesta binaria, engagement bait, engagement bait oi, identidad facil, confesion simple, like, si/no directo y personal, una palabra / emoji, pega, pedido de interaccion con recompensa, provocaciones | pergunta direta |

**Resultado:** 0 speeches descartados por emoção não mapeável — todas as 913 falas únicas tinham categoria mapeável.

## IDs Importados

### Speeches (913 itens — códigos WK0001..WK0913)

Primeiros 5 IDs: `mtb67y2s2hzlc8d`, `7t6y8h96wvbfo80`, `ve0in4edldz4icp`, `czpynnet3qgzx05`, `n3jws66r9usqyke`

### Scenarios (121 itens — códigos WKS001..WKS121)

Primeiros 5 IDs: `hmwe3gn0ug8wgz3`, `a5j29df80v6vl41`, `savxe002vrkfed0`, `ulykuvmj1qmnau7`, `gskeqeb24wke00p`

### Outfits (20 itens — códigos WKO001..WKO020)

Primeiros 5 IDs: `6kk548vvitg8qpn`, `8fn1vqjn2quj99m`, `68r3jn8eextw06g`, `38buhdells6u9mi`, `hg4ofkvz5u8f95u`

## Amostras de Itens Únicos Importados

### Speeches (primeiros 5)

| Código Weuker | Código PB | Emoção (mapeada) | Texto (truncado) |
|---------------|-----------|------------------|------------------|
| AI151 | WK0001 | pergunta direta | "Si piensas que el amor llega a cualquier edad, este mensaje es para ti. ¿Estás de acuerdo?" |
| AI152 | WK0002 | conexão emocional | "A veces las mejores historias de amor comienzan con un simple comentario. ¿Cuál es tu historia?" |
| AI153 | WK0003 | nostalgia | "Si alguna vez has sentido que el amor no tiene fronteras, quiero que lo compartas aquí." |
| AI154 | WK0004 | pergunta direta | "Dime, ¿qué es lo que más valoras en una relación? Estoy aquí para escucharte." |
| AI155 | WK0005 | vulnerabilidade | "Las mujeres fuertes me inspiran. ¿Quién te inspira a ti en tu vida diaria?" |

### Scenarios (primeiros 5)

| Código PB | Nome | Ambiente | Descrição (truncada) |
|-----------|------|----------|----------------------|
| WKS001 | Hospital Corridor Night | indoor | Standing in a hospital corridor at night, soft fluorescent lighting... |
| WKS002 | Doctor Office Window | indoor | Sitting at a doctor office desk near large window, city skyline... |
| WKS003 | Hospital Rooftop Break | outdoor | On hospital rooftop during golden hour break, city panorama behind... |
| WKS004 | Surgery Prep Room | indoor | In a surgery prep room, clean white and blue tones, surgical cap... |
| WKS005 | Hospital Cafeteria Late | indoor | Alone in hospital cafeteria late at night, coffee cup in hand... |

### Outfits (primeiros 5)

| Código Weuker | Código PB | Descrição (truncada) |
|---------------|-----------|----------------------|
| O04 | WKO001 | Brown leather jacket over plain white t-shirt, worn look, vintage cowboy... |
| O05 | WKO002 | Dark denim shirt with pearl snap buttons, slightly faded, tucked into jeans... |
| H-O01 | WKO003 | Black leather flight jacket with subtle shoulder patches, fitted... |
| H-O02 | WKO004 | Navy blue polo shirt, fitted, collar slightly popped... |
| H-O03 | WKO005 | Crisp white button-down shirt, sleeves rolled to elbows... |

## Nota sobre Quase-Duplicados

Não foi aplicado fuzzy matching — apenas correspondência exata normalizada. Itens com texto ligeiramente diferente (ex: pontuação ou espaçamento distintos) são considerados únicos. Inspeção amostral (5 itens aleatórios por collection) não identificou quase-duplicados óbvios — as falas do Weuker são em sua maioria textos distintos dos da operação do Alex.

## Erros

Nenhum erro de import (speeches=0, scenarios=0, outfits=0).
