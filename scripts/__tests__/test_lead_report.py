"""A juncao por code e pura: recebe as duas listas e devolve as linhas casadas.

Nao toca em rede nem em banco — o extrator e que faz isso. Aqui provamos as regras que ja
nos morderam: casar por code, nao por ordem; nao inventar linha quando o post nao tem
legenda conhecida; e nao deixar a legenda do PocketBase sobrescrever a que foi PUBLICADA.
"""
from lead_report.join import juntar


def test_casa_por_code_nao_por_ordem():
    posts = [{"code": "c_b", "leads_d7": 3}, {"code": "c_a", "leads_d7": 1}]
    legendas = [{"code": "c_a", "caption": "A"}, {"code": "c_b", "caption": "B"}]
    linhas = {l["code"]: l for l in juntar(posts, legendas)}
    assert linhas["c_a"]["caption"] == "A" and linhas["c_a"]["leads_d7"] == 1
    assert linhas["c_b"]["caption"] == "B" and linhas["c_b"]["leads_d7"] == 3


def test_post_sem_legenda_conhecida_vai_para_o_relatorio_marcado():
    linhas = juntar([{"code": "c_x", "leads_d7": 9}], [])
    assert len(linhas) == 1 and linhas[0]["caption"] is None


def test_legenda_sem_post_nao_entra():
    assert juntar([], [{"code": "c_y", "caption": "Y"}]) == []


def test_a_legenda_publicada_vence_a_do_pocketbase():
    """O que foi ao ar e o que o yesbot gravou em yb_autopost_items.caption.

    O registro do PocketBase pode ter sido editado depois da publicacao (ja aconteceu: a
    correcao de doutrina foi por PATCH em `caption`). Se a do PB sobrescrevesse, o relatorio
    mediria forma que nunca foi publicada — exatamente o erro que ele existe para evitar.
    """
    posts = [{"code": "c_a", "caption": "a que foi publicada", "leads_d7": 2}]
    legendas = [{"code": "c_a", "caption": "a que esta no PB hoje", "persona": "P10"}]
    linha = juntar(posts, legendas)[0]
    assert linha["caption"] == "a que foi publicada"
    assert linha["caption_pb"] == "a que esta no PB hoje"
    assert linha["persona"] == "P10"


def test_post_sem_code_nao_quebra_a_juncao():
    """476 dos posts nao tem `c_<id>` no nome — o extrator devolve code vazio para eles.

    Eles precisam entrar no relatorio assim mesmo: a legenda publicada esta em
    yb_autopost_items.caption e da para medir forma x lead neles, so nao da para ligar ao PB.
    """
    linhas = juntar([{"code": "", "caption": "sem code", "leads_d7": 4}], [{"code": "c_a", "caption": "A"}])
    assert len(linhas) == 1
    assert linhas[0]["caption"] == "sem code" and linhas[0]["caption_pb"] is None


# ─── extracao de hook/cta da legenda publicada ────────────────────────────────

from lead_report.extract import partes_da_legenda


def test_ignora_as_linhas_de_ponto_que_empurram_as_hashtags():
    """`.` sozinho numa linha e separador visual, nao CTA.

    Peguei esse errado na primeira versao: 647 das 1.147 linhas do relatorio de 22/08
    saiam com cta='.', o que tornaria qualquer analise de CTA sem sentido.
    """
    cap = ("Tu sonrisa es un enigma que quiero descubrir. 😊💖\n\n"
           "¿Qué la inspira cada día? ✨\n\n.\n.\n.\n#sonrisas #amor")
    hook_len, caption_len, cta = partes_da_legenda(cap)
    assert cta == '¿Qué la inspira cada día? ✨'
    assert hook_len == len('Tu sonrisa es un enigma que quiero descubrir. 😊💖')
    assert caption_len == len(cap)


def test_cta_e_a_ultima_linha_util_nao_a_primeira():
    cap = "Gancho aqui\n\nComenta 'AMÉN' si lo crees.\n\n#fe #amor"
    assert partes_da_legenda(cap)[2] == "Comenta 'AMÉN' si lo crees."


def test_legenda_de_uma_linha_so_tem_hook_igual_a_cta():
    assert partes_da_legenda('Frase unica.')[2] == 'Frase unica.'


def test_legenda_vazia_nao_quebra():
    assert partes_da_legenda('') == (0, 0, '')
    assert partes_da_legenda('\n\n .  \n#so #hashtag')[2] == ''
