# Prompt Factory — análise e plano de evolução para Veo/Flow

Data: 22/10/2026. Base analisada: commit `949c1b4`, com as alterações locais preexistentes em `package.json`/`package-lock.json`. **Proposta de trabalho, ainda não implementada.** O estado operacional continua em [`docs/ESTADO.md`](../ESTADO.md).

> **Atualização 30/10 (reverificação T00, só leitura):** o TODO-DEPLOY-01 foi executado em 21–22/10 —
> **T32 aposentado** (webhook de push em `main` ligado; `release.yml` removido; staging da druska
> com os dois apps `exited`). A base do plano segue válida: os commits de deploy (`85e6126d`,
> `c3eb606`) não tocaram `src/` nem `api/`. Defeito novo anotado como **A07**: o `/api/health`
> reporta `provider.ok:true` sem validar a chave do provider — o verde falso que encobriu a
> expiração da chave OpenCode e a parada de geração desde 21/10. Detalhes em `docs/ESTADO.md` (30/10).

## 1. Diagnóstico e direção recomendada

O projeto já oferece uma base aproveitável: catálogos de personagens, cenários, roupas e falas; regras de compatibilidade; geração individual e em lote; legendas; fila; calendário; exportação; usuários; API de leitura. React, Express e PocketBase são suficientes para a próxima etapa. Não recomendo uma reescrita.

O principal problema é a distância entre **montar um texto** e **controlar uma produção confiável**. O aplicativo ainda permite perder um lote, salvar texto e referências divergentes, mudar uma exportação antiga ao editar um catálogo e registrar “vídeo pronto” sem existir vídeo. Acrescentar volume de IA antes de corrigir isso amplia o retrabalho.

A evolução proposta é transformar o produto em um espaço de produção com cinco passos explícitos:

**Definir o lote → gerar e salvar → revisar → preparar para o Flow → registrar o resultado.**

Prioridade: integridade e permissões; depois qualidade dos prompts e exportações; depois recuperação de lotes e interface; por último integrações e otimização com resultados reais. A publicação continua sendo responsabilidade do yesbot.

### Limites desta análise

- Verificados: código local, migrations, scripts, documentos, build, testes existentes, dependências e interface local com dados sintéticos.
- Nenhuma escrita ou consulta autenticada a produção; nenhuma chamada paga de geração; nenhum deploy, commit ou push.
- Os números e estados de servidores de `ESTADO.md`, verificados em 11/10, são **registros históricos consultados**, não foram remensurados nesta análise.
- Não foi gerado um vídeo/imagem real no Flow. A qualidade visual e a aderência do modelo ainda precisam de um piloto.
- O schema efetivo de produção não foi exportado. Diferenças entre banco e migrations são riscos identificados, não uma afirmação de que determinada coleção esteja ausente em produção.

## 2. O que está funcionando e deve ser preservado

| Base existente | Por que preservar |
|---|---|
| `storage.js` e cliente PocketBase único | Evitam alterar todas as telas e centralizam a persistência |
| Pools por arquétipo, papel do acompanhante, câmera, horário e formalidade | Já resolvem conflitos relevantes de geração |
| Guarda de fala da filha/mãe e testes de compatibilidade | Evitam atribuir a fala ao personagem errado |
| `src/shared/manifest.js` | Compartilha o contrato de legenda entre fila e API |
| Código `c_<id>` dos vídeos | Dá identidade estável ao encontro entre prompt, arquivo e manifesto |
| Separação entre catálogos de vídeo e imagem | Evita herdar linguagem de movimento/selfie em fotografias |
| Regras de autorização no PocketBase | Devem continuar protegendo o acesso mesmo com melhorias na interface |
| Tratamento de falhas parciais em parte dos salvamentos | É um ponto de partida para retomada por item |
| Backup e drill documentados | Aproveitar o desenho existente; falta completar observabilidade |

Não restaurar a doutrina antiga de pedidos de comentário por causa de um plano histórico. A decisão registrada de 08/10 é gerar falas e legendas sem pedidos de ação; qualquer alteração editorial futura deve ser uma decisão explícita e mensurada.

## 3. Verificações realizadas

| Verificação | Resultado nesta sessão |
|---|---|
| `npm run build` | Passou; JavaScript principal de 505,83 kB / 136,51 kB gzip; aviso de bundle acima de 500 kB |
| Scripts JS em `src/lib/__tests__`, `src/shared/__tests__` e `api/__tests__` | 22 arquivos executados, todos com exit code 0 |
| `python3 -m pytest scripts/__tests__ -q` | 9 testes passaram |
| Navegação local com Playwright | Gerador, fila e estúdio de imagens; capturas desktop/mobile com mocks |
| Ensaio local de autenticação da API com PocketBase falso | Conta `active=false` passou pelo middleware; revisor chegou ao login da conta de serviço |
| Ensaio de exportação com funções reais | Ambiente ausente no JSON e removível pelo template; persona reexportada muda após alteração do catálogo |
| Ensaio de datas em `America/New_York` | Intervalo de 07–10/03 duplicou 08/03 e omitiu 10/03 |
| `npm audit --json` na raiz | 19 pacotes sinalizados: 11 high, 7 moderate, 1 low; inclui devDependencies |
| `npm audit --json` em `api/` | 5 pacotes sinalizados: 1 critical, 1 high, 3 moderate |

