# Revisão dos planos PF — 2026-08-15 (re-revisão final pós `aaaf5bc`)

Escopo: releitura de `REVISAO-PF.handoff.md`, dos sete planos corrigidos no commit
`a9cb4c3`, `3c7c439`, `36f571b` e `aaaf5bc`, e confronto com o código atual do `prompt-factory`; para PF-9, também
com o contrato e worker atuais do `yesbot`. Este parecer não implementa código,
nem altera PocketBase, deploy ou commits.

## Resultado consolidado

| Plano | Novo veredito |
|---|---|
| PF-1 | **APROVADO** |
| PF-2 | **APROVADO** |
| PF-3 | **APROVADO** |
| PF-5 | **APROVADO** |
| PF-6 | **APROVADO** |
| PF-8 | **APROVADO** |
| PF-9 | **APROVADO** |

## PF-1 — APROVADO

As correções exigidas foram aplicadas e batem com o código atual:

- O plano passou a enviar `content` **e** `default_content` da mesma constante e a comparar
  ambos no pós-check. Isso resolve o risco real de o botão “Restaurar padrão” recuperar a
  doutrina anterior; `getSystemPrompt` usa o override vivo em `api/server.js:832-838`.
- O aceite agora reconhece corretamente que o prompt pode estar correto e o modelo ainda
  falhar, exigindo ajuste do override antes da promoção.
- O comando de teste usa a suíte Node real, não um inexistente `npm run test`.

As referências de `captionTemplates`, `generateCaption`, factories, rotas e UI continuam
compatíveis com o repositório.

## PF-2 — APROVADO

As três correções foram efetivadas:

- O mapa possui 11 valores e o plano passou a tratá-lo como fonte única de verdade.
- O teste proposto usa bundle esbuild do módulo real e cobre `buildEnvironmentGuard`,
  `buildPrompt` e a ordem de blocos em lean e não-lean; o runner passou a ser o loop Node
  existente.
- O risco visual de `situational_character`/companion foi acrescentado à validação.

Nota de compatibilidade: `environment_guard` não é bloco conhecido do parser em
`src/lib/exportUtils.js:126-156`; ele será acumulado no bloco técnico até
`negative_rules`, e portanto não quebra o export atual. O comportamento é aceitável para
esta alteração, mas deve permanecer coberto pelo teste de prompt/export durante a execução.

## PF-3 — APROVADO

O commit `3c7c439` resolveu integralmente os dois bloqueios anteriores:

- `speech_role` agora exige uma migration JS versionada, com `up`/`down`, em
  `deploy/pocketbase/pb_migrations/1700000017_add_speech_role.js` quando implementada. O
  desenho segue o padrão real de `1700000014_speaker_field.js:33-105` e o contrato de schema
  versionado/aplicado no boot (`1700000015_v4_schema_foundation.js:21-24`). O helper Python foi
  corretamente rebaixado a complemento, não a fonte de schema.
- A sequência ficou staging → validação/aprovação explícita → mesma migration e dados em
  produção. Não há mais promoção do schema antes do resultado de staging.

As falas permanecem declaradas originais e os testes continuam exercitando o módulo real via
esbuild. O guard fail-closed e a migração aditiva continuam apropriados, desde que os gates de
staging descritos sejam cumpridos.

## PF-5 — APROVADO

As três exigências foram atendidas no plano e no handoff:

- O slot foi documentado por leitura autenticada (`wjtdwr0zqjge1v5`, 11:00, ativo,
  intensidade `[2]`), com revalidação obrigatória imediatamente antes do PATCH.
- `cta_type` não é mais tratado como filtro inexistente do motor: o experimento aceita a
  distribuição real, a registra e aplica a métrica de CTA apenas às falas
  `opiniao_direta`.
- Baseline de conteúdo foi separado de baseline de postagem; a mediana de comentários vem
  dos posts reais, não de `generated_prompts`.

O PATCH continua condicionado à aprovação explícita e ao snapshot/rollback autenticado.

## PF-6 — APROVADO

Os bloqueios de compliance e idempotência foram corrigidos no commit `3c7c439`:

- A chamada `ffmpeg` não contém mais `-map_metadata -1`; mantém apenas
  `-map_chapters -1`, documentado como descarte de capítulos. O plano reconhece de forma
  honesta que o remux pode não preservar um box C2PA e prevê medição antes/depois.
- A chave do manifesto e a consulta usam o mesmo `sha256sum` do conteúdo original. O script
  extraído do plano passa em `bash -n`.

O commit `36f571b` corrigiu o **smoke** de §4, restaurando a fonte antes da passada sem `--force`.
O commit `aaaf5bc` fez o mesmo no teste formal de §5.6: `primeira passada → --restore → passada
sem --force (5× [skip]) → --restore → --force`. Assim, a segunda passada percorre os cinco
originais restaurados e consulta a mesma chave `sha256sum` gravada no manifest; a prova de
idempotência é realmente exercitada. **Veredito final: APROVADO.**

## PF-8 — APROVADO

O plano incorporou as três correções:

- calibração read-only e decisão formal sobre o threshold antes de `enabled=true`;
- checagem do `CONTAINER_NAME` e backup com SHA-256 **dentro** do container antes da cópia;
- referências corrigidas para os pontos efetivos de anexação do style guide.

Os gates de credencial, refresh manual, health check e aprovação para produção permanecem
adequados.

## PF-9 — APROVADO

As referências e o teste foram corrigidos no commit `3c7c439`:

- Os caminhos agora apontam para `yesbot/src/lib/facebook-publish.ts` e para o worker de
  autopost real (`src/workers/autopost.ts:551-615`), não para a fila de drip.
- O plano identifica o jitter determinístico de escrita em `jitter.ts:46-71`, seu uso em
  `sync.ts:373/424-427` e o limite de três disparos por tick no dispatch. As referências
  existem e descrevem o comportamento efetivo.
- O teste de `imageTitleHook` foi refeito no padrão ESM real de `generateCaption.test.js`:
  bundle temporário por esbuild e import dinâmico.

O commit `36f571b` corrigiu o texto de R9 e acrescentou o aceite de staging. O commit `aaaf5bc`
alinhou a conclusão de §7.4: o jitter **reduz**, mas não garante, colisões; e
`maxConcurrentPublish()` limita a três disparos por tick, sem serializá-los um a um. O aceite
registra os `scheduled_time` do lote em staging e exige aceitação explícita ou ajuste da política
se houver colisão real. **Veredito final: APROVADO.**

## Ordem após os vereditos

Os sete planos estão **APROVADOS**. Mantém-se a sequência PF-1 → PF-8/B.2 e PF-7 → PF-9. Os
gates de staging, aprovação explícita do Alex e proibição de produção direta descritos em cada
plano continuam obrigatórios; este parecer aprova os planos, não autoriza sua execução em produção.
