# MODEL-05 — Spike de Viabilidade GO/NO-GO: CLI de IA via OAuth no Servidor

**Requisito:** MODEL-05
**Tipo:** Documento de análise — nenhum código de produção
**Data:** 2026-06-13
**Autor:** Claude (executor automático GSD)
**Status:** CONCLUÍDO — recomendação emitida

---

## 1. Contexto e Motivação

Este spike existe para dar ao Alex os fatos técnicos antes de qualquer decisão de implementar um CLI de IA via OAuth no servidor.

**Contexto do projeto:** O prompt-factory usa:
- **OpenAI** — geração de texto (speeches, captions, scenarios, outfits) via API key convencional
- **Veo3 (Google)** — geração de vídeo mencionada no nome do app; sem integração de API direta ainda

**Por que surge a ideia de CLI via OAuth?**
Certos recursos de IA (especialmente de vídeo) foram lançados primeiro como UI web, sem API pública.
Um CLI que usa a sessão OAuth do browser para acessar esses recursos pode parecer um atalho viável
enquanto uma API pública não existe. Este spike avalia se esse atalho é seguro, robusto e legal
para uso em produção no servidor do Alex.

---

## 2. As 5 Perguntas de Viabilidade

### Pergunta 1: Qual feature existe SÓ na UI web e não via API pública?

**Veo3 (Google DeepMind — geração de vídeo):**
- Lançado em maio 2026 via Google Flow (interface web) e Google AI Studio.
- Em junho 2026, a Google disponibilizou Veo3 via **Vertex AI API** (Google Cloud) — acesso programático existe.
  - Documentado em: Google DeepMind blog, Google Cloud Vertex AI Media API (pré-GA em alguns regiões).
  - Requer: projeto GCP com acesso habilitado, Service Account com permissões Vertex AI.
- Conclusão: **Veo3 tem API pública disponível desde Q2 2026**. O caso de uso de CLI OAuth para Veo3 foi eliminado pela disponibilidade da API oficial.

**Google Flow (ferramenta de edição de vídeo com IA):**
- Interface de criação de vídeo narrativo com Character assets e fluxo IA.
- **Não tem API pública documentada** até a data deste spike (junho 2026).
- O fluxo do Alex de "copiar 5 prompts → colar no Flow agent" é uso manual interativo — não requer automação de sessão.
- Conclusão: **Google Flow não tem API** e o caso de uso atual não é de automação headless do servidor.

**Para geração de texto (speeches, captions, scenarios, outfits):**
- 100% das features usadas pelo app têm API pública: OpenAI, Gemini, OpenRouter.
- Nenhuma feature de texto existe SÓ na UI web.

**Conclusão da pergunta 1:** O único caso de uso plausível (Veo3 via UI) foi resolvido pela API pública do Vertex AI. Não há feature que justifique CLI OAuth agora.

---

### Pergunta 2: Qual provider e qual endpoint interno seria usado?

**Provider mais provável:** Google (Veo3 / AI Studio)
**Endpoint interno:** Não-público — endpoints internos de requisições do Google AI Studio ou Google Flow, visíveis via DevTools, mas:
- Não documentados
- Sujeitos a mudança sem aviso
- Não fazem parte da superfície de API pública do Google
- Potencialmente diferente por região, conta, ou versão de UI

**Alternativa documentada:** Google Cloud Vertex AI
- Endpoint documentado: `https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{region}/publishers/google/models/veo-3:generateVideo`
- Autenticação: Service Account com permissão `aiplatform.endpoints.predict`
- Não depende de sessão de browser
- ToS claro para uso programático (Google Cloud ToS, não Google Consumer ToS)

**Conclusão da pergunta 2:** O endpoint interno do Google AI Studio é inviável para produção (não documentado, muda sem aviso). A alternativa via Vertex AI é robusta, documentada e sem os riscos de um endpoint interno.

---

### Pergunta 3: O provider tem ToS explícito permitindo ou proibindo automação headless?

**Google (AI Studio / Gemini API — Consumer):**
- Google AI Terms of Service: "You may not [...] use automated means to access the Services in a manner that violates these terms or the technical measures [...] to prevent unauthorized access."
- AI Studio é definido como serviço interativo. Uso de session cookie de browser em CLI headless é explicitamente fora do caso de uso aprovado.
- Risco: suspensão da conta Google pessoal do Alex, que é também a conta admin do app.

**Google Cloud / Vertex AI:**
- ToS separado (Google Cloud Platform Terms of Service).
- Automação headless via Service Account é o caso de uso primário e esperado.
- Zero risco de ToS para automação programática via Service Account.

**OpenAI:**
- Usage Policies: "automated or programmatic access must be done via the API" — sessão OAuth de browser para uso automatizado não é o caminho aprovado.
- CLI que captura session token de browser e o usa em servidor = violação da política de uso.
- Risco: suspensão da conta e revogação do acesso à API.

