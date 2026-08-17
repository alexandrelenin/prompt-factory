"""
pf3_pb.py — acesso ao PocketBase para os scripts de dados da PF-3.

Existe para que o GATE DE PRODUÇÃO e a escolha do alvo morem em UM lugar só,
compartilhados por `import-daughter-speeches.py` e `patch-daughter-speaker.py`.

Diferenças propositais em relação a `fix-colleague-prompts.py` (modelo dos scripts
antigos), que a revisão de código de 15/08 apontou como problema na PF-2:

  • O alvo NÃO tem default. `PB_URL` é obrigatório — nada aponta para produção
    por omissão (o script antigo tinha a URL de prod hardcoded no topo).
  • Escrever em produção exige `PF3_PROD_OK=sim` (ou `PF1_PROD_OK=sim`) no
    ambiente, além do `--commit`. Sem isso o script recusa e sai.
  • O gate é FAIL-CLOSED: só hosts reconhecidamente de laboratório
    (`staging-*`, localhost, IP privado) dispensam o gate. Host desconhecido é
    tratado como produção.

Credenciais (superuser) vêm do ambiente — o padrão de uso é:

    set -a; . ~/.secrets/pb-superuser-staging.env; set +a
    export PB_URL=https://staging-prompt-factory-pb.readclarito.com

Aceita `PB_SUPERUSER_EMAIL`/`PB_SUPERUSER_PASSWORD` ou `PB_ADMIN_EMAIL`/`PB_ADMIN_PASSWORD`.
"""
import ipaddress
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

PROD_GATE_VARS = ('PF3_PROD_OK', 'PF1_PROD_OK')

# Hosts que NÃO são produção. Qualquer outro é tratado como produção (fail-closed).
SAFE_HOSTS = {'localhost', '127.0.0.1', '0.0.0.0', 'host.docker.internal', 'druska'}
SAFE_PREFIXES = ('staging-', 'staging.', 'test-', 'dev-')


def target_url():
    """URL do PocketBase — obrigatória, sem default."""
    url = (os.environ.get('PB_URL') or '').strip().rstrip('/')
    if not url:
        raise SystemExit(
            'PB_URL é obrigatório (não há default — nada aponta para produção por omissão).\n'
            '  ex.: export PB_URL=https://staging-prompt-factory-pb.readclarito.com')
    return url


def _is_private_ip(host):
    """True só para IP literal em faixa RFC1918/loopback.

    Um nome que NÃO é IP devolve False (cai no gate) — `ip_address` levanta
    ValueError para hostname, e é isso que mantém o comportamento fail-closed.
    Antes isto era um `startswith('172.')`, que liberava indevidamente endereços
    PÚBLICOS como 172.8.1.2: privado é só 172.16.0.0/12, não o /8 inteiro.
    (Achado P1 da revisão do Codex, 16/08.)
    """
    try:
        return ipaddress.ip_address(host).is_private
    except ValueError:
        return False


def looks_like_prod(url):
    """Fail-closed: só hosts reconhecidamente de laboratório escapam do gate."""
    host = urllib.parse.urlparse(url).hostname or ''
    host = host.lower()
    if host in SAFE_HOSTS:
        return False
    if host.startswith(SAFE_PREFIXES):
        return False
    if _is_private_ip(host):
        return False
    return True


PROD_READ_VAR = 'PF3_PROD_READ'


def _prod_read_liberado():
    """Autorização explícita para SEQUER TOCAR produção (inclusive só lendo)."""
    if os.environ.get(PROD_READ_VAR) == 'sim':
        return True
    # Quem já autorizou ESCRITA obviamente autorizou leitura.
    return any(os.environ.get(v) == 'sim' for v in PROD_GATE_VARS)


