"""
Fatia o parágrafo monolítico do colega nos blocos do padrão da casa.

NÃO reescreve nada: devolve SPANS (índices) do texto original. Concatenar os
spans na ordem devolve o prompt caractere por caractere — é isso que a
invariante testa. Um bloco pode ter mais de um span, porque no original o
"negative" aparece no meio (a regra de fundo sem texto) e de novo no fim.

As âncoras abaixo foram medidas: cada uma aparece em 500/500 dos prompts do
seu arquivo. `atletico` veio de um template diferente de `campeoes`/`concorrente`.
"""
import re


class SliceError(Exception):
    pass


# Cada âncora marca o INÍCIO de um span novo. O texto antes da primeira âncora
# é a persona. A ordem da lista é a ordem em que elas aparecem no prompt.
_ANCHORS = {
    'campeoes': [
        (re.compile(r'CRITICAL MANDATORY RULE'), 'technical'),
        (re.compile(r'He is wearing\b'), 'wardrobe'),
        (re.compile(r'Shallow depth of field'), 'technical'),
        (re.compile(r'The background has absolutely NO'), 'negative'),
        (re.compile(r'He speaks naturally'), 'technical'),
        (re.compile(r'Never CGI\.'), 'negative'),
    ],
    'atletico': [
        (re.compile(r'The shot stays tightly'), 'technical'),
        (re.compile(r'Wearing\b'), 'wardrobe'),
        (re.compile(r'Intimate close-up framing'), 'technical'),
        (re.compile(r'The background has absolutely NO'), 'negative'),
        (re.compile(r'He is speaking naturally'), 'technical'),
        (re.compile(r'Never CGI,'), 'negative'),
    ],
}
_ANCHORS['concorrente'] = _ANCHORS['campeoes']

# Onde cortar a frase "wearing X, <lugar>" entre roupa e cenário.
#  - campeoes/concorrente: a roupa tem vírgulas, então o corte é na vírgula
#    seguida de uma palavra de lugar/postura (500/500).
#  - atletico: o trecho tem exatamente UMA vírgula (500/500), então corta nela.
_PLACE_WORDS = (
    r'(?=(?:seated|standing|leaning|sitting|resting|reclining|walking|in |at |on |'
    r'by |near |inside|outside|overlooking|beside|against|surrounded|with the)\b)'
)
_SPLIT_RE = {
    'campeoes': re.compile(r',\s+' + _PLACE_WORDS),
    'concorrente': re.compile(r',\s+' + _PLACE_WORDS),
    'atletico': re.compile(r',\s+'),
}


def slice_video(prompt, file_key):
    anchors = _ANCHORS.get(file_key)
    if anchors is None:
        raise SliceError(f'file_key sem âncoras definidas: {file_key}')

    cuts = [(0, 'persona')]
    for rx, block in anchors:
        m = rx.search(prompt)
        if not m:
            raise SliceError(f'âncora ausente ({file_key}): {rx.pattern}')
        if m.start() <= cuts[-1][0]:
            raise SliceError(f'âncoras fora de ordem ({file_key}): {rx.pattern}')
        cuts.append((m.start(), block))

    # Separa wardrobe|cenario dentro do span da roupa.
    w = next(i for i, (_, b) in enumerate(cuts) if b == 'wardrobe')
    w_start = cuts[w][0]
    w_end = cuts[w + 1][0]
    sp = _SPLIT_RE[file_key].search(prompt, w_start, w_end)
    if not sp:
        raise SliceError(f'corte roupa/cenário não encontrado ({file_key})')
    # +1 deixa a vírgula no fim da roupa; blocks_from_spans a apara na renderização.
    cuts.insert(w + 1, (sp.start() + 1, 'cenario'))

    return [(start, cuts[i + 1][0] if i + 1 < len(cuts) else len(prompt), block)
            for i, (start, block) in enumerate(cuts)]


def blocks_from_spans(prompt, spans):
    out = {}
    for start, end, block in spans:
        piece = prompt[start:end].strip().rstrip(',').strip()
        out[block] = f'{out[block]} {piece}'.strip() if block in out else piece
    return out
