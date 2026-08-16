import json, re, collections

rows = {json.loads(l)['id']: json.loads(l) for l in open('pf2-non-solo-staging.jsonl')}
prod = {json.loads(l)['id']: json.loads(l) for l in open('pf2-non-solo-prod.jsonl')}
by_code = {r['scenario_code']: r for r in rows.values()}

SELFIE_LANG = re.compile(
    r'\b(selfie|selfies|phone|iphone|smartphone|webcam|mirror|vlog|reel|'
    r'filming|filmed|films|recording|footage|handheld)\b'
    r'|camera held|holds? his phone|captures? (the moment|himself)|films himself',
    re.IGNORECASE)

# ── Caso A — reclassificar para 'solo' (descrição é selfie ESTÁTICO, sem movimento real)
RECLASSIFY = {
 'G15-ARQ-13': 'films himself parado dentro do museu, gesticula para um detalhe — sem deslocamento',
 'G15-ARQ-16': 'films himself parado no corredor do hotel ("stands at ease") — sem deslocamento',
 'G15-BOM-06': 'fala para a câmera parado na trilha ("breathing easy") — sem deslocamento',
 'G15-BOM-07': 'pausa da corrida, mãos nos joelhos olhando para a câmera — estático',
 'G15-BOM-13': 'films himself parado na trilha falando de preparo mental — sem deslocamento',
 'G15-BOM-14': 'fala para a câmera parado na pista, meio do treino — estático',
 'G15-MED-01': 'pausa na trilha ao nascer do sol ("pauses") — estático',
 'G15-MED-05': 'em pé no paddleboard, lago parado — estático',
 'G15-MED-07': 'pausa escorado na bike ("pauses astride") — estático',
 'G15-MED-11': 'recupera o fôlego parado na pista — estático',
 'G15-MED-12': 'remo apoiado, caiaque parado no estuário — estático',
 'WKS045': 'pausa da corrida na praia ("Paused during morning run") — estático',
 'WKS049': 'pausa na trilha ("Paused on a mountain trail") — estático',
 'WKS050': 'pausa do passeio de bike ("Paused during coastal bike ride") — estático',
}

# ── Caso B — editar descrição (cena é genuinamente de movimento; sai só a linguagem de selfie)
EDIT = {
 'BEA04': ("authentic walking selfie angle.", "cinematic camera tracking alongside as he walks."),
 'BEA08': ("selfie with sailing movement.", "cinematic camera tracking with the sailing movement."),
 'BEA14': ("Walking along the beach at sunset, camera looking back over shoulder, footprints in sand behind, warm orange sky reflecting on wet sand, peaceful romantic energy, movement selfie.",
           "Walking along the beach at sunset, footprints in sand behind, warm orange sky reflecting on wet sand, peaceful romantic energy, cinematic camera tracking alongside as he walks."),
 'CAP-S7': ("view, the captain holds his phone up, capturing the beautiful scenery. The warm",
            "view. The warm"),
 'CAR18': ("collector lifestyle energy, masculine pride, walking selfie angle.",
           "collector lifestyle energy, masculine pride, cinematic camera tracking alongside as he walks."),
 'G15-ARQ-19': [("architect in his 50s films himself walking through", "architect in his 50s walks through"),
                ("eye, vertical selfie framing absorbing the layered history.", "eye, the camera tracking alongside and absorbing the layered history.")],
 'G15-MUS-16': ("He films himself handheld, vertical framing capturing",
                "The camera tracks alongside him, vertical framing capturing"),
 'G15-VIN-01': ("Intimate vertical selfie from close, rows receding",
                "Intimate vertical framing with the camera tracking alongside, rows receding"),
 'MED-S5': ("Walking along a serene beach at sunrise, a mature man captures the moment on his phone.",
            "Walking along a serene beach at sunrise, a mature man moves at an unhurried pace."),
 'R05': ("relaxed stride, camera held at selfie angle while walking,",
         "relaxed stride, cinematic camera tracking alongside while walking,"),
 'R08': ("confident posture in saddle, holding camera for selfie while riding slowly,",
         "confident posture in saddle, cinematic camera tracking alongside while riding slowly,"),
 'WKS013': ("cinematic pilot-off-duty energy, wide angle selfie.",
            "cinematic pilot-off-duty energy, wide angle tracking shot."),
 'WKS027': ("relaxed vacation energy, walking selfie angle.",
            "relaxed vacation energy, cinematic camera tracking alongside as he walks."),
 'WKS055': ("pausing mid-step to look back at camera, selfie framing.",
            "pausing mid-step to look back at camera, cinematic tracking framing."),
 'WKS090': ("pausing mid-step to look back at camera, selfie framing.",
            "pausing mid-step to look back at camera, cinematic tracking framing."),
 'WKS080': ("end-of-day freedom energy, selfie with marina and sunset water behind.",
            "end-of-day freedom energy, cinematic camera tracking with marina and sunset water behind."),
 'WKS115': ("end-of-day freedom energy, selfie with marina and sunset water behind.",
            "end-of-day freedom energy, cinematic camera tracking with marina and sunset water behind."),
}

