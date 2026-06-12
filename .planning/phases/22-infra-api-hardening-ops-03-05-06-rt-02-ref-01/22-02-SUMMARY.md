# 22-02 SUMMARY — RT-02: realtime SSE no browser via Cloudflare

**Status:** ✅ COMPLETO — resolvido SEM mudança no Cloudflare (defeito não reproduz mais)
**Data:** 2026-06-12
**Requirement:** RT-02 (débito B-05)

## Resultado

O indicador de realtime (⚡/🔴) **funciona em prod no browser**. Nenhuma mudança de edge (sequência D-05) foi necessária — o defeito original (buffering de `text/event-stream` + `ERR_QUIC_PROTOCOL_ERROR`) **não reproduz mais** no estado atual de prod.

## Task 1 — Diagnóstico (auto)

Diagnóstico HTTP ao vivo do `/api/realtime` via Cloudflare (com User-Agent de browser):

- **Headers:** `HTTP/2 200`, `content-type: text/event-stream`, `vary: Accept-Encoding` — **SEM `content-encoding: gzip`** (a causa-raiz original do buffering não está presente).
- **Time-to-first-byte do corpo SSE (evento `PB_CONNECT`):** ~0.13–0.15s pelo Cloudflare (3 runs) vs ~0.019s na origin direta (cloudflared→PB no druska). O evento `id:...\nevent:PB_CONNECT\ndata:{clientId}` (123 bytes) flusheia imediatamente pelo edge — **sem buffering**.
- **cloudflared (druska, `~/.cloudflared/config.yml`):** ingress de `pb.institutosintonia.com.br` → `https://localhost:443` com `noTLSVerify`; sem `disableChunkedEncoding` setado (não foi necessário).
- **HTTP/3:** anunciado via `alt-svc: h3`. curl local não tem suporte a HTTP/3, mas o teste de browser (abaixo) é a prova decisiva do caminho real.

## Task 2 — Decisão D-05 (checkpoint): NÃO aplicada

A sequência D-05 (compression rule off → disableChunkedEncoding → HTTP/3 off → grey-cloud) **não precisou ser iniciada** — o passo 0 (verificar se ainda reproduz) mostrou que o SSE já conecta sem buffering. Nenhuma chamada/edição no Cloudflare foi feita. WAF/proxy/cache preservados; sem grey-cloud (D-06 evitado).

## Task 3 — Verificação end-to-end no browser (human-verify): PASS

Driven via chrome-devtools no app prod (`https://prompt-factory.institutosintonia.com.br`, logado como smoke user):

- Production Queue mostra o indicador **"ao vivo"** (`text-brand-primary`, cor `rgb(0,194,255)`, ícone lucide ⚡) — estado **conectado**, não offline/🔴.
- **Zero mensagens de erro/warn no console** (sem `ERR_QUIC_PROTOCOL_ERROR`).
- EventSource conecta; polling de fallback permanece no código (não removido).

## Task 4 — B-05 documentado

`.planning/BACKLOG.md` B-05 marcado ✅ RESOLVIDO com a evidência acima.

## Por que resolveu sem ação

As condições do defeito (gzip em event-stream + QUIC error) não estão mais presentes em prod — provavelmente efeito de mudança de versão do PocketBase (0.38), config do cloudflared atual, ou comportamento de edge desde a Phase 6. O sistema foi verificado, não alterado.

## Self-Check: PASSED
