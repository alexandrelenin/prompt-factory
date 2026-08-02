"""
Atribui (página, slot, dia) a cada item, respeitando cota fixa por página.

A afinidade é preferência, não regra: cada arquétipo tem exatamente 1 vaga por
slot por dia. Itens com afinidade rara (chef, carpinteiro…) são colocados
primeiro, porque quase não competem; `magnata` é o mais disputado (493
candidatos para ~187 vagas) e o excedente escorre para as vagas livres.
"""
import collections
import datetime

from .router import ARCHETYPES, SLOTS, affinity, slot_preference

START_DATE = '2026-08-01'
IMAGE_SLOTS_PER_DAY = 4  # os 4 slots `photo`; o slot 19:30 `quote` não recebe nada deste lote


def _date_at(offset):
    d = datetime.date.fromisoformat(START_DATE) + datetime.timedelta(days=offset)
    return d.isoformat()


def _demanda(items):
    """Quantos itens citam cada arquétipo (uma pista basta). Medido nos 1500:
    `magnata` ~490 candidatos para 190 vagas, enquanto chef/carpinteiro/etc.
    aparecem poucas dezenas de vezes — e QUASE SEMPRE junto com magnata, porque
    as pistas dele (luxury/upscale/resort) são genéricas e casam em quase tudo."""
    c = collections.Counter({a: 0 for a in ARCHETYPES})
    for it in items:
        for a in affinity(it['prompt']):
            c[a] += 1
    return c


def _prefer_arch(hits, demanda):
    """Pista específica ganha de pista genérica: entre os arquétipos que casaram,
    o menos disputado primeiro. Uma cena de cozinha em hotel de luxo vai pro
    `chef`, não pro `magnata`, que tem candidato de sobra."""
    return sorted(hits, key=lambda a: (demanda[a], ARCHETYPES.index(a)))


def _ordered(items, demanda):
    """Quem tem menos alternativa escolhe primeiro: item com pista rara antes de
    item com pista disputada, e sem-pista por último. Sem isso o excedente de
    `magnata` ocupa as vagas dos raros antes de eles chegarem. Empate pelo
    código, que é único e estável → determinismo."""
    def key(it):
        hits = affinity(it['prompt'])
        if not hits:
            return (1, 0, it['code'])
        return (0, min(demanda[a] for a in hits), it['code'])
    return sorted(items, key=key)


def _menos_carregados(carga):
    """Arquétipos do menos ao mais usado — desempata pela ordem canônica.
    Usado só para escolher entre vagas empatadas no mesmo dia; é o que espalha
    o último dia (parcial) entre as 8 páginas em vez de encher 4 delas."""
    return sorted(ARCHETYPES, key=lambda a: (carga[a], ARCHETYPES.index(a)))


def _melhor_vaga(vagas, candidatas):
    """Primeira vaga com o menor dia livre. As candidatas vêm em ordem de
    preferência, e só um dia ESTRITAMENTE menor desbanca — logo, empate no
    mesmo dia é resolvido pela preferência."""
    vistas = set()
    melhor = None
    for cand in candidatas:
        if cand in vistas:
            continue
        vistas.add(cand)
        dia = vagas[cand]
        if melhor is None or dia < melhor[0]:
            melhor = (dia, cand)
        if melhor[0] == 0:
            break  # não dá pra fazer melhor que o primeiro dia livre
    return melhor


def _teto(numerador, divisor):
    return -(-numerador // divisor)


def _escolher(vagas, carga, prefer_arch, chaves_slot, quota, horizonte):
    """A vaga do item. Duas regras, nesta ordem:

    1. **Afinidade primeiro, mesmo que num dia mais adiante.** O guloso ingênuo
       ("menor dia livre entre todas") joga fora a afinidade: com 5 vagas por
       dia por página, o 6º item de `chef` acha dia 0 livre em outra página e vai
       pra lá. Aqui ele espera o próximo dia livre do `chef`.
    2. **Cota manda.** A página só aceita afinidade enquanto não estourar a cota
       (`quota`) nem o horizonte de dias. `magnata` tem ~490 candidatos para ~190
       vagas — o excedente escorre para a página menos carregada.
    """
    # um arquétipo por vez, na ordem da preferência: a pista mais específica só
    # perde a vez se a página dela estiver cheia — nunca por causa de um dia
    # mais cedo numa página que casa pior.
    for arch in prefer_arch:
        if carga[arch] >= quota:
            continue
        dia, cand = _melhor_vaga(vagas, [(arch, s) for s in chaves_slot])
        if dia < horizonte:
            return dia, cand
    return _melhor_vaga(vagas, [(a, s) for a in _menos_carregados(carga)
                               for s in chaves_slot])


def _schedule(items, slots_de, chaves_slot):
    """Núcleo comum de vídeo e imagem: 1 item por (página, slot, dia)."""
    vagas = {(a, s): 0 for a in ARCHETYPES for s in chaves_slot}
    carga = collections.Counter({a: 0 for a in ARCHETYPES})
    demanda = _demanda(items)
    quota = _teto(len(items), len(ARCHETYPES))
    horizonte = _teto(len(items), len(ARCHETYPES) * len(chaves_slot))
    out = []
    for item in _ordered(items, demanda):
        prefer_arch = _prefer_arch(affinity(item['prompt']), demanda)
        dia, (arch, slot) = _escolher(vagas, carga, prefer_arch, slots_de(item),
                                      quota, horizonte)
        vagas[(arch, slot)] = dia + 1
        carga[arch] += 1
        out.append({**item, 'page_archetype': arch, 'date': _date_at(dia),
                    'slot': slot, 'seq': 1})
    return out


def schedule_videos(items):
    # o slot do vídeo é o horário, escolhido pelo tom da fala
    return _schedule(items, lambda it: slot_preference(it['fala'], it['tag']), SLOTS)


def schedule_images(items):
    # imagem não tem horário: os 4 slots `photo` do dia são intercambiáveis,
    # então o `slot` numérico só existe para não passar de 4 por página por dia.
    chaves = list(range(IMAGE_SLOTS_PER_DAY))
    out = _schedule(items, lambda it: chaves, chaves)
    for r in out:
        r.pop('slot')
    return out
