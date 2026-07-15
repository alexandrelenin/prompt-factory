# Viabilidade de Re-scrape Próprio de Reels Concorrentes — B-03

**Pesquisado:** 2026-06-11
**Escopo:** Reels públicos de concorrentes (páginas de personas IA masculinas, espanhol, motivacional/lifestyle)
**Volume alvo:** ~100–500 reels/mês (refresh periódico de pool existente de 373 refs)

---

## Resumo Executivo

**Recomendação: GO-com-ressalvas — usar serviço de scraping pago (Apify ou HikerAPI), sem envolver a conta Instagram do Alex.**

O scrape próprio via biblioteca open-source (instaloader) é funcionalmente possível mas coloca a conta do Instagram do Alex em risco real de ban — risco desproporcional para a operação. A API oficial do Instagram (Graph API) não serve: ela não permite ler dados de contas de terceiros. A automação de browser (Playwright/Selenium) é o caminho mais arriscado de todos.

O caminho viável e sustentável para 100–500 reels/mês é um serviço SaaS de scraping pago. O custo é irrisório para o volume: **R$1–7/mês** (Apify ou HikerAPI). O dado retornado inclui caption, metadados e, no caso da Apify, **transcrição já embutida** — eliminando a necessidade de speech-to-text adicional. Setup é 1–2 horas de código (script Python/Node que chama a API e popula `competitor_refs` no PocketBase).

---

## Tabela Comparativa

| Abordagem | Custo/mês (100–500 reels) | Transcrição inclusa | Risco conta | Esforço setup | Manutenção |
|---|---|---|---|---|---|
| **(a) Open-source (instaloader)** | $0 | Não — precisa STT extra | ALTO — ban real | 2–4h | Alta (quebra com updates do IG) |
| **(b-1) Apify Reel Scraper** | $0.23–$1.30 | **Sim (campo `transcript`)** | Baixo — deles | 1–2h | Baixa |
| **(b-2) HikerAPI** | $0.06–$0.30 | Não confirmado | Baixo — deles | 2–3h | Baixa |
| **(b-3) ScrapeCreators** | ~$0.09–$0.47 | Não confirmado (reels) | Baixo — deles | 2–3h | Baixa |
| **(b-4) Bright Data** | $0.15–$0.75 | Não confirmado | Baixo — deles | 4–8h | Baixa |
| **(c) Instagram Graph API** | $0 | N/A | Zero | Alto (OAuth, revisão Meta) | Alta |
| **(d) Browser automation semi-manual** | $0 | Não — precisa STT extra | ALTO — ban em dias | 4–8h | Muito alta |

---

## Detalhe por Abordagem

### (a) Bibliotecas open-source — instaloader

**O que faz:** instaloader (Python, MIT, v4.15.1 em março/2026) baixa posts, vídeos, reels, stories e metadados de perfis públicos ou logados. Suporta `--reels` explicitamente.

**Risco de conta:** ALTO. Instagram detecta automação ativamente. Há registro de usuários recebendo aviso de "ferramenta automatizada detectada" na UI web. Usuários relatam que mesmo uso moderado leva a avisos de segurança e bloqueios temporários. Ban permanente é documentado. O rate controller interno do instaloader assume ser a única aplicação rodando — reiniciar frequentemente aumenta risco de 429.

**Transcrição:** instaloader NÃO extrai transcrição de fala. Baixa o vídeo (.mp4) e o caption textual. Para transcrição, seria necessário pipeline adicional de speech-to-text (Whisper API: $0.003–$0.006/minuto; um reel médio de 30s = $0.0015–$0.003 por reel).

**Manutenção:** Instagram modifica endpoints sem aviso. A cada mudança de API privada, o instaloader quebra e aguarda patch da comunidade (pode levar dias a semanas).

**Verdict:** Funcionalmente possível. Economicamente gratuito. Mas o risco de perder a conta Instagram do Alex — que é ativo da operação — torna essa abordagem irracional para uso periódico em produção.

---

### (b-1) Apify — Instagram Reel Scraper (recomendado)

**O que faz:** Actor oficial da Apify, extrai metadados completos de reels por handle de perfil ou URL individual.