def guard_write(url, commit):
    """Chame ANTES de qualquer rede.

    Duas travas, não uma:
      1. TOCAR produção — mesmo só lendo, mesmo em dry-run — exige `PF3_PROD_READ=sim`.
      2. ESCREVER em produção exige, além disso, `PF3_PROD_OK=sim` E o `--commit`.

    A trava 1 nasceu de um incidente real (17/08, PF-3C): um dry-run apontado para o
    PocketBase de produção passou pelo gate — porque o gate só olhava escrita — e
    chegou a tentar autenticar lá com credencial de laboratório. O login foi recusado
    e nada foi lido nem escrito, mas o desenho permitia. Ler produção é legítimo (o
    §3.1 da PF-3 pede exatamente isso para revisar os cenários); o que não pode é
    acontecer POR ACIDENTE, só porque a variável de ambiente errada ficou exportada.
    """
    if looks_like_prod(url) and not _prod_read_liberado():
        raise SystemExit(
            f'BLOQUEADO: {url} é (ou parece ser) PRODUÇÃO.\n'
            f'  Até para LER (dry-run) é preciso autorizar: {PROD_READ_VAR}=sim\n'
            f'  Para escrever, além disso: {PROD_GATE_VARS[0]}=sim + --commit.\n'
            '  Se você não queria produção, confira o PB_URL exportado — os arquivos\n'
            '  ~/.secrets/pb-superuser-*.env definem PB_URL e podem ter sobrescrito o seu.')
    if not commit:
        return
    if not looks_like_prod(url):
        return
    if any(os.environ.get(v) == 'sim' for v in PROD_GATE_VARS):
        print(f'*** GATE LIBERADO: escrita autorizada em {url} '
              f'({[v for v in PROD_GATE_VARS if os.environ.get(v) == "sim"][0]}=sim) ***')
        return
    raise SystemExit(
        f'BLOQUEADO: {url} é (ou parece ser) PRODUÇÃO e --commit escreveria nela.\n'
        f'  Escrever exige {PROD_GATE_VARS[0]}=sim no ambiente E aprovação explícita do Alex.\n'
        '  Use o dry-run (padrão) para conferir o diff antes.')


def banner(url, commit, what):
    print(f'Alvo: {url}  ({"PRODUÇÃO/desconhecido" if looks_like_prod(url) else "laboratório"})')
    print(f'Ação: {what}')
    print('*** MODO --commit: VAI ESCREVER ***' if commit else '[dry-run] nada será escrito')
    print('-' * 72)


def req(method, path, token=None, body=None, params=None, url=None):
    base = url or target_url()
    full = f'{base}{path}'
    if params:
        full += '?' + urllib.parse.urlencode(params)
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(full, data=data, method=method)
    r.add_header('Content-Type', 'application/json')
    # Cloudflare devolve 1010 para o UA padrão do urllib; o do curl passa.
    r.add_header('User-Agent', 'curl/8.5.0')
    if token:
        r.add_header('Authorization', token)
    for attempt in range(5):
        try:
            with urllib.request.urlopen(r, timeout=60) as resp:
                raw = resp.read()
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < 4:
                time.sleep(2 ** attempt)
                continue
            raise RuntimeError(f'{method} {path} -> {e.code}: {e.read()[:300]}') from e
        except urllib.error.URLError:
            if attempt < 4:
                time.sleep(2 ** attempt)
                continue
            raise
    raise RuntimeError('retries esgotados')


def auth(url=None):
    base = url or target_url()
    email = os.environ.get('PB_SUPERUSER_EMAIL') or os.environ.get('PB_ADMIN_EMAIL')
    password = os.environ.get('PB_SUPERUSER_PASSWORD') or os.environ.get('PB_ADMIN_PASSWORD')
    if not email or not password:
        raise SystemExit(
            'Faltam credenciais: PB_SUPERUSER_EMAIL/PB_SUPERUSER_PASSWORD (ou PB_ADMIN_*).\n'
            '  ex.: set -a; . ~/.secrets/pb-superuser-staging.env; set +a')
    out = req('POST', '/api/collections/_superusers/auth-with-password', url=base,
              body={'identity': email, 'password': password})
    return out['token']


def get_all(token, collection, params=None, url=None):
    items, page = [], 1
    while True:
        p = dict(params or {})
        p.update({'perPage': 500, 'page': page})
        out = req('GET', f'/api/collections/{collection}/records', token, params=p, url=url)
        items += out['items']
        if page >= out.get('totalPages', 1):
            return items
        page += 1


def collection_fields(token, collection, url=None):
    """Nomes dos campos de uma coleção — usado para conferir se a migration rodou."""
    out = req('GET', f'/api/collections/{collection}', token, url=url)
    return {f['name'] for f in out.get('fields', out.get('schema', []))}


def require_field(token, collection, field, url=None):
    if field not in collection_fields(token, collection, url=url):
        raise SystemExit(
            f'ABORTADO: a coleção `{collection}` não tem o campo `{field}` neste ambiente.\n'
            '  A migration `1700000017_add_speech_role.js` ainda não foi aplicada aqui\n'
            '  (ela roda no boot do container do PocketBase — deploy primeiro).')


def die(msg):
    print(msg, file=sys.stderr)
    raise SystemExit(1)
