#!/usr/bin/env python3
"""Smoke do plano 011 (gestão de usuários) contra um PocketBase real.

Exercita os payloads REAIS de `src/pages/Usuarios.jsx` e `src/pages/MinhaConta.jsx`
autenticado como um registro da coleção `users` com `role=admin` — **não** como
superuser, que ignora todas as API rules e por isso não testaria nada do que o
011 depende.

O que isto cobre que os testes unitários não cobrem: as API rules do ambiente
alvo e as quatro armadilhas documentadas em `docs/plans/archive/011-gestao-usuarios.md`
("Quatro armadilhas reproduzidas"). O que **não** cobre: a camada React —
rotas, o gate `adminOnly` do menu, o modal, o fallback de exibição do email e o
redirect do G-3. Isso precisa de browser.

Uso:
    python3 scripts/smoke-011-usuarios.py --pb-url https://staging-prompt-factory-pb.readclarito.com
    python3 scripts/smoke-011-usuarios.py --pb-url https://prompt-factory-pb.readclarito.com \
        --env-file ~/.secrets/pb-superuser-prod.env
    python3 scripts/smoke-011-usuarios.py --pb-url ... --dry-run

Segurança:
  - `--protected-email` (default: a conta do Alex) nunca pode ser alvo de
    escrita. Toda escrita passa por `guard()`, que **aborta o processo** se o id
    bater — a trava é no id resolvido, não no texto do email.
  - As contas descartáveis usam senha aleatória por execução (`secrets`), nunca
    uma constante no git — mesma lição de `deploy/roles/smoke-test.js`.
  - O cleanup roda em `finally`: mesmo se uma checagem estourar, as contas de
    smoke terminam **desativadas**. Elas não são apagadas de propósito (D-4 do
    plano: `owner` é `cascadeDelete=false`, apagar deixa dados órfãos). Rodar de
    novo **recicla** as mesmas duas contas em vez de acumular lixo.
"""
import argparse
import json
import os
import secrets
import sys
import urllib.error
import urllib.request

ADMIN_EMAIL = "smoke-011-admin@promptfactory.local"
FUNC_EMAIL = "smoke-011-func@promptfactory.local"

# Sem User-Agent próprio o Cloudflare devolve 1010 para `Python-urllib` no host
# de produção. Não é o PocketBase recusando — é a borda, antes de chegar nele.
USER_AGENT = "prompt-factory-smoke/011"