O verde dos testes existentes é útil, mas não cobre os defeitos reproduzidos abaixo. Os testes foram executados em Node `24.21.0`; a imagem Docker declara Node 20. É preciso validar a versão adotada pelo projeto em CI, sem presumir equivalência entre os ambientes.

Resumo dos ensaios e comandos em [`evidence/AUDITORIA-VEO-FLOW-2026-10-22.md`](evidence/AUDITORIA-VEO-FLOW-2026-10-22.md).

## 4. Problemas encontrados

Prioridades: **P0** = corrigir antes de ampliar uso/automação; **P1** = confiabilidade da produção; **P2** = qualidade, experiência e manutenção. “Confirmado” significa observado no código ou reproduzido localmente, sem afirmar exploração em produção.

### 4.1 Permissões, ambiente e dependências

| ID | Prioridade | Evidência e impacto | Correção proposta |
|---|---|---|---|
| A01 | P0 | [`api/server.js:167`](../../api/server.js#L167): `requireAuth` aceita o sucesso de `auth-refresh`, mas não lê `record.active` nem preserva identidade/papel. Conta desativada alcançou a validação da rota no ensaio local | Ler a resposta, exigir usuário ativo, preencher `req.user` e aplicar permissões por operação |
| A02 | P0 | [`api/server.js:1332`](../../api/server.js#L1332): qualquer token aceito pode acionar revisão global usando a conta administrativa de serviço. Não há verificação de admin nem escopo de owner/página na seleção | Exigir administrador para revisão global; se houver revisão individual para funcionário, limitar aos itens autorizados e registrar quem solicitou |
| A03 | P0 | [`src/lib/pb.js:3`](../../src/lib/pb.js#L3), `.env.example`: a ausência de configuração aponta o desenvolvimento para o PB de produção | PB local com seed, configuração explícita e bloqueio de fallback para prod em desenvolvimento; identificação visual do ambiente |
| A04 | P1 | `npm audit` encontrou dependências sinalizadas na raiz e na API; o Docker da API executa `npm install` sem copiar seu lockfile | Triar alcance de cada advisory; atualizar dependências em mudanças pequenas; copiar os dois lockfiles e usar `npm ci`; separar ferramentas locais de dependências do produto |
| A05 | P1 | `vite.config.js` não configura proxy; o router fixa `/prompt-factory`; diversas telas só reconhecem hostname `localhost` e o revisor usa `/api` diretamente | Padronizar URL/base do app e um cliente HTTP; proxy `/api` no Vite; suportar localhost e 127.0.0.1; README com porta e caminho corretos |
| A06 | P2 | Rotas administrativas têm links ocultados no menu, mas [`src/App.jsx`](../../src/App.jsx) só aplica `RequireAuth` global | Adicionar guarda de papel nas rotas e página de acesso negado; manter autorização efetiva na API/PB |
| A07 | P1 | *(30/10)* O `/api/health` reporta `provider.ok:true` sem autenticar a chave: com a chave OpenCode expirada (`api_key_expired`, confirmada de dentro do container), o health seguiu verde por 9 dias enquanto a geração parava | Validar a chave no healthcheck (chamada real autenticada ou `GET /usage`); expor a falha no painel **✅ Feito em 02/11 (`2a8aa8a`)**: `api/lib/providerWatch.js` (checagem ao subir e a cada 6h, Telegram em 401/403) + faixa no `Layout.jsx` |

O alerta crítico da API envolve `proxy-addr`; a condição publicada depende de configuração específica de confiança em proxies. Não identifiquei essa configuração no `server.js`, portanto o alerta **não demonstra exploração neste aplicativo**. A versão deve ser corrigida e a configuração do proxy validada. Referências: [advisory de proxy-addr](https://github.com/advisories/GHSA-jqcg-44mw-7w3h), [advisory de form-data](https://github.com/advisories/GHSA-hmw2-7cc7-3qxx). Não aplicar `npm audit fix --force` indiscriminadamente: o audit sugere mudanças maiores em parte da árvore da raiz.

### 4.2 Integridade dos registros e das exportações

| ID | Prioridade | Evidência e impacto | Correção proposta |
|---|---|---|---|
| D01 | P1 | [`PromptGenerator.jsx:204`](../../src/pages/PromptGenerator.jsx#L204): texto gerado fica separado dos campos atuais. Após gerar, limpar a fala e salvar produziu `speech_id=""` com o texto antigo; dois cliques sucessivos geraram duas criações | Guardar um snapshot completo da geração, salvar esse snapshot, devolver ID salvo e impedir recriação acidental; editar gera revisão explícita |
| D02 | P1 | [`ImageStudio.jsx:221`](../../src/pages/ImageStudio.jsx#L221) também salva texto gerado junto às seleções atuais | Aplicar o mesmo contrato de snapshot e invalidar/identificar prévia desatualizada |
| D03 | P1 | [`ProductionQueue.jsx:385`](../../src/pages/ProductionQueue.jsx#L385): copiar executa avanço `generated → video_ready`; `Mark as Used` no gerador cria um novo registro diretamente como `posted` | Cópia registra evento/data de envio ao Flow; mídia pronta exige registro separado; “marcar usado” atualiza o registro existente e deve ter significado explícito |
| D04 | P1 | [`ProductionQueue.jsx:317`](../../src/pages/ProductionQueue.jsx#L317): status filtra só a janela carregada; contadores usam essa janela e `runExport` bloqueia com `filtered.length === 0` | Aplicar status no filtro do servidor antes da paginação, obter contagens globais do filtro e exportar sem depender da janela carregada |
| D05 | P1 | [`src/shared/blocks.js`](../../src/shared/blocks.js) descarta `environment_guard`, `camera_style`, idioma e instruções de acompanhante ao projetar os campos do JSON. O `renderTemplate` não reconhece ambiente/acompanhante como blocos próprios | Um documento estruturado canônico com renderizadores explícitos; no curto prazo, preservar cada bloco em MD/JSON/API e criar testes de equivalência semântica |
| D06 | P1 | [`ProductionQueue.jsx:531`](../../src/pages/ProductionQueue.jsx#L531) e [`manifest.js:75`](../../src/shared/manifest.js#L75) reconstroem a persona pelo catálogo atual, embora o restante venha do texto congelado | Exportar a persona do snapshot; catálogo atual só como fallback declarado para registros legados |
| D07 | P1 | [`BulkGenerator.jsx:666`](../../src/pages/BulkGenerator.jsx#L666): `use_count` é calculado no cliente, com valor possivelmente antigo e erro ignorado. O gerador individual não atualiza esse tracking; funcionário não pode escrever no catálogo de falas pelas rules versionadas | Registrar uso de fala no servidor como parte da persistência; transação/ledger idempotente e contagem derivada; política de repetição explícita |
| D08 | P1 | [`ImageStudio.jsx:24`](../../src/pages/ImageStudio.jsx#L24) formata data vazia sem validação; lote não tem `finally` global. `src/lib/dates.js` mistura UTC de entrada com incremento local e duplica dia na troca de horário de verão | Operações de data civil consistentes e validação de calendário; reutilizar os helpers corrigidos em vídeo e imagem; sempre finalizar estado de execução |
| D09 | P1 | Imagem seleciona um slot, mas só persiste `production_date`; export JSON não tem `datetime` nem `type`. Usa `persona.persona_id`, enquanto o cadastro usa `persona_code` | Persistir referência e horário do slot; corrigir código da persona; contrato próprio de manifesto de foto, mantendo o export de prompts separado |
| D10 | P2 | [`promptEngine.js:592`](../../src/lib/promptEngine.js#L592): alerta de cenário usado no dia compara data PB completa a `YYYY-MM-DD` por igualdade | Normalizar datas e consultar só página/período relevante |

Detalhe de D05: com o template padrão, o ambiente pode sobreviver anexado indevidamente ao bloco técnico; ao desabilitar `technical_spec`, ele desaparece. Em modo enxuto, pode acabar anexado à fala. A solução precisa reconhecer blocos, e não apenas concatenar mais texto ao JSON atual.

### 4.3 Lotes, qualidade de IA e operação

| ID | Prioridade | Evidência e impacto | Correção proposta |
|---|---|---|---|
| G01 | P1 | [`BulkGenerator.jsx:22`](../../src/pages/BulkGenerator.jsx#L22): lote de vídeo permanece em `useState` até “Salvar todos”; não há execução persistida ou retomada | Criar lote persistente com itens e checkpoint; recuperação após navegação/reload; retentar somente falhas |
| G02 | P1 | Mensagem “geradas e salvas” usa o tamanho solicitado, embora os inserts usem `allSettled`; erros HTTP de legenda podem ser ignorados e terminar em mensagem de sucesso | Resultado por etapa: solicitado, gerado, válido, salvo, fallback e falhou; associar cada erro ao item e à tentativa |
| G03 | P1 | Preflight usa quantidade diária, não necessariamente total do período e competição entre páginas; se leitura de usados falha, segue com Set vazio. Não informa por que cada slot caiu | Planejamento puro de capacidade para o lote inteiro; falha de leitura deve aparecer como indisponibilidade, não “nenhum usado”; explicar relaxamento das regras |
| G04 | P1 | Nova IA descarta pedidos de ação, mas `validatePromptSelection`/`buildPrompt` permitem falas antigas com esses pedidos. Ensaio com `Comenta AMÉN` foi aceito | Validador compartilhado da política editorial em todos os caminhos; sinalizar catálogo legado e bloquear sua seleção nova quando incompatível; histórico permanece preservado |
| G05 | P1 | Revisor ignora `config.provider_id`; consulta pendentes globais em grupos de 20 sem seleção de lote, claim ou exclusão de tipos antes de paginar. Falhas podem repetir os mesmos itens | Escopo de lote e IDs, claim por item, estado transitório de erro, paginação de elegíveis; usar provider configurado ou remover a opção da tela |
| G06 | P1 | Revisor usa fala/persona atuais pelas relações; não avalia o snapshot visual completo. Consulta `created`, ausente nas migrations de prompts analisadas, e ignora falha da consulta de repetição | Revisar snapshot completo; validar schema real; registrar erro de contexto; adicionar timestamps e campo adequado de período |
| G07 | P1 | `fetch` ao PB não tem deadline explícito; SDK de IA usa política padrão; revisão sequencial de 20 itens pode ultrapassar timeout HTTP. Lote de imagens dispara todos os saves imediatamente | Timeouts, concorrência limitada, backoff apenas para erros transitórios, cancelamento cooperativo e jobs persistentes |
| G08 | P2 | `getSystemPrompt` faz refresh sem await: chamada de cache frio usa factory antes de carregar edição do PB. Provider pega o primeiro match sem precedência específica sobre `all` | Carregar versão do prompt antes de gerar; precedência determinística e validação de configuração ativa; guardar versões usadas |
| G09 | P2 | `estimateCostUsd` assume preço de GPT-4o-mini para qualquer provider; interface também cita esse modelo fixamente | Custo configurado por provider/plano, data da tarifa e valor “indisponível” quando desconhecido; distinguir cota de assinatura de custo por token |
| G10 | P2 | Fotos sem fala chamam `generateCaption({})`: a seed é vazia e a legenda se repete, sem contexto do cenário/página. Texto de imagem inclui `--ar`, sintaxe a tratar como específica de destino | Legendas contextuais e templates por destino; proporção como configuração estruturada; não presumir parâmetros de outro gerador no Flow |
| G11 | P2 | Histórico, dashboard, calendário e geração usam `getFullList` de grandes coleções; calendário carrega tudo, apesar de mostrar um mês | Filtros por período, paginação e projeção de campos; contagens no servidor; índices após medir as consultas |
| G12 | P2 | `promptEngine.js` tem 1.263 linhas, API 1.589, bulk 1.180 e fila 1.019. Motor puro importa PB; regras de pool são copiadas em `api/v1/pool.js` | Extrair funções puras para `src/shared`; dividir API por responsabilidade e telas por fluxo, de forma incremental |

O revisor hoje funciona como sinalização; suas reprovações não impedem automaticamente a exportação. Não transformar essa sinalização em bloqueio silencioso: a interface precisa explicar a política, oferecer filtro de aprovação e permitir revisão humana conforme a configuração adotada.

## 5. Pendências antigas: o que aproveitar, substituir ou manter fora deste ciclo

O [`BACKLOG.md`](../../BACKLOG.md) contém apenas o B-04, já concluído. Portanto não representa o trabalho aberto. A fila real está distribuída em `CLAUDE.md`, `.planning/todos/pending`, `ESTADO.md`, runbook e planos de agosto.

| Registro anterior | Situação verificável nesta análise | Tratamento proposto |
|---|---|---|
| B-04, backup off-site | Marcado concluído e com runbook/scripts existentes; execução remota não reconferida | Manter concluído; não refazer |
| TODO-DEPLOY-01 | ✅ **Executado em 21–22/10** (`85e6126d`/`c3eb606`): webhook de push em `main`, `release.yml` removido, staging aposentado (apps exited na druska) | Aposentar; sobras (crons da druska, alerta de backup) seguem no CLAUDE.md/TODO restante |
| Antigo staging, túnel e DNS | Encerramento operacional registrado em 11/10, mas sobras também registradas; README ainda apresenta staging como fluxo normal | Atualizar docs com estado já decidido; conferir e limpar recursos em tarefa própria |
| `001-tag-gating-prod` | Arquivo existe, mas `CLAUDE.md` o declara superado pela direção local → prod | Não implantar fluxo concorrente de tags; reconciliar índice |
| PF8, style-guide/revisor | `provider_id` sem efeito e revisão incompleta continuam no código; premissas antigas sobre provider e CTA envelheceram | Substituir execução literal por G05–G09; não restaurar cron aposentado nem CTA antigo |
| PF9, manifesto de imagem | Ausência de horário e `type` confirmada no export atual | Aproveitar objetivo e testes de contrato; corrigir o plano para o código real `IMG-...` e política atual |
| PF7, “bomba do manifesto” | Risco descrito principalmente no consumidor yesbot | Validar contrato/mídia pelo código estável; requer revisão separada do outro repo |
| PF5, fé nos vídeos | Catálogo/política editorial; plano parqueado e premissas de agosto | Manter como experimento opcional depois da qualidade técnica; verificar pool atual antes |
| PF6, higienização | `ESTADO.md` registra execução manual; scripts/automação principais estão fora deste repo | Trilha externa: integração de resultados e normalização técnica de mídia, depois dos contratos |
| PB10, `posted` sem sincronização | Relatado em 11/10; PF tem API somente de leitura | Projetar retorno idempotente do yesbot; verificar estado atual antes de backfill |
| A2/PB9, yesbot lendo legenda da API | API GET existe no repo; consumidor não auditado nesta sessão | Contrato versionado e entrega conjunta depois da correção de snapshots |
| Canal de alerta do backup | Runbook mantém hook vazio como pendência | Entrega operacional com alerta e heartbeat; testar falha e ausência de execução |
| Melhorias dos colegas/importador | Ciclo encerrado em 11/10 e importador removido | Não ressuscitar ferramentas, coleções ou importações encerradas |
| Queda de comentários e alocação de páginas | Medições e decisões históricas, sem nova medição nesta sessão | Separar experimento editorial e publicação da melhoria do gerador |

Os itens antigos permanecem identificados por origem. Este plano não declara executados os itens apenas porque existe handoff, nem reabre os parqueados como tarefa automática.

## 6. Evolução do produto para Veo/Flow

### 6.1 Perfil de geração por destino

Criar `generation_profiles` distinguindo **modelo que escreve o prompt** de **modelo que produz a mídia**. “Modelos IA” hoje administra o primeiro; o segundo fica praticamente fixo na instrução da fila.

Campos propostos: nome, destino (`flow` ou API específica), modalidade (texto→vídeo, imagem→vídeo, referências→vídeo ou imagem), modelo de mídia, duração, proporção, resolução, política de áudio, idioma, modo de referência, recursos compatíveis e data da última verificação.

O preset atual de vídeo vertical de 8 segundos pode continuar como padrão operacional. Ele deve ser uma escolha explícita e versionada, sem ser espalhado como string em vários arquivos. Não fixar uma matriz eterna de capacidades: a documentação oficial mantém recursos por modelo e orienta conferir o modelo ativo e suas configurações. [Modelos e recursos do Flow](https://support.google.com/flow/answer/16352836?hl=en).

### 6.2 Documento estruturado do prompt

Persistir um `prompt_document` versionado com:

- Personagens e referências: identidade, handle do Flow, descrição congelada e papéis.
- Cena: local, ambiente, horário, luz e objetos relevantes.
- Ação: o que acontece e em que ordem, de acordo com a duração escolhida.
- Câmera: enquadramento, posição, movimento e formato.
- Figurino e gesto.
- Áudio: quem fala, texto exato, idioma, tom de voz, sons e música quando aplicável.
- Restrições: negativas, continuidade, pessoas permitidas e texto em tela.
- Perfil de geração, versões editoriais, seed e referências de catálogo.

`final_prompt` continua existindo como representação textual congelada. O documento estruturado é a origem dos novos renderizadores; o parser Markdown permanece como adaptador de legado. Evitar reconstruir conteúdo novo analisando Markdown.

Essa estrutura se apoia nos elementos de controle descritos pelo Google: câmera, estilo, luz, personagens, lugar, ação e diálogo. É uma recomendação de organização do produto, não garantia de resultado visual. [Guia oficial de prompts do Veo](https://deepmind.google/models/veo/prompt-guide/).

### 6.3 Imagem como referência de vídeo

Adicionar ao estúdio a finalidade da imagem: publicação, referência de personagem, referência de cenário ou frame. Permitir vincular uma imagem aprovada ao prompt de vídeo e registrar o asset esperado no projeto Flow.

Há suporte documentado a personagens via `@nome`, referências e frames; a preparação deve conferir se o recurso está disponível no modelo/perfil escolhido e orientar o operador a anexar/selecionar o asset. Um handle no texto não comprova que o personagem está cadastrado no projeto aberto. [Criação e referências no Flow](https://support.google.com/flow/answer/16353334?hl=en).

### 6.4 Validação antes de gastar uma geração

Implementar verificações determinísticas de campos obrigatórios, speaker/papel/câmera, ambiente/luz, modalidade, presença de referência, proporção e política editorial. Estimar duração da fala por idioma e ritmo configurável; apresentar aviso com estimativa, sem tratar palavras por segundo como limite garantido do Veo.

Apresentar a regra relaxada pelo motor: por exemplo, “não havia roupa com a formalidade pedida; usada a categoria vizinha”. Um retorno `null` deve virar diagnóstico por slot, não apenas um número de prompts perdidos.

O revisor por IA complementa essas regras e pode sugerir correções. A sugestão não substitui automaticamente o prompt aprovado; o usuário vê diferenças e gera uma nova revisão.

### 6.5 Variantes e aprendizado

Permitir fixar personagem/cena e variar somente fala, gesto, câmera ou figurino. Gravar seed, versão do motor, versão dos textos de sistema e provider/modelo efetivos. Isso permite repetir a composição e investigar mudanças; não garante reproduzir pixel a pixel o resultado do gerador externo.

Registrar resultado: mídia aceita/rejeitada, motivo, tentativa, link/arquivo, tempo operacional e créditos informados. Primeiro otimizar a taxa de mídia utilizável e o retrabalho. Depois associar desempenho editorial por código estável, com janela de medição e comparação controlada.

## 7. Melhorias de interface

### Navegação

Reduzir os 21 links atuais de primeiro nível para grupos:

| Grupo | Conteúdo |
|---|---|
| Produzir | Visão do dia, novo vídeo, nova imagem, lotes |
| Organizar | Fila, biblioteca/histórico, calendário |
| Catálogos | Personagens, cenários, falas, figurinos, gestos e horários |
| Configurações | Perfis Veo/Flow, provedores de texto, instruções IA, revisão, exportação, usuários, chaves |

Padronizar a interface em português; manter idiomas de conteúdo e prompt configuráveis. Diferenciar “Personagem no Flow” de “página de publicação” e “provedor de texto” de “modelo de vídeo”.

### Tela de produção

No desktop, formulário à esquerda e prévia à direita. Três etapas visíveis: **Configurar → Conferir → Preparar para Flow**. Modo rápido com preset e campos essenciais; detalhes técnicos expansíveis. No mobile, etapas em sequência com barra inferior de ações, sem empilhar vários botões equivalentes.

Trocar selects extensos por busca com prévia e filtros de compatibilidade. Mostrar a fala completa, quem fala, duração estimada e motivo de incompatibilidade antes de gerar. Exibir versão salva, alterações pendentes e confirmação real de cópia/salvamento.

Prévia com abas **Texto para Flow / Componentes / Legenda / Validação**. “Texto para Flow” contém só as instruções da mídia; instruções de operação do agente, nome do arquivo e legenda têm áreas e cópias próprias. O pacote para agente pode agregar essas partes explicitamente.

### Lotes e fila

- Planejamento mostra páginas, período, slots, quantidade total e cobertura dos pools antes de iniciar.
- Durante geração: progresso real por etapa, persistência, cancelamento e retomada.
- Erro por item com motivo e ação de retentar; resumo não mascara fallback como sucesso de IA.
- Seleção de itens e ações em lote com escopo e contagem explícitos.
- Filtros na URL e no servidor; busca por código, página, data, status e revisão.
- Contadores do conjunto filtrado, separados de “50 de 196 carregados”.
- Ações distintas: copiar, registrar envio ao Flow, anexar resultado, aprovar mídia e registrar publicação.

### Acessibilidade e feedback

Corrigir labels associados aos inputs, nomes acessíveis de botões de ícone, navegação por teclado, foco inicial e retorno de foco dos modais, Escape e anúncios de progresso. O `ConfirmModal` atual não possui semântica de diálogo nem gestão de foco. Validar contraste e alvos de toque com a paleta atual antes de propor outra identidade visual.

## 8. Arquitetura incremental proposta

```mermaid
flowchart LR
    UI[Interface de produção] --> API[API autenticada]
    API --> PB[(PocketBase)]
    PB --> JOB[Lotes e itens persistidos]
    JOB --> WORKER[Worker com concorrência limitada]
    WORKER --> TEXT[Provider de texto]
    WORKER --> CORE[Motor puro e validação]
    CORE --> SNAP[Snapshot versionado]
    SNAP --> RENDER[Renderizadores MD e JSON]
    RENDER --> FLOW[Operador ou agente no Flow]
    FLOW --> RESULT[Resultado vinculado ao item]
    RESULT --> PB
    PB --> MAN[Manifesto de publicação]
    MAN --> YES[yesbot]
```

O worker pode começar no mesmo serviço/repositório com uma fila no PB e uma única execução ativa; não há necessidade demonstrada de adicionar Redis ou microsserviços agora. Desde o início, usar claim/lease atômico por item, heartbeat e chave idempotente. Uma consulta seguida de PATCH sem proteção não resolve corrida entre workers.

Novas estruturas propostas:

| Estrutura | Campos e finalidade |
|---|---|
| `generation_batches` | owner, configuração congelada, datas, perfil, seed, status, progresso, datas de execução |
| `generation_items` | batch, índice estável, página/data/slot, tentativa, estado, erro, prompt_id, chave idempotente |
| Prompt existente, extensão aditiva | documento/snapshot, versão, profile_id, batch_item_id, criado/atualizado, autoria |
| `production_events` | evento, prompt/item, autor/origem, timestamp, ID externo idempotente |
| `media_assets` | resultado de mídia, tipo, referência/link, tentativa, validação e motivo de rejeição |

Manter `generated_prompts` e `image_prompts` inicialmente, compartilhando serviços e componentes. Unificar fisicamente as coleções só se os fluxos e os dados justificarem, após migração estudada.

Status novos não devem ser gravados no enum antigo antes de migrar consumidores. Primeira entrega: manter `generated`, `video_ready`, `posted`, `rejected` e acrescentar eventos/campos de cópia, envio e revisão. Se houver necessidade de status intermediários, introduzir um campo versionado ou API nova com adaptador.

## 9. Plano de implementação

Estimativas em dias úteis de engenharia para uma pessoa familiarizada com o repo; são faixas de esforço, não prazo contratado. Incluem validação local, mas não espera por amostra real, decisões externas ou autorização de deploy. Cada fase deve resultar em mudanças pequenas e revisáveis.

### Fase 0 — base reproduzível e backlog confiável — 1 a 2 dias

- [ ] **T01** Consolidar backlog com ID, prioridade, fonte, dependência e critério de aceite; reconciliar planos vivos, parqueados e superados.
- [ ] **T02** Inventariar schema real por export somente de leitura; comparar às migrations. Criar migrations aditivas para estruturas/campos de imagem e campos do Flow que hoje dependem de scripts ou alterações externas.
- [ ] **T03** Fornecer PB local fixado, seed mínimo sintético e comandos únicos de inicialização. Sem credenciais reais ou cópia automática de dados de produção.
- [ ] **T04** Corrigir caminho/base, porta, proxy e exemplos de env; centralizar cliente de API. Tornar erro de configuração visível.
- [ ] **T05** Adicionar comandos de teste JS/API/Python e verificação de build em CI; pinagem do runtime suportado e instalação por lockfile no Docker.

**Aceite:** checkout limpo sobe localmente, login e geração funcionam com fixtures sem acessar prod; migrations recriam vídeo e imagem; testes e build rodam por comandos documentados. Divergências de schema ficam listadas antes de qualquer migração real.

### Fase 1 — permissões e defeitos de integridade — 3 a 5 dias

- [ ] **T06** Corrigir autenticação ativa, identidade/papel e autorização do revisor (A01/A02); teste negativo de conta desativada e de funcionário tentando revisão global.
- [ ] **T07** Corrigir snapshot de geração/salvamento nos geradores; impedir segundo create e corrida de legenda; “marcar usado” atualiza ID existente (D01/D02).
- [ ] **T08** Tirar avanço automático de status da cópia; registrar evento de cópia no servidor e exigir confirmação de mídia para `video_ready` (D03).
- [ ] **T09** Corrigir status e contadores no servidor e remover dependência da janela carregada para exportação (D04).
- [ ] **T10** Corrigir datas civis, data vazia, limites reais de dias/quantidade e `try/finally` em todos os lotes (D08/D10).
- [ ] **T11** Triar e corrigir dependências da API e do produto, começando pelas alcançáveis; documentar alertas sem caminho aplicável e separar ferramentas de desenvolvimento (A04).

**Aceite:** alterar seleções após gerar não muda o registro a salvar sem nova geração; clique repetido conserva um ID; copiar não informa vídeo pronto; item de status na segunda página é encontrado/exportável; datas e permissões passam nos casos de falha reproduzidos.

### Fase 2 — contrato do prompt e qualidade Veo/Flow — 4 a 6 dias

- [ ] **T12** Extrair tipos, regras de compatibilidade, política editorial e composição pura para `src/shared`; reduzir duplicações com API/pools.
- [ ] **T13** Implementar `prompt_document`/snapshot e versão; adaptar registros legados sem sobrescrever seu texto; congelar persona e configurações efetivas (D05/D06).
- [ ] **T14** Unificar renderizadores MD, JSON-vídeo e API; preservar ambiente, câmera, idioma e papéis. Manter v1 compatível; conteúdo/shape novo vai em contrato v2 quando necessário.
- [ ] **T15** Adicionar perfil de geração e validação prévia: modalidade, referências, configuração de mídia, coerência e duração estimada da fala.
- [ ] **T16** Aplicar política editorial também à seleção de conteúdo antigo para novas gerações; diagnóstico por slot e proposta de correção sem reescrever histórico (G03/G04).
- [ ] **T17** Corrigir identidade da persona em imagens, persistência de slot/horário e export de manifesto de foto com `type=photo`; manter export de prompt de imagem (D09).

**Aceite:** uma geração preserva as mesmas instruções em prévia, MD e JSON/API; editar catálogo não muda export antigo; novo prompt incompatível é identificado antes de gerar mídia; manifesto de imagem tem horário válido e código estável, com teste do consumidor.

### Fase 3 — lotes persistentes, tracking e revisão — 5 a 8 dias

- [ ] **T18** Criar lote/itens persistidos e worker inicial; progresso por etapa, claim/lease, cancelamento cooperativo e retomada após restart (G01/G07).
- [ ] **T19** Persistência idempotente de prompt e uso de fala; transação/ledger no servidor; retry não incrementa duas vezes (D07).
- [ ] **T20** Limites de concorrência, deadlines, backoff com jitter e Retry-After; distinção entre erro permanente, transitório e resultado parcial.
- [ ] **T21** Revisor por lote/IDs, provider efetivo, snapshot completo, estados de erro e seleção de elegíveis; teste com provider simulado e piloto real separado (G05/G06).
- [ ] **T22** Prompt de sistema versionado carregado antes da execução; precedência de provider específico sobre `all`; uso/custo/cota com origem identificada (G08/G09).

**Aceite:** interromper um lote de 196 itens e reiniciar conserva os concluídos, retenta só o necessário e não cria duplicatas; todos os erros têm item/etapa; revisão repetida não disputa o mesmo item; nenhum estado “sucesso” esconde erro de persistência.

### Fase 4 — interface de produção e escala de leitura — 4 a 6 dias

- [ ] **T23** Reorganizar navegação e vocabulário em português; rotas antigas continuam redirecionando corretamente.
- [ ] **T24** Criar fluxo Configurar → Conferir → Preparar para Flow com modo rápido/avançado, buscas e componentes de validação.
- [ ] **T25** Fila e detalhe por lote com progresso, retentativas, seleção, revisão e ações de produção; separar os botões de cópia por finalidade.
- [ ] **T26** Dashboard por período e calendário mensal com filtros/contagens no servidor; paginação no histórico e imagens; carregar telas sob demanda.
- [ ] **T27** Corrigir acessibilidade e validar desktop/mobile, teclado, erro, loading e retomada.

**Aceite:** operador consegue preparar um lote e localizar/retentar falhas sem scripts; os filtros persistem na URL; a tela distingue salvo/copied/enviado/mídia pronta; calendário não baixa o histórico inteiro; acesso por teclado e viewport de 390 px funciona.

### Fase 5 — retorno de mídia e integrações — 3 a 5 dias no PF, mais dependências externas

- [ ] **T28** Registrar/linkar assets aprovados, falhas de geração e tentativas por prompt; associação imagem→vídeo e pacote de referências do Flow.
- [ ] **T29** Implementar retorno idempotente de agendamento/publicação do yesbot com chave de serviço de escopo restrito; evento externo separado de status manual.
- [ ] **T30** Testar manifestos vídeo/foto no consumidor, códigos/nomes de arquivo, horário/fuso e reenvio; geração de legenda com uma única versão persistida.
- [ ] **T31** Painel de qualidade: tempo por lote, persistência, mídia utilizável, tentativas e custo conhecido; métricas editoriais entram por código quando a fonte for validada.
- [x] **T32** ✅ **Feito em 21–22/10 (fora deste plano):** webhook de push em `main` ligado e testado, `release.yml` removido, staging da druska aposentado (apps exited, túnel e DNS). Resta apenas o alerta/heartbeat de backup.

**Aceite:** prompt, arquivo e evento de publicação podem ser rastreados pelo mesmo identificador; callback repetido não duplica estado; imagens passam no contrato do yesbot; métricas apresentam fonte, período e itens sem correspondência.

### Ordem e recorte inicial

Dependência principal: **Fase 0 → Fase 1 → Fase 2 → Fase 3 → Fases 4/5**. Partes visuais simples da Fase 4 podem entrar após a Fase 1, sem esperar o worker inteiro.

Primeiro ciclo recomendado: **T01–T11**, com prioridade de execução para ambiente local, permissões, snapshot, cópia/status, fila e datas. Resultado esperado: operar o produto atual com menos risco antes de ampliar suas capacidades.

Somatório indicativo do programa: **20 a 32 dias úteis** de engenharia, sujeito ao inventário de schema, compatibilidade de dependências e validação com os consumidores externos. Entregar em etapas; não juntar tudo em um release.

## 10. Estratégia de migração, verificação e rollback

- Migrations aditivas primeiro; não renomear coleções/códigos existentes na primeira entrega.
- Inventário e cópia de segurança antes de migração real; dry-run e relatório de cobertura para backfill.
- Backfill por lote, retomável, preservando IDs, `final_prompt` e legenda existentes; registros ambíguos ficam sinalizados.
- Recursos novos inicialmente habilitados de forma controlada. Desativá-los deve permitir operar os registros legados.
- APIs/manifestos novos têm versão explícita; testar o consumidor antes de mudar o padrão de exportação.
- Separar release de código, migração de dados e alterações editoriais; rollback de código não desfaz migração automaticamente.
- Testes locais e CI são o caminho padrão; não reativar o staging aposentado como dependência do plano.

Casos de regressão obrigatórios para os defeitos concretos:

| Caso | Resultado exigido |
|---|---|
| Gerar, trocar campos e salvar | Snapshot e referências coerentes; prévia identificada como desatualizada quando aplicável |
| Clicar salvar duas vezes / repetir request | Um registro e um evento de uso |
| Copiar prompt | Só registra cópia/envio; `video_ready` permanece dependente da mídia |
| 51 registros, status só no último | Filtro e export encontram o registro sem “carregar mais” |
| Desabilitar bloco técnico no template | Ambiente e papéis mantidos quando exigidos pela cena |
| Alterar persona depois de salvar | Export antigo permanece estável |
| Duas execuções usando a mesma fala | Tracking consistente e política de repetição aplicada no servidor |
| Data vazia, inválida, virada de dia e DST | Erro legível ou sequência correta; execução não fica travada |
| Provider demora, 429, JSON inválido ou insert parcial | Item tem erro/tentativa, retry apropriado e resumo correto |
| Conta desativada / funcionário na revisão global | 403 sem chamar provider ou conta de serviço |
| Mãe, filha, solo, família, veículo e movimento | Papéis e câmera consistentes em todas as saídas |
| Foto, quote e imagem como referência | Perfil/contrato corretos e instruções sem contradição |

O piloto real deve usar uma amostra pequena com critérios definidos: áudio/fala completos, personagem consistente, câmera correta, cenário/luz coerentes, ausência de elementos indesejados e export/arquivo identificáveis. Comparar versão atual e proposta mantendo o restante do perfil estável; registrar créditos, tentativas e motivos de rejeição. Publicação e avaliação de engajamento são outra etapa.

## 11. Métricas e decisões de produto

Medir uma linha de base antes da Fase 1 e repetir no piloto:

| Métrica | Para que serve |
|---|---|
| Tempo ativo do operador para preparar lote | Medir ganho operacional |
| Prompts solicitados, gerados, válidos e persistidos | Detectar perdas e fallback |
| Prompts duplicados por repetição de request | Validar idempotência; alvo técnico: zero |
| Mídias aproveitáveis por tentativa | Medir qualidade real para Flow/Veo |
| Tentativas e créditos por mídia aproveitável | Comparar perfis com custo conhecido |
| Erros por etapa/provider/modalidade | Priorizar correções com dados |
| Itens com mídia/status/publicação reconciliados | Mostrar onde a integração está incompleta |

Decisões propostas como padrão para a implementação: PB local com seed, português na interface, regra editorial atual preservada, publicação no yesbot, perfis de geração configuráveis e manutenção da stack. Permanecem para escolher no início de suas fases: obrigatoriedade da revisão, destino de armazenamento das mídias, modelo/modalidade padrão efetivamente disponível na conta Flow e escopo de escrita do consumidor externo. Essas escolhas não impedem começar as correções da Fase 1.

Não incluir neste primeiro ciclo uma automação irrestrita de cliques no Flow, troca geral de framework, mais importações históricas ou mudanças de doutrina editorial. A integração oficial de geração via API pode ser uma evolução opcional, com credenciais, capacidades e custos próprios; não presumir que a API do Veo oferece o mesmo contrato ou cobrança da interface Flow.
