---
type: quick
slug: modal-importar-concorrente
created: 2026-05-30
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
files_modified:
  - src/components/ImportCompetitorModal.jsx (novo)
  - src/pages/Speeches.jsx
---

# Quick: Modal "Importar Concorrente" (competitor_refs manual)

## Objetivo
Permitir adicionar competitor_refs manualmente pela UI (sem script), na tela Speeches.

## Design aprovado (brainstorming)
- Botão "Importar Concorrente" no header de Speeches (ao lado de "Gerar com IA").
- Modal `ImportCompetitorModal.jsx`: textarea (1 frase por linha, trim, ignora vazias),
  radio Tipo description(PT)/transcription(ES) default description, campo Fonte, contador
  de linhas, Cancelar/Importar.
- Import: text_hash = sha256(text) hex slice(0,16) via Web Crypto; dedup local por hash +
  dedup remoto (getFirstListItem text_hash). Insere novos via SDK direto (pb.collection
  ('competitor_refs').create, requestKey:null). Loop sequencial. autoCancellation já é off
  global em pb.js — só passar requestKey:null.
- Resumo "X inseridos, Y pulados". Erro 403 → "precisa estar logado como admin".
- Sem mexer no Express, storage.js, migration, promptEngine.

## Fora de escopo
Listar/editar/excluir refs, upload de arquivo, JSON, scraping.

## Verificação
- Teste node: parse de linhas + hash batendo com o do script para texto conhecido.
- npm run build (vite) ok.

## Notas
- Cross-repo: código → prompt-factory; tracking → prompt-factory-db.
