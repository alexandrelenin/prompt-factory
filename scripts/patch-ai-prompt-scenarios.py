#!/usr/bin/env python3
"""
patch-ai-prompt-scenarios.py — APOSENTADO em 2026-08-18. Não use no fluxo normal.

🚫 QUEM PROPAGA DOUTRINA AGORA É MIGRATION, não este script (decisão do Alex, 18/08).
   Ver `deploy/pocketbase/pb_migrations/1700000021_ai_prompt_scenarios_role.js`. O
   motivo de aposentar: este script é um PASSO MANUAL que alguém precisa lembrar de
   rodar em cada ambiente depois de cada deploy. Quem esquecia deployava sem efeito
   nenhum, em silêncio — aconteceu na PF-1, na PF-3B e de novo em 18/08. Migration
   está no git, é revisada no diff e se aplica sozinha no boot do PocketBase.

   Para mudar o prompt de cenários: edite a constante em `api/server.js` E crie uma
   migration nova no molde da 1700000021, no MESMO commit
   (`src/lib/__tests__/aiPromptSync.test.js` reprova se você fizer só um dos dois).

   Este arquivo fica como ferramenta de emergência — inspecionar o diff de um
   ambiente, ou consertar um registro à mão fora de deploy. A migration respeita
   edição feita pela tela; este script SOBRESCREVE. Saiba o que está fazendo.

── documentação original ──────────────────────────────────────────────────────
sincroniza o system prompt de CENÁRIOS do banco com a constante
`SCENARIOS_FACTORY` do `api/server.js`.

🚨 O DEFEITO QUE ISTO CONSERTA (achado do Codex, a mesma armadilha que mordeu a PF-1):

    api/server.js:710
      { role: 'system', content: getSystemPrompt('scenarios', SCENARIOS_FACTORY) + guideSection }

    api/server.js:903-908
      function getSystemPrompt(key, factory) { … return promptCacheData?.get(key) ?? factory }

**O BANCO VENCE A CONSTANTE.** Existe um registro em `ai_prompts` com key='scenarios'
e é ELE que vai para o modelo; a constante só é usada se o registro não existir.
Ou seja: editar `SCENARIOS_FACTORY` (como a PF-3B fez, para declarar que
`family_moment` É selfie) **não muda nada em produção** sozinho. Este script é a
outra metade da mudança.

⚠️ LEIA O DIFF — o registro do PB pode estar defasado por MUITO mais do que esta
entrega. Medido em 2026-08-17: o `content` da prod tem 2.616 chars e é, palavra por
palavra, o SEED original da migration `1700000015_v4_schema_foundation.js`. A
constante em `api/server.js` evoluiu desde então (a regra de COHERENCIA DE ENCUADRE
da PF-2, entre outras) e hoje tem ~4.3k chars. Sincronizar traz **todas** essas
mudanças de uma vez, não só o `family_moment`. Isso provavelmente é o desejado (a
constante é a fonte mantida e o registro é que está velho), mas é decisão HUMANA:
por isso o dry-run imprime o diff unificado inteiro e escrever exige `--commit`.
Se você quiser SÓ o `family_moment`, edite o registro à mão pela UI.

O texto NÃO é duplicado aqui: é extraído de `api/server.js` em tempo de execução.
Duplicá-lo garantiria divergência na próxima edição da constante — que é
exatamente a classe de bug que este script existe para fechar.

Regras duras:
  • `--dry-run` é o PADRÃO. Escrever exige `--commit`.
  • Produção exige `PF3_PROD_OK=sim` (ou `PF1_PROD_OK=sim`) — ver `scripts/pf3_pb.py`.
  • Só PATCH de `content` e `default_content` no registro que já existe. **ABORTA se
    o registro não existir** — quem semeia é a migration `1700000015`, não este script.
  • Nenhum DELETE, nenhum wipe, nenhuma outra chave de `ai_prompts` tocada.
  • Grava SEMPRE (inclusive em dry-run) o log de rollback com o `content` e o
    `default_content` ANTERIORES, em `docs/plans/pf3b-rollback/`. Sem isso não há
    como voltar um prompt de milhares de caracteres.

Uso:
    set -a; . ~/.secrets/pb-superuser-staging.env; set +a
    export PB_URL=https://staging-prompt-factory-pb.readclarito.com
    python3 scripts/patch-ai-prompt-scenarios.py            # dry-run + diff + log
    python3 scripts/patch-ai-prompt-scenarios.py --commit   # aplica (staging)

Rollback: `docs/plans/pf3b-rollback/ai-prompt-scenarios-before-<timestamp>.json` traz
`{id, key, content_antes, default_content_antes}`; reverter = PATCH de volta.
Lembre que o Express tem cache de prompt — ver `promptCacheData` (api/server.js:875);
se houver TTL/refresh, o efeito só aparece depois dele.
"""
import argparse
import datetime
import difflib
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pf3_pb import (auth, banner, get_all, guard_write, req, target_url)  # noqa: E402

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVER_JS = os.path.join(RAIZ, 'api', 'server.js')
CONSTANTE = 'SCENARIOS_FACTORY'
CHAVE = 'scenarios'