**OpenRouter:**
- Documenta explicitamente CLI via OAuth PKCE como caso de uso suportado.
- Menor risco de ToS — OAuth PKCE é o fluxo aprovado para aplicações cliente (não browser).
- Rate limits em contas OAuth podem diferir de API keys — implicações de billing a verificar.

**Tabela de ToS por provider:**

| Provider | CLI via Session Cookie | CLI via OAuth PKCE | API Key Convencional |
|----------|----------------------|-------------------|---------------------|
| Google AI Studio | PROIBIDO (ToS violation) | Não documentado para headless | N/A (não tem para AI Studio headless) |
| Google Vertex AI | N/A | N/A | APROVADO (Service Account) |
| OpenAI | PROIBIDO (Usage Policy) | PROIBIDO (Usage Policy) | APROVADO |
| OpenRouter | PROIBIDO | PERMITIDO (documentado) | APROVADO |

---

### Pergunta 4: Qual seria o mecanismo de renovação de token para uso em cron?

O app usa um cron noturno para geração em batch. Um token que expira sem renovação automática causa falha silenciosa no momento de menor visibilidade.

**Session cookie de browser:**
- Duração: 1–24h dependendo do provider e configuração de sessão.
- Renovação automática: inexistente em contexto headless — requer que o Alex abra o browser e logue novamente.
- Para cron diário: falha garantida dentro de 1–24h sem intervenção manual.
- **INVIÁVEL para automação.**

**OAuth PKCE com refresh token (OpenRouter):**
- Duração do access token: tipicamente 1h.
- Duração do refresh token: 30–90 dias (Google: 6 meses com uso; OpenRouter: varia por configuração).
- Renovação automática: possível tecnicamente (troca de refresh token por novo access token sem interação humana).
- Mas: o refresh token em si expira. Quando expira, o servidor falha silenciosamente até o Alex fazer login manual.
- Para cron diário: robusto por 30–90 dias, depois requer intervenção do Alex para renovar o token.
- **PARCIALMENTE VIÁVEL — com risco operacional periódico.**

**Google Cloud Service Account:**
- Duração: indefinida (não expira enquanto a conta não for removida ou revogada).
- Renovação automática: gerenciada pela biblioteca Google Auth — sem intervenção humana.
- Para cron diário: 100% automático, sem expiração operacional.
- **TOTALMENTE VIÁVEL — é o mecanismo correto para automação headless no Google Cloud.**

**Conclusão da pergunta 4:** O único mecanismo sem risco de expiração para cron é o Service Account do Google Cloud. Session cookie é inviável. OAuth PKCE é parcialmente viável mas adiciona um ponto de falha periódico.

---

### Pergunta 5: Existe API pública equivalente que elimina a necessidade do CLI OAuth?

**Para geração de texto (speeches, captions, scenarios, outfits):**
- SIM — API key convencional para OpenAI, Gemini, OpenRouter, Minimax.
- O app já usa essas APIs via Express. Nenhuma necessidade de CLI OAuth.

**Para Veo3 (geração de vídeo):**
- SIM — Google Cloud Vertex AI Media API (disponível em Q2 2026).
- Requer: projeto GCP, Service Account, habilitação da API no console.
- Custo: por minuto de vídeo gerado (preço Vertex AI).
- Se/quando Alex quiser integrar Veo3 diretamente, o caminho correto é Vertex AI, não CLI OAuth.

**Para Google Flow:**
- NÃO — sem API pública documentada.
- Mas o caso de uso atual é manual (Alex copia prompts e usa o Flow na UI web). Não há necessidade de automação headless do servidor para o Google Flow.

**Conclusão da pergunta 5:** A API pública existe para todos os casos de uso relevantes do app agora. O único gap (Google Flow) não tem automação headless como requisito atual.

---

## 3. Red Flags Consolidados

| Red Flag | Descrição | Severidade para este projeto |
|----------|-----------|------------------------------|
| **A — Termos de Serviço** | CLI via session cookie é ToS violation para Google AI Studio e OpenAI. Risco de suspensão da conta do Alex (conta admin do app). | ALTO |
| **B — Expiração de token** | Session cookie: expira em 1–24h, sem renovação automática — inviável para cron. OAuth PKCE: expira em 30–90 dias — falha periódica garantida. | ALTO |
| **C — Confiabilidade operacional** | CLI via session cookie depende de estado do browser do Alex (login, cookies, dispositivo). Qualquer logout, limpeza de cookies ou troca de device quebra silenciosamente o cron noturno. | ALTO |
| **D — Manutenção** | Endpoints internos do Google AI Studio mudam sem aviso a cada update de UI. CLI dependente de endpoint interno requer engenharia de re-adaptação a cada mudança. | MÉDIO |

---

## 4. Alternativas Recomendadas

