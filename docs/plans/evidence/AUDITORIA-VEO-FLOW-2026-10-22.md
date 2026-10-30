# Evidências locais da auditoria de 22/10/2026

Relacionadas ao [diagnóstico e plano](../AUDITORIA-E-PLANO-VEO-FLOW-2026-10-22.md). Base `949c1b4`; Node `24.21.0`. Nenhuma chamada paga, operação de servidor, consulta autenticada ao PB de produção ou escrita externa.

## Testes existentes e build

```bash
npm run build
for t in src/lib/__tests__/*.test.js src/shared/__tests__/*.test.js api/__tests__/*.test.js; do
  node "$t"
done
python3 -m pytest scripts/__tests__ -q
```

Resultado: build passou, 22 arquivos JS com exit code 0, 9 testes Python passando. O loop acima reproduz a execução dos arquivos; para CI, usar um runner que agregue falhas e retorne exit code diferente de zero se qualquer arquivo falhar.

Build: CSS 28,11 kB; JS 505,83 kB, gzip 136,51 kB. Vite avisou sobre chunk maior que 500 kB.

## Interface com mocks

Vite iniciado com `VITE_PB_URL=http://127.0.0.1:8099`. Playwright interceptou todas as chamadas a esse endereço com fixtures, abortou SSE e usou identidade sintética local. Erros de conexão SSE nesse ensaio são esperados, não foram classificados como defeitos de produção.

### Filtro/paginação

Fixture: 51 prompts no total, 50 `generated` na primeira página e 1 `posted` na segunda. A API simulada paginou os registros; o aplicativo não enviou status como filtro de servidor.

Resultado antes de carregar a segunda página:

```text
Total: 51
Aguardando Veo3: 50
Postado: 0
```

Depois de selecionar Postado:

```text
Nenhum prompt para este filtro. Ajuste os filtros ou use "Limpar filtros".
MD-vídeos: disabled
JSON-legenda: disabled
JSON-vídeos: disabled
Carregar mais: disponível
```

Confirma a inconsistência entre o total e os contadores por status e a dependência indevida da janela carregada para habilitar exportação.

### Salvamento com seleções alteradas

Passos: selecionar página/cena/fala/roupa/spec; gerar; limpar a seleção da fala; clicar em Salvar duas vezes, aguardando o primeiro terminar. A rota de escrita foi interceptada para capturar os payloads sem salvar em banco real.

Resultado:

```json
{"writes":2,"speech_id":"","prompt_kept_old_speech":true}
```

As imagens de inspeção ficam em `output/playwright/auditoria-fila-filtro-status.png`, `auditoria-gerador-desktop.png` e `auditoria-gerador-mobile.png`. São artefatos locais; a evidência textual acima não depende desses arquivos.

## Composição e exportação reais

`promptEngine.js` empacotado com o esbuild instalado, para ESM/Node, definindo `import.meta.env.VITE_PB_URL` como endereço local. Importadas as funções reais `buildPrompt`, `validatePromptSelection`, `renderTemplate`, `parsePromptBlocks` e `buildPromptItem`.

Fixture: persona com handle, cena indoor pela manhã, fala `Comenta AMÉN`, roupa e spec standard. Template com todas as partes padrão, exceto `technical_spec`.

```json
{
  "template_without_technical_preserves_environment": false,
  "json_preserves_environment": false,
  "validation_allows_legacy_action_request": true,
  "video_prompt_contains_action_request": true,
  "same_saved_prompt_changes_persona_after_catalog_edit": true
}
```

O último caso exportou o mesmo prompt duas vezes, mudando apenas o handle da persona fornecida a `buildPromptItem`. A saída de persona mudou sem alteração do registro do prompt.

## Datas

```bash
TZ=America/New_York node --input-type=module <<'NODE'
import {datesInRange} from './src/lib/dates.js'
console.log(datesInRange('2026-03-07','2026-03-10'))
NODE
```

Resultado observado:

```json
["2026-03-07","2026-03-08","2026-03-08","2026-03-09"]
```

Esperado para intervalo inclusivo: 07, 08, 09 e 10/03. A falha depende do fuso/DST; não significa que todos os intervalos no fuso operacional atual falhem.

## Middleware da API

Ensaio com `api/server.js` real em processo filho, porta local e chave fictícia. PB HTTP local retornou sucesso de `auth-refresh` com `record.active=false`, `role=funcionario`. A configuração do revisor foi desabilitada para evitar chamada de IA.

```json
{"path":"/api/generate-speeches","status":400,"body":{"error":"quantity must be an integer between 1 and 100"}}
{"path":"/api/review-pending","status":200,"body":{"reviewed":0,"approved":0,"rejected":0,"skipped":"reviewer disabled","estimated_cost":"0"}}
{"serviceLoginReached":true}
```

O 400 de quantidade é proposital: comprova que a conta inativa passou pela autenticação e chegou à rota. O revisor alcançou o login da conta de serviço apesar do papel/inatividade apresentados pelo PB falso. Não demonstra exploração ou alteração de dados em produção.

## Dependências

Executados `npm audit --json` na raiz e em `api/`, sem instalação ou correção automática.

| Escopo | Critical | High | Moderate | Low | Total de pacotes sinalizados |
|---|---:|---:|---:|---:|---:|
| Raiz, incluindo desenvolvimento | 0 | 11 | 7 | 1 | 19 |
| API | 1 | 1 | 3 | 0 | 5 |

A contagem é a classificação por pacote do npm, incluindo efeitos transitivos; não são necessariamente 24 falhas distintas ou alcançáveis. A árvore instalada/lockfile local pode diferir da imagem em produção, que hoje instala dependências novamente no build.

Pacotes da API: `proxy-addr` (critical), `form-data` (high), `body-parser`, `express` e `qs` (moderate). O advisory de proxy-addr depende de uma configuração específica de trust subnet, não identificada no código analisado; form-data depende de entrada não confiável em nomes/campos multipart. O plano pede atualização e avaliação de alcance, não presume exploração.

Referências verificadas: [proxy-addr](https://github.com/advisories/GHSA-jqcg-44mw-7w3h), [form-data](https://github.com/advisories/GHSA-hmw2-7cc7-3qxx). Reexecutar o audit ao implementar, pois a base de advisories e as versões disponíveis mudam.