def extrai_constante(caminho=SERVER_JS, nome=CONSTANTE):
    """Lê o template literal `const <nome> = \\`…\\`` de api/server.js.

    Extrair do arquivo (em vez de copiar o texto para cá) é o ponto: com duas
    cópias, a próxima edição da constante deixaria este script desatualizado em
    silêncio — o mesmo tipo de divergência que criou o defeito P1-b.
    """
    with open(caminho, encoding='utf-8') as fh:
        fonte = fh.read()
    m = re.search(r'const %s = `(.*?)`\n' % re.escape(nome), fonte, re.S)
    if not m:
        raise SystemExit(f'ABORTADO: não achei `const {nome} = ` em {caminho}.\n'
                         '  A constante foi renomeada ou deixou de ser template literal?')
    texto = m.group(1)
    if '${' in texto:
        raise SystemExit(f'ABORTADO: `{nome}` tem interpolação ${{…}} — o valor em tempo de '
                         'execução não é o texto literal, e sincronizar assim gravaria '
                         'a interpolação crua no banco.')
    if '`' in texto:
        raise SystemExit(f'ABORTADO: `{nome}` contém crase — a extração pode ter truncado.')
    return texto


def acha_registro(token, url):
    """O registro de ai_prompts da chave 'scenarios'.

    O campo é `key` no schema (migration 1700000015), mas há doc/relato chamando-o
    de `prompt_key` — aceitamos os dois para não falhar por nome de coluna.
    """
    registros = get_all(token, 'ai_prompts', {}, url=url)
    for r in registros:
        if r.get('key') == CHAVE or r.get('prompt_key') == CHAVE:
            return r, registros
    return None, registros