| Alternativa | Vantagem | Quando usar |
|-------------|----------|-------------|
| **API key convencional (OpenAI, Gemini, OpenRouter)** | Zero risco de ToS, disponibilidade 99.9%+, sem expiração, custo transparente por token | Para geração de texto — já é o padrão do app. Manter. |
| **Google Cloud Service Account + Vertex AI** | Sem expiração, sem interação humana, ToS explicitamente aprovado para automação, healthcheck simples | Se/quando integrar Veo3 diretamente. Criar projeto GCP, habilitar Vertex AI, configurar Service Account. |
| **OAuth PKCE (OpenRouter apenas)** | ToS menos ambíguo que session cookie, refresh em 30–90 dias | APENAS se existir feature específica do OpenRouter que não tenha alternativa via API key. Condições obrigatórias: (a) feature claramente identificada sem alternativa API key, (b) alerta automático quando refresh token está próximo de expirar, (c) verificação no ToS do OpenRouter para o uso específico. |

**O que NÃO usar:**
- Session cookies de browser no servidor (qualquer provider)
- Endpoints internos não-documentados do Google AI Studio
- Sessão OAuth de browser (não confundir com OAuth PKCE — são fluxos diferentes)

---

## 5. Recomendação GO/NO-GO

### NO-GO: CLI via sessão OAuth de browser (session cookie) — TODOS os providers

**Justificativa:**
1. ToS violation para Google AI Studio e OpenAI — risco de suspensão da conta do Alex.
2. Expiração em 1–24h sem renovação automática — inviável para cron noturno.
3. Dependência do estado do browser do Alex — ponto de falha imprevisível.
4. Não há nenhuma feature que SÓ existe via CLI de sessão de browser e que o app precise agora.

### NO-GO: CLI Veo3 via UI scraping ou endpoint interno

**Justificativa:**
1. API pública existe (Google Cloud Vertex AI) — scraping é desnecessário e mais caro de manter.
2. ToS violation do Google AI Studio para uso automatizado headless.
3. Endpoints internos mudam sem aviso — custo de manutenção alto.

### CONDICIONALMENTE GO: OAuth PKCE no OpenRouter (caso de uso específico futuro)

**Condições de GO:**
- ( a ) Feature específica do OpenRouter identificada que não tem equivalente via API key.
- ( b ) Mecanismo de alerta implementado no servidor quando refresh token está a menos de 7 dias de expirar.
- ( c ) ToS do OpenRouter verificado para o uso específico antes de implementar.
- ( d ) Plan de renovação manual documentado para Alex (procedimento de re-login periódico aceito).

**Nenhuma dessas condições se aplica agora** — o OpenRouter já funciona via API key para todos os casos de uso atuais.

### Recomendação ativa (junho 2026)

**Nenhuma ação de implementação necessária.** O app tem tudo que precisa via API keys convencionais. Não existe feature faltante que justifique o custo e o risco de CLI OAuth.

**Reavaliar se:**
- Google Flow lançar features de automação headless que o Alex precise (improvável que sem API pública antes)
- OpenRouter lançar feature exclusiva sem equivalente em API key
- A integração com Veo3 se tornar necessidade (usar Vertex AI + Service Account, não CLI OAuth)

---

## 6. Próximos Passos (se necessário)

### Se Alex decidir integrar Veo3 no futuro (via API — não CLI OAuth):

1. Criar projeto GCP em `console.cloud.google.com`
2. Habilitar a API `aiplatform.googleapis.com` no projeto
3. Criar Service Account com role `Vertex AI User`
4. Baixar JSON de credencial do Service Account
5. Adicionar credencial como variável de ambiente no Coolify (referência ao arquivo ou conteúdo do JSON)
6. No Express: usar `google-auth-library` para autenticar com o Service Account
7. Chamar `https://{region}-aiplatform.googleapis.com/v1/projects/{project}/...` com o token
8. Custo: por minuto de vídeo gerado via Vertex AI (verificar preços atuais)

### Se OAuth PKCE OpenRouter se tornar necessário:

1. Registrar aplicação OAuth no painel do OpenRouter
2. Implementar fluxo PKCE (code verifier + code challenge) no servidor Express
3. Armazenar refresh token encriptado como variável de ambiente no Coolify (nunca no PocketBase)
4. Implementar cron de verificação de expiração + alerta via Telegram
5. Documentar procedimento de renovação manual para Alex

---

## 7. Metadados

| Campo | Valor |
|-------|-------|
| Data do spike | 2026-06-13 |
| Requisito | MODEL-05 |
| Pesquisa base | `.planning/research/PITFALLS.md` — seção "Risco Específico: CLI-via-OAuth" |
| Resultado | NO-GO para session cookie e scraping; NO-GO para CLI Veo3 (API pública existe); GO condicional para OAuth PKCE OpenRouter se houver caso de uso específico |
| Ação imediata recomendada | Nenhuma — status quo (API keys) cobre 100% dos casos de uso |
| Próxima reavaliação | Quando Veo3 se tornar necessidade de integração direta, ou Google Flow lançar API pública |
