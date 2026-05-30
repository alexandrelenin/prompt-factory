---
type: quick
slug: modal-importar-concorrente
created: 2026-05-30
status: complete
target_repo: /home/alex/projects/prompt-factory (origin alexandrelenin/prompt-factory)
commit: 351334b
files_modified:
  - src/components/ImportCompetitorModal.jsx (novo)
  - src/pages/Speeches.jsx
---

# Quick: Modal "Importar Concorrente" — concluído

## O que mudou
- Novo `src/components/ImportCompetitorModal.jsx`: textarea (1 frase/linha), radio tipo
  description/transcription, campo fonte, contador de linhas, dedup local+remoto por
  `text_hash = sha256(texto)[:16]` (Web Crypto), insert via SDK direto
  (`pb.collection('competitor_refs').create`, `requestKey:null`), loop sequencial, resumo
  "X inseridos, Y pulados", tratamento de 403 (não-admin) e erros.
- `src/pages/Speeches.jsx`: import do componente + ícone Users, estado `showImportModal`,
  botão "Importar Concorrente" no header (ao lado de "Gerar com IA"), render do modal.

Nada tocado no Express, storage.js, migration ou promptEngine. `autoCancellation` já é off
global em pb.js, então o modal só passa `requestKey:null`.

## Verificação
- Teste node: `sha256(texto)[:16]` do modal (Web Crypto) == hash do script de import para 3
  amostras (com acento, emoji e aspas) → idênticos. parseLines ignora linhas vazias e mantém
  duplicatas para o dedup tratar.
- `npm run build` (vite) OK (1609 módulos).
- Commit `351334b` em prompt-factory, push origin.

## Pendente (opcional)
- Verificação visual no app deployado (druska) após redeploy Coolify: logar como admin, abrir
  o modal, colar textos, conferir "X inseridos" e a contagem em competitor_refs.

## Fora de escopo (futuro, se necessário)
Listar/editar/excluir refs existentes, upload de arquivo, colar JSON, scraping automático.