DUPLICATES = {'WKS090': 'WKS055', 'WKS115': 'WKS080'}

out, problems = [], []
for r in sorted(rows.values(), key=lambda r: (r['scenario_type'], r['scenario_code'])):
    code, desc, stype = r['scenario_code'], r['scenario_description'], r['scenario_type']
    entry = {'id': r['id'], 'scenario_code': code, 'scenario_name': r['scenario_name'],
             'scenario_type': stype}
    if code in RECLASSIFY:
        entry.update(action='reclassify', scenario_type_new='solo', reason=RECLASSIFY[code])
    elif code in EDIT:
        pairs = EDIT[code]
        if isinstance(pairs, tuple): pairs = [pairs]
        newdesc, ok = desc, True
        for old, new in pairs:
            if old not in newdesc:
                problems.append(f'{code}: trecho a substituir NAO encontrado -> {old!r}')
                ok = False
                break
            newdesc = newdesc.replace(old, new)
        if not ok: continue
        if SELFIE_LANG.search(newdesc.replace('shot on iPhone', '')):
            problems.append(f'{code}: descricao nova AINDA tem linguagem de selfie -> {newdesc}')
        entry.update(action='edit_desc', old_description=desc, new_description=newdesc)
        if code in DUPLICATES:
            entry['flag'] = f'duplicata textual de {DUPLICATES[code]} — candidato a inactive, decisão do Alex (não incluído nesta rodada)'
    elif stype == 'vehicle':
        entry.update(action='keep',
                     reason="nenhuma technical_spec ATIVA tem camera_type='vehicle' (staging e prod) → pickCompatibleTechSpec cai no fallback 'Standard Veo3 Selfie'; a linguagem de selfie é COERENTE com a spec efetiva. Revisar se/quando uma spec vehicle for criada.")
    elif stype == 'situational_character':
        entry.update(action='keep',
                     reason="spec companion ('Daughter Selfie') é literalmente um selfie tirado pela acompanhante — selfie não conflita aqui (plano §5.2 caso C).")
    else:
        entry.update(action='keep', reason='sem linguagem de selfie na descrição')
    # marca se a regex acusa a descricao atual
    entry['selfie_lang_hits'] = sorted({m.group(0).lower() for m in SELFIE_LANG.finditer(desc)})
    entry['also_in_prod'] = r['id'] in prod
    out.append(entry)

json.dump(out, open('PF2-fix1-3-classification.json', 'w'), ensure_ascii=False, indent=1)
c = collections.Counter(e['action'] for e in out)
print('total:', len(out), dict(c))
print('só os com linguagem de selfie:', sum(1 for e in out if e['selfie_lang_hits']))
print('também em prod:', sum(1 for e in out if e['also_in_prod']), '/', len(out))
print('PROBLEMAS:', problems if problems else 'nenhum')