**Dados retornados (confirmados):** reel ID, URL, caption, **transcript** (transcrição de fala embutida), duração, views, likes, shares, comments (últimos 10 com respostas), hashtags, menções, música, timestamp, owner (username, nome, ID), dimensões, status patrocinado.

**Custo:** $2.30–$2.60 por 1.000 resultados. Para 500 reels/mês = ~$1.30/mês (R$7). Para 100 reels/mês = ~$0.23/mês (R$1.20). Plano Free inclui ~$5 em créditos mensais — 500 reels podem caber no free tier.

**Risco:** O risco de ban recai sobre a infraestrutura da Apify, não na conta do Alex. A Apify usa proxies rotativos e fingerprinting próprio. A conta do Alex não é exposta.

**ToS:** Scraping de dados públicos está em zona cinza legal (corte californiana confirmou que ToS do Meta não proíbe scraping de dados públicos sem login). Risco de ação legal contra usuário individual com volume < 1000 reels/mês é negligenciável.

**Esforço setup:** 1–2 horas. API REST simples, SDK Node/Python disponível. Script busca reels de lista de handles, filtra por data, insere novos em `competitor_refs` via PocketBase SDK.

**Manutenção:** Apify mantém o actor atualizado. Se o Instagram mudar a API interna, a Apify corrige — não o Alex.

---

### (b-2) HikerAPI

**O que faz:** API dedicada para dados públicos do Instagram. Pay-as-you-go, sem mensalidade, 100 requests grátis.

**Custo:** A partir de $0.0006/request. Para 500 reels = $0.30. Para 100 reels = $0.06. Depósito mínimo não publicado — "top up any amount".

**Transcrição:** Não confirmada na documentação pública. Provavelmente retorna metadados e caption, mas não transcrição de fala do vídeo. Precisaria de STT adicional.

**Verdict:** Mais barato que Apify por request, mas a ausência de transcrição embutida é um gap importante dado o caso de uso (o valor dos `competitor_refs` está no speech transcrito).

---

### (b-3) ScrapeCreators

**O que faz:** API de scraping de redes sociais, suporta Instagram, TikTok, YouTube entre outros. 1 request = 1 crédito.

**Custo:** Plano Freelance $47/25.000 créditos (~$1.88/1000). Para 500 reels/mês = ~$0.94. Plano Solo Dev $10/mês (créditos não especificados no site). Plano Free = 100 créditos.

**Transcrição:** Mencionada genericamente ("transcripts") mas não confirmada especificamente para reels do Instagram. Incerto.

**Verdict:** Preço razoável, mas falta confirmação de transcrição para Instagram reels especificamente.

---

### (b-4) Bright Data

**O que faz:** Plataforma enterprise de scraping com Instagram Scraper API e datasets prontos.

**Custo:** $1.50/1.000 records para a API de scraping. Para 500 reels = $0.75/mês. Datasets pré-coletados a partir de $500/100k records — completamente fora de escala para este caso de uso.

**Overhead:** Interface e configuração mais complexa que Apify. Voltado para empresas com volume alto. Overkill para 100–500 reels/mês.

---

### (c) Instagram Graph API (oficial)

**Limitação fatal:** A Graph API só retorna dados de contas que o próprio desenvolvedor possui ou gerencia via permissão OAuth. **Não é possível ler reels de concorrentes**, mesmo que sejam públicos. Esta abordagem é descartada para o caso de uso.

Adicionalmente: requer app review pelo Meta, conta Business/Creator, processo de aprovação que pode levar semanas.

---

### (d) Browser automation semi-manual (Playwright local)

**O que faz:** Playwright ou Selenium controlando o Chrome do Alex, logado na conta Instagram dele, navegando perfis e coletando dados via DOM scraping.

**Risco:** CRÍTICO. Instagram detecta automação de browser dentro de 34 horas de uso sustentado (Playwright tem fingerprint reconhecível; Selenium ainda pior — 15 headers HTTP específicos que browsers humanos nunca enviam). O histórico documentado é: "Instagram banned 7 accounts in 4 days." Cookies sozinhos não mascaram os sinais de automação.

**Transcrição:** Não extrai transcrição. Capturam o caption visível no DOM, mas não o áudio transcrito. STT adicional obrigatório.

**Manutenção:** Altíssima. Qualquer mudança de layout do Instagram quebra os seletores. Instagram muda o layout com frequência.

