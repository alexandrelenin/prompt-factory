# Phase 22: Infra + API Hardening - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-12
**Phase:** 22-Infra + API Hardening (OPS-03/05/06, RT-02, REF-01)
**Areas discussed:** OPS-06 (.planning move), RT-02 (CloudFlare realtime), OPS-05 (Bearer/auth), OPS-03 (backup)

---

## OPS-06 — Mover .planning/ para repo do app

| Option | Description | Selected |
|--------|-------------|----------|
| Spike + decidir na fase | Spike de viabilidade; executa se atrito baixo, defere se alto | ✓ |
| Deferir já para v4 | Tira OPS-06 do escopo agora | |
| Executar direto (sem spike) | Move sem spike, mais arriscado | |

**User's choice:** Spike + decidir na fase
**Notes:** Mantém a flexibilidade do REQUIREMENTS (defere para v4 se atrito alto, sem bloquear).

---

## RT-02 — Fix CloudFlare realtime

| Option | Description | Selected |
|--------|-------------|----------|
| Parar no 1º que funcionar | Sequência em ordem, para no primeiro fix | (parcial) |
| Grey-cloud é aceitável já | Ir direto para grey-cloud | |
| Evitar grey-cloud (manter proxy) | Esgotar fixes antes de grey-cloud | (parcial) ✓ |

**User's choice:** "recomendado e menor chance de erro futuro" → interpretado como: parar no 1º fix que funcionar MAS evitando grey-cloud (mantém proxy/WAF = menor risco futuro); grey-cloud só em último caso, documentado.
**Notes:** Blend das opções 1 e 3 priorizando robustez de longo prazo.

---

## OPS-05 — Bearer token / auth interna

| Option | Description | Selected |
|--------|-------------|----------|
| Shared secret via env | Segredo único em env + frontend build (VITE_) | |
| Reusar JWT do PB | Validar no middleware o JWT que o usuário já tem | ✓ |
| Segredo só server-to-server | Bearer protege só chamadas server/cron | (cron) |

**User's choice:** "mais seguro para proteger a chave, menor dificuldade de manter, mais automatizado, menor rework" → interpretado como Reusar JWT do PB (sem segredo no bundle); cron REF-01 resolve por via server-to-server separada.
**Notes:** Shared secret em VITE_ exporia a chave no bundle do browser — descartado por isso.

---

## OPS-03 — Backup off-host (cadência/retenção)

| Option | Description | Selected |
|--------|-------------|----------|
| Diário, manter 7+4 | Timer diário; 7 diários + 4 semanais | ✓ |
| Diário, manter 14 | Timer diário; últimos 14 zips | |
| Semanal | 1x/semana | |

**User's choice:** Diário, manter 7+4
**Notes:** Destino é o zip do POST /api/backups (não data.db vivo), rsync druska→artur via systemd timer + SSH key.

---

## Claude's Discretion

- Formato das systemd units, nomes de timer, script de rotação 7+4.
- Mecânica de validação do JWT no middleware e shape dos json_schema.

## Deferred Ideas

- OPS-06 → v4 se o spike mostrar atrito alto.
- Encryption-at-rest do PB — fora de escopo v3.

## Open unknowns flagged for research

- Host `artur`: endereço/credencial/caminho de destino + se a SSH key druska→artur já existe.