def main():
    ap = argparse.ArgumentParser(
        description=f'PF-3B — sincroniza ai_prompts[{CHAVE}] com a constante {CONSTANTE} '
                    '(dry-run por padrão).')
    ap.add_argument('--commit', action='store_true', help='escreve de verdade (padrão: dry-run)')
    ap.add_argument('--log-dir', default=os.path.join(RAIZ, 'docs', 'plans', 'pf3b-rollback'),
                    help='onde gravar o log de rollback (default: docs/plans/pf3b-rollback)')
    args = ap.parse_args()

    novo = extrai_constante()
    print(f'Constante {CONSTANTE} extraída de api/server.js: {len(novo)} chars, '
          f'{len(novo.splitlines())} linhas')
    if 'family_moment' not in novo:
        print('⚠️  ATENÇÃO: a constante extraída NÃO menciona family_moment. '
              'Você está na branch certa?')
    print()

    url = target_url()
    guard_write(url, args.commit)
    banner(url, args.commit, f'PATCH content + default_content em ai_prompts[key={CHAVE}]')

    token = auth(url)
    registro, todos = acha_registro(token, url)
    if registro is None:
        raise SystemExit(
            f'ABORTADO: não existe registro em `ai_prompts` com key="{CHAVE}" neste ambiente.\n'
            f'  Chaves encontradas: {[r.get("key") or r.get("prompt_key") for r in todos]}\n'
            '  Quem semeia é a migration `1700000015_v4_schema_foundation.js` — NÃO crie o\n'
            '  registro por aqui (criar do zero perderia o `label` e a convenção do repo).')

    antigo = registro.get('content') or ''
    antigo_default = registro.get('default_content') or ''
    print(f'Registro: {registro["id"]}  label="{registro.get("label", "")}"')
    print(f'  content:         {len(antigo)} chars, {len(antigo.splitlines())} linhas')
    print(f'  default_content: {len(antigo_default)} chars '
          f'({"idêntico ao content" if antigo_default == antigo else "DIFERENTE do content"})')
    print(f'  → novo (ambos):  {len(novo)} chars, {len(novo.splitlines())} linhas\n')

    # ── Log de rollback — SEMPRE, inclusive em dry-run ───────────────────────
    os.makedirs(args.log_dir, exist_ok=True)
    ts = datetime.datetime.now().strftime('%Y%m%dT%H%M%S')
    log_path = os.path.join(args.log_dir, f'ai-prompt-scenarios-before-{ts}.json')
    with open(log_path, 'w', encoding='utf-8') as fh:
        json.dump({
            'target': url,
            'mode': 'commit' if args.commit else 'dry-run',
            'collection': 'ai_prompts',
            'id': registro['id'],
            'key': registro.get('key') or registro.get('prompt_key'),
            'label': registro.get('label'),
            'content_antes': antigo,
            'default_content_antes': antigo_default,
            'content_depois': novo,
        }, fh, ensure_ascii=False, indent=2)
    print(f'Log de rollback: {log_path}\n')

    if antigo == novo and antigo_default == novo:
        print('Nada a fazer: o registro já está idêntico à constante.')
        return

    # ── Diff unificado — é o que o humano tem que ler antes do --commit ──────
    diff = list(difflib.unified_diff(
        antigo.splitlines(), novo.splitlines(),
        fromfile=f'ai_prompts[{CHAVE}].content (banco, ATUAL)',
        tofile=f'{CONSTANTE} (api/server.js, NOVO)', lineterm=''))
    add = sum(1 for l in diff if l.startswith('+') and not l.startswith('+++'))
    rem = sum(1 for l in diff if l.startswith('-') and not l.startswith('---'))
    print(f'── DIFF  (+{add} / −{rem} linhas) ' + '─' * 40)
    for linha in diff:
        print(linha)
    print('─' * 72)

    if add + rem > 6:
        print('\n⚠️  O diff é MAIOR do que só a adição do family_moment. O registro do banco\n'
              '    está defasado em relação à constante por mudanças anteriores (a PF-2, por\n'
              '    exemplo). Sincronizar traz TODAS elas de uma vez. Leia o diff acima e\n'
              '    decida — se quiser só o family_moment, edite o registro pela UI.')

    print(f'\nA patchear: 1 registro ({registro["id"]}), campos content + default_content')
    if not args.commit:
        print('\n[dry-run] nada foi escrito. Revise o diff acima com o Alex e rode de novo '
              'com --commit.')
        return

    req('PATCH', f'/api/collections/ai_prompts/records/{registro["id"]}', token,
        body={'content': novo, 'default_content': novo}, url=url)
    print('\nPatchado.')

    conf, _ = acha_registro(token, url)
    ok = (conf.get('content') == novo and conf.get('default_content') == novo)
    print(f'Conferência: content={len(conf.get("content") or "")} chars, '
          f'default_content={len(conf.get("default_content") or "")} chars — '
          f'{"iguais à constante ✅" if ok else "DIVERGENTES ❌ (confira!)"}')
    print('\nLembre: o Express faz cache do prompt (promptCacheData, api/server.js:875). '
          'O efeito só aparece depois do refresh/restart do processo.')


if __name__ == '__main__':
    main()