class Smoke:
    def __init__(self, pb_url, protected_email, dry_run=False):
        self.pb = pb_url.rstrip("/")
        self.protected_email = protected_email
        self.protected_id = None
        self.dry_run = dry_run
        self.results = []

    # ------------------------------------------------------------ transporte
    def req(self, method, path, token=None, body=None):
        data = json.dumps(body).encode() if body is not None else None
        r = urllib.request.Request(self.pb + path, data=data, method=method)
        r.add_header("Content-Type", "application/json")
        r.add_header("User-Agent", USER_AGENT)
        if token:
            r.add_header("Authorization", token)
        try:
            with urllib.request.urlopen(r, timeout=30) as resp:
                return resp.status, json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                return e.code, json.loads(raw or b"{}")
            except json.JSONDecodeError:
                return e.code, {"raw": raw[:200].decode("utf8", "replace")}

    def guard(self, target_id):
        if self.protected_id and target_id == self.protected_id:
            print(f"\n!!! ABORT: escrita mirando o registro protegido ({self.protected_email})")
            sys.exit(2)

    def write(self, method, path, target_id, **kw):
        self.guard(target_id)
        return self.req(method, path, **kw)

    def check(self, name, ok, detail=""):
        self.results.append((name, ok, detail))
        print(f"{'  OK  ' if ok else ' FALHA'} | {name}" + (f"  --  {detail}" if detail else ""))
        return ok

    # ----------------------------------------------------------------- setup
    def superuser_token(self, env_file):
        env = {}
        with open(os.path.expanduser(env_file)) as fh:
            for line in fh:
                line = line.strip()
                if "=" in line and not line.startswith("#"):
                    k, v = line.split("=", 1)
                    env[k] = v
        st, body = self.req("POST", "/api/collections/_superusers/auth-with-password", body={
            "identity": env["PB_SUPERUSER_EMAIL"], "password": env["PB_SUPERUSER_PASSWORD"]})
        if st != 200:
            print(f"falha no auth de superuser: {st} {body}")
            sys.exit(1)
        return body["token"]

    def list_users(self, token):
        st, body = self.req("GET", "/api/collections/users/records?perPage=200", token=token)
        if st != 200:
            print(f"falha listando users: {st} {body}")
            sys.exit(1)
        return body.get("items", [])

    def run(self, env_file):
        sutok = self.superuser_token(env_file)
        users = self.list_users(sutok)

        for u in users:
            if u.get("email") == self.protected_email:
                self.protected_id = u["id"]
        if not self.protected_id:
            print(f"não achei {self.protected_email} no alvo — abortando por segurança.\n"
                  f"Se o alvo legitimamente não tem essa conta, passe --protected-email.")
            sys.exit(1)
        print(f"alvo: {self.pb}")
        print(f"registro protegido: {self.protected_email} -> {self.protected_id}")

        if self.dry_run:
            print("\n--- dry-run: nada será escrito ---")
            print(f"  criaria/reciclaria {ADMIN_EMAIL} (role=admin) e {FUNC_EMAIL} (role=funcionario)")
            print(f"  rodaria 16 checagens e deixaria as duas contas DESATIVADAS")
            print(f"  usuários hoje no alvo: {len(users)}")
            return 0

        admin_pw, admin_pw2 = secrets.token_urlsafe(16), secrets.token_urlsafe(16)
        func_pw = secrets.token_urlsafe(16)
        existing = {u["email"]: u["id"] for u in users if u.get("email")}

        # A conta descartável nasce ANTES do try; o finally precisa existir a
        # partir do primeiro instante em que ela é utilizável.
        admin_id = existing.get(ADMIN_EMAIL)
        if admin_id:
            self.write("PATCH", f"/api/collections/users/records/{admin_id}", admin_id, token=sutok,
                       body={"password": admin_pw, "passwordConfirm": admin_pw,
                             "active": True, "emailVisibility": True, "role": "admin"})
            print(f"reciclando conta de smoke anterior: {ADMIN_EMAIL}")
        else:
            st, body = self.req("POST", "/api/collections/users/records", token=sutok, body={
                "email": ADMIN_EMAIL, "name": "Smoke 011 Admin",
                "password": admin_pw, "passwordConfirm": admin_pw,
                "role": "admin", "active": True, "emailVisibility": True})
            if st not in (200, 201):
                print(f"falha criando o admin descartável: {st} {body}")
                sys.exit(1)
            admin_id = body["id"]
            print(f"admin descartável criado: {ADMIN_EMAIL}")

        func_id = existing.get(FUNC_EMAIL)
        try:
            func_id = self.checks(sutok, admin_id, func_id, admin_pw, admin_pw2, func_pw)
        finally:
            self.cleanup(sutok, admin_id, func_id)

        ok = sum(1 for _, o, _ in self.results if o)
        print(f"\n=== {ok}/{len(self.results)} checagens passaram ===")
        for name, o, detail in self.results:
            if not o:
                print(f"  FALHOU: {name}  ({detail})")
        return 0 if ok == len(self.results) else 1

    # -------------------------------------------------------------- checagens
    def checks(self, sutok, admin_id, func_id, admin_pw, admin_pw2, func_pw):
        print("\n--- smoke (daqui pra frente, SEM token de superuser) ---\n")

        st, body = self.req("POST", "/api/collections/users/auth-with-password",
                            body={"identity": ADMIN_EMAIL, "password": admin_pw})
        atok, arec = body.get("token"), body.get("record", {})
        self.check("T1  login do admin do app (auth-with-password)",
                   st == 200 and bool(atok) and arec.get("role") == "admin",
                   f"http={st} role={arec.get('role')}")
        if not atok:
            return func_id  # sem token não há o que testar; finally ainda limpa

        st, body = self.req("GET", "/api/collections/users/records?perPage=200&sort=email", token=atok)
        items = body.get("items", [])
        sem_email = [u["id"] for u in items if not u.get("email")]
        self.check("T2  listar users como admin devolve o campo `email` preenchido",
                   st == 200 and len(items) >= 2 and not sem_email,
                   f"http={st} registros={len(items)} sem_email={len(sem_email)}")

        # payload idêntico ao de Usuarios.jsx (o `emailVisibility` é o fix do 011)
        if func_id:
            self.write("PATCH", f"/api/collections/users/records/{func_id}", func_id, token=sutok,
                       body={"password": func_pw, "passwordConfirm": func_pw,
                             "active": True, "emailVisibility": True, "role": "funcionario"})
            self.check("T3  (conta de funcionário reciclada de execução anterior)", True, "skip")
        else:
            st, body = self.req("POST", "/api/collections/users/records", token=atok, body={
                "email": FUNC_EMAIL, "name": "Smoke 011 Func",
                "password": func_pw, "passwordConfirm": func_pw,
                "role": "funcionario", "active": True, "emailVisibility": True})
            func_id = body.get("id")
            self.check("T3  admin cria usuário com o payload exato de Usuarios.jsx",
                       st in (200, 201) and body.get("role") == "funcionario"
                       and body.get("active") is True and body.get("emailVisibility") is True,
                       f"http={st} role={body.get('role')} emailVis={body.get('emailVisibility')}")

        st, body = self.req("POST", "/api/collections/users/records", token=atok, body={
            "email": "smoke-011-curta@promptfactory.local", "name": "x",
            "password": "curta", "passwordConfirm": "curta",
            "role": "funcionario", "active": True, "emailVisibility": True})
        code = body.get("data", {}).get("password", {}).get("code")
        self.check("T4a senha com menos de 8 caracteres é recusada",
                   st == 400 and code == "validation_min_text_constraint", f"http={st} code={code}")

        st, body = self.req("POST", "/api/collections/users/records", token=atok, body={
            "email": FUNC_EMAIL, "name": "dup",
            "password": func_pw, "passwordConfirm": func_pw,
            "role": "funcionario", "active": True, "emailVisibility": True})
        code = body.get("data", {}).get("email", {}).get("code")
        self.check("T4b email duplicado é recusado",
                   st == 400 and code == "validation_not_unique", f"http={st} code={code}")

        st, body = self.req("POST", "/api/collections/users/auth-with-password",
                            body={"identity": FUNC_EMAIL, "password": func_pw})
        ftok = body.get("token")
        self.check("T5  login do funcionário", st == 200 and bool(ftok), f"http={st}")

        if ftok:
            st, body = self.req("GET", "/api/collections/users/records?perPage=200", token=ftok)
            n = len(body.get("items", []))
            self.check("T6  funcionário listando users recebe 0 registros "
                       "(a defesa é a API rule, não a navegação)",
                       st == 200 and n == 0, f"http={st} registros={n}")

            # alvo = o admin descartável, nunca o registro protegido
            st, _ = self.write("PATCH", f"/api/collections/users/records/{admin_id}", admin_id,
                               token=ftok, body={"role": "funcionario"})
            self.check("T7  funcionário NÃO consegue mudar o papel de outro",
                       st in (400, 403, 404), f"http={st}")

        # ---- armadilha 2: a sessão fantasma que o G-3 existe para evitar
        st, _ = self.write("PATCH", f"/api/collections/users/records/{admin_id}", admin_id,
                           token=atok, body={"oldPassword": admin_pw, "password": admin_pw2,
                                             "passwordConfirm": admin_pw2})
        self.check("T8a admin troca a própria senha (payload de MinhaConta.jsx)",
                   st == 200, f"http={st}")

        st, _ = self.req("POST", "/api/collections/users/auth-refresh", token=atok)
        self.check("T8b token antigo morre no auth-refresh (401)", st == 401, f"http={st}")

        st, body = self.req("GET", "/api/collections/users/records?perPage=200", token=atok)
        n = len(body.get("items", []))
        self.check("T8c ...mas listar com o token morto devolve 200 com 0 registros "
                   "(é ISTO que o G-3 mascara)", st == 200 and n == 0, f"http={st} registros={n}")

        st, body = self.req("POST", "/api/collections/users/auth-with-password",
                            body={"identity": ADMIN_EMAIL, "password": admin_pw2})
        atok = body.get("token")
        self.check("T8d login com a senha nova funciona", st == 200 and bool(atok), f"http={st}")

        # ---- armadilha 3: inativo ainda loga (por isso G-4 no Login.jsx)
        if func_id and atok:
            st, body = self.write("PATCH", f"/api/collections/users/records/{func_id}", func_id,
                                  token=atok, body={"active": False})
            self.check("T9a admin desativa o funcionário",
                       st == 200 and body.get("active") is False, f"http={st}")

            st, body = self.req("POST", "/api/collections/users/auth-with-password",
                                body={"identity": FUNC_EMAIL, "password": func_pw})
            ftok2 = body.get("token")
            self.check("T9b conta INATIVA ainda passa no authWithPassword "
                       "(o servidor não olha `active` — daí o G-4)",
                       st == 200 and bool(ftok2), f"http={st}")
            if ftok2:
                st, body = self.req("GET", "/api/collections/users/records?perPage=200", token=ftok2)
                self.check("T9c ...e o inativo cai no app fantasma: 200 com 0 registros",
                           st == 200 and len(body.get("items", [])) == 0, f"http={st}")

        # ---- armadilha 1: o servidor deixa o admin se auto-desativar
        if atok:
            st, body = self.write("PATCH", f"/api/collections/users/records/{admin_id}", admin_id,
                                  token=atok, body={"active": False})
            self.check("T10 servidor PERMITE o admin se auto-desativar "
                       "(o G-1 no cliente é a única proteção)",
                       st == 200 and body.get("active") is False, f"http={st}")
        return func_id

    # --------------------------------------------------------------- cleanup
    def cleanup(self, sutok, admin_id, func_id):
        """Desativa as contas descartáveis. NÃO apaga — D-4: `owner` é
        cascadeDelete=false, então apagar deixaria registros órfãos."""
        for rid in (admin_id, func_id):
            if not rid:
                continue
            self.write("PATCH", f"/api/collections/users/records/{rid}", rid,
                       token=sutok, body={"active": False})
        print("\n--- estado final da coleção users ---")
        for u in self.list_users(sutok):
            tag = "  <- protegido" if u["id"] == self.protected_id else ""
            print(f"  {(u.get('email') or '(VAZIO)'):42} {str(u.get('role')):12} "
                  f"active={str(u.get('active')):5} emailVis={u.get('emailVisibility')}{tag}")


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pb-url", required=True,
                    help="URL do PocketBase alvo (staging ou prod)")
    ap.add_argument("--env-file", default="~/.secrets/pb-superuser-prod.env",
                    help="arquivo com PB_SUPERUSER_EMAIL/PB_SUPERUSER_PASSWORD do alvo")
    ap.add_argument("--protected-email", default="alexandre.lenin@gmail.com",
                    help="conta que nenhuma escrita pode tocar (aborta o processo)")
    ap.add_argument("--dry-run", action="store_true",
                    help="mostra o que faria, sem escrever nada")
    args = ap.parse_args()
    sys.exit(Smoke(args.pb_url, args.protected_email, args.dry_run).run(args.env_file))


if __name__ == "__main__":
    main()
