#!/usr/bin/env python3
"""
pf2-guard-watch.py — watchdog da guarda spec×cenário (PF-2 / FIX 1).

Roda `scripts/pf2-guard-vehicle-spec.mjs --json` (só leitura) contra staging e
prod, compara com o estado da última execução e **só fala quando piora**. É o
mesmo contrato dos outros watchdogs do Hermes: silêncio = stdout vazio = nada
entregue.

Alerta quando:
  • surge uma câmera não-selfie nova com spec ATIVA — o gatilho real da PF-2:
    alguém criou/ativou a spec `camera_type='vehicle'` e os 26 cenários vehicle
    com linguagem de selfie passaram a receber POV de veículo;
  • o número de conflitos SOBE em algum ambiente;
  • a guarda não roda (script ausente, auth falhou, PB fora do ar).

Fica em silêncio quando o quadro está igual ou melhor — inclusive na primeira
execução, que só grava a linha de base.

Uso:
  python3 scripts/pf2-guard-watch.py            # relatório (rodar à mão)
  python3 scripts/pf2-guard-watch.py --watch    # modo cron: só fala se piorou

Env:
  PF2_REPO    raiz do repo com scripts/pf2-guard-vehicle-spec.mjs
              (default: /home/alex/projects/prompt-factory)
  PF2_STATE   arquivo de estado (default: ~/.hermes/cron/pf2-guard-state.json)
"""
import json
import os
import subprocess
import sys
from pathlib import Path

WATCH = "--watch" in sys.argv

REPO = Path(os.environ.get("PF2_REPO", "/home/alex/projects/prompt-factory"))
GUARD = REPO / "scripts" / "pf2-guard-vehicle-spec.mjs"
STATE = Path(os.environ.get(
    "PF2_STATE", str(Path.home() / ".hermes" / "cron" / "pf2-guard-state.json")))

AMBIENTES = [
    ("staging", "https://staging-prompt-factory-pb.readclarito.com",
     Path.home() / ".secrets" / "pb-superuser-staging.env"),
    ("prod", "https://prompt-factory-pb.readclarito.com",
     Path.home() / ".secrets" / "pb-superuser-prod.env"),
]


def le_env(path):
    """Lê KEY=VALUE de um .env (ignora comentários e linhas soltas)."""
    out = {}
    for linha in path.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        k, v = linha.split("=", 1)
        out[k.strip()] = v.strip()
    return out


def roda(nome, pb_url, env_file):
    """Executa a guarda num ambiente. Devolve (dados, erro)."""
    if not GUARD.is_file():
        return None, f"guarda ausente: {GUARD} (branch não mergeada?)"
    if not env_file.is_file():
        return None, f"credenciais ausentes: {env_file}"

    env = dict(os.environ)
    env.update(le_env(env_file))
    env["PB_URL"] = pb_url
    try:
        r = subprocess.run(
            ["node", str(GUARD), "--json"],
            capture_output=True, text=True, timeout=180, cwd=str(REPO), env=env)
    except subprocess.TimeoutExpired:
        return None, "timeout de 180s ao consultar o PocketBase"
    # exit 0 = ok, 1 = conflito (os dois trazem JSON); 2+ = falha de execução.
    # ⚠️ `exit 1` NÃO prova que houve conflito: exceção não tratada no Node também sai 1.
    # Quem separa os dois casos é o stdout — conflito traz JSON, crash traz nada.
    if r.returncode not in (0, 1):
        return None, (r.stderr or r.stdout or "").strip()[:400] or f"exit {r.returncode}"
    try:
        return json.loads(r.stdout), None
    except json.JSONDecodeError:
        # O stderr é o que diz o que aconteceu, e ficava de fora daqui: em 23-28/08/2026 a
        # senha do superuser de prod foi rotacionada sem atualizar ~/.secrets, e o alerta
        # chegou 5 dias seguidos como "saída não-JSON: " — vazio, porque o stdout ESTAVA
        # vazio e o `ClientResponseError 400: Failed to authenticate` estava no stderr.
        motivo = (r.stderr or "").strip().splitlines()
        detalhe = next((l for l in motivo if l.strip()), "") or f"stdout vazio, exit {r.returncode}"
        return None, f"{detalhe[:200]} (exit {r.returncode})"


def main():
    anterior = {}
    if STATE.is_file():
        try:
            anterior = json.loads(STATE.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            anterior = {}

    alertas, atual, relatorio = [], {}, []

    for nome, pb_url, env_file in AMBIENTES:
        dados, erro = roda(nome, pb_url, env_file)
        if erro:
            alertas.append(f"[{nome}] a guarda NÃO rodou — {erro}")
            # preserva a linha de base do ambiente para não perder a referência
            if nome in anterior:
                atual[nome] = anterior[nome]
            continue

        cameras = sorted(dados.get("activeNonSelfieCameras") or [])
        conflitos = dados.get("conflicts") or []
        atual[nome] = {"cameras": cameras, "conflitos": len(conflitos)}
        relatorio.append(
            f"[{nome}] câmeras não-selfie ativas: {', '.join(cameras) or '(nenhuma)'} | "
            f"conflitos: {len(conflitos)}")

        base = anterior.get(nome)
        novas = [c for c in cameras if c not in (base or {}).get("cameras", cameras)]
        # spec nova só acorda alguém se de fato criou conflito — spec nova sobre um
        # catálogo limpo é mudança legítima, não incidente.
        if novas and conflitos:
            porcod = ", ".join(sorted({c["scenario_code"] for c in conflitos})[:10])
            alertas.append(
                f"[{nome}] SPEC NOVA de câmera não-selfie ATIVA: {', '.join(novas)} — "
                f"{len(conflitos)} cenário(s) em conflito. "
                f"Reauditar antes de gerar: {porcod}{'…' if len(conflitos) > 10 else ''}")
        elif base and len(conflitos) > base.get("conflitos", 0):
            alertas.append(
                f"[{nome}] conflitos subiram: {base['conflitos']} → {len(conflitos)}")

        for w in dados.get("warnings") or []:
            if not base or w not in (base.get("warnings") or []):
                alertas.append(f"[{nome}] aviso: {w}")
        atual[nome]["warnings"] = dados.get("warnings") or []

    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(atual, ensure_ascii=False, indent=1), encoding="utf-8")

    if alertas:
        print("⚠️ PF-2 — guarda spec×cenário")
        for a in alertas:
            print(f"  {a}")
        print("  Detalhe: docs/plans/archive/PF2-execucao-handoff.md §4 · "
              "correção: scripts/pf2-fix-scenario-selfie.mjs")
        return 1
    if not WATCH:
        print("PF-2 — guarda spec×cenário: sem novidade")
        for linha in relatorio:
            print(f"  {linha}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