**Verdict:** Descartado. Risco de ban da conta principal do Alex, manutenção cara, sem benefício técnico real sobre alternativas pagas.

---

## Riscos Consolidados

| Risco | Impacto | Probabilidade | Abordagem afetada |
|---|---|---|---|
| Ban da conta Instagram do Alex | Alto — ativo da operação | Alta com open-source/browser | (a), (d) |
| Serviço pago muda preço ou fecha | Baixo — troca em 1h de código | Baixa | (b) |
| Instagram bloqueia IP da Apify/HikerAPI | Baixo — eles gerenciam proxies | Baixa | (b) |
| Transcrição faltando nos dados | Médio — degrada qualidade do ref | Baixa se usar Apify | (b-2), (b-3), (b-4) |
| ToS/legal (Meta processa usuário individual) | Baixo para volume < 1000/mês | Muito baixa (precedente judicial) | (b) |
| Whisper STT adicional eleva custo | Mínimo ($0.0015–0.003/reel) | — | Qualquer sem transcript embutido |

---

## Estimativa de Esforço — Caminho Recomendado (Apify)

**Escopo:** Script de re-scrape periódico que busca reels recentes de lista de handles concorrentes e insere novos registros em `competitor_refs` no PocketBase.

| Tarefa | Estimativa |
|---|---|
| Conta Apify + token | 15 min |
| Script Python/Node: call Apify actor + parse response | 1h |
| Deduplicação (checar se reel_id já existe no PB) | 30 min |
| Inserção no PocketBase via SDK | 30 min |
| Teste com 10–20 reels reais | 30 min |
| Agendamento (cron no druska ou manual) | 15 min |
| **Total** | **~3 horas** |

Não requer nova infra — roda como script avulso no druska ou localmente. Nenhuma mudança no app React ou no schema do PocketBase (a collection `competitor_refs` já existe com os campos necessários).

**Custo mensal estimado:** $0 (free tier Apify cobre 500 reels/mês) a $1.30 (se ultrapassar o free tier). Abaixo de R$10/mês em qualquer cenário realista.

---

## Pergunta Aberta para Decisão

O Apify **já retorna transcrição de fala embutida no campo `transcript`**. Isso precisa ser validado em um teste real com perfis do nicho (personas IA masculinas, espanhol) antes de confirmar que dispensa Whisper. Se o campo vier vazio (reels sem closed captions automáticos do Instagram), é necessário adicionar Whisper no pipeline (+$0.001–0.003/reel).

---

## Fontes

- [Instaloader Troubleshooting — rate limits e 429](https://instaloader.github.io/troubleshooting.html)
- [Issue #2555 instaloader — aviso de ban de conta](https://github.com/instaloader/instaloader/issues/2555)
- [Apify Instagram Reel Scraper — campos retornados e preço](https://apify.com/apify/instagram-reel-scraper)
- [Apify Pricing](https://apify.com/pricing)
- [Apify — Best Instagram Scrapers 2026](https://use-apify.com/docs/best-apify-actors/best-instagram-scrapers)
- [HikerAPI Pricing — $0.0006/request](https://hikerapi.com/pricing)
- [ScrapeCreators — review e pricing](https://www.fahimai.com/scrape-creators)
- [ScrapeCreators — site oficial](https://scrapecreators.com/)
- [Bright Data — Instagram Scrapers 2026](https://brightdata.com/blog/web-data/best-instagram-scrapers)
- [Instagram Graph API — limitações para contas terceiras 2026](https://elfsight.com/blog/instagram-graph-api-complete-developer-guide-for-2026/)
- [Instagram API — não permite dados de concorrentes](https://mailerfind.com/instagram-api-in-2026-real-limitations-and-the-api-free-alternative-that-gives-you-all-the-data/)
- [Playwright/browser automation — ban em 34h](https://plainenglish.io/web-scraping/instagram-banned-7-accounts-in-4-days-what-actually-worked)
- [Instagram ToS — scraping de dados públicos e precedente judicial](https://sociavault.com/blog/instagram-scraping-legal-2025)
- [OpenAI Whisper API — $0.006/minuto](https://tokenmix.ai/blog/whisper-api-pricing)
- [Is Instagram Scraping Legal — ScrapeOps 2026](https://scrapeops.io/websites/instagram/)
