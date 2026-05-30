---
type: quick
slug: personas-proprias-b01
created: 2026-05-30
status: complete
target_repo: prompt-factory-db (script de seed) + dados em prod PB
files_modified:
  - deploy/personas-seed/seed-personas.mjs (novo)
---

# Quick (B-01): Personas próprias distintas — 1 por página

## Objetivo
Substituir a base de personas herdada do Weuker (10 personas, todas com nomes do Weuker;
as 11 páginas usam só "Ethan Sterling") por 11 personas próprias e originais, 1 dedicada por página.

## Decisões (Alex, 2026-05-30)
- Mesmo nicho silver-fox romântico (Mujeres 40+, Spanish), identidades 100% originais.
- 1 persona por página (11). Cross-use entre páginas: depois.
- Variar aparência; apenas 1 nome (primeiro nome).
- Recriar via IA (eu componho as descrições), one-shot agora; botão UI na tela Personas depois (após B-02).

## Elenco (page → nome → arquétipo) — persona_code P01..P11
P01 Mateo (rancheiro), P02 Lorenzo (magnata), P03 Bruno (capitão naval), P04 Daniel (médico),
P05 Thiago (vinhateiro), P06 Otávio (escritor/poeta), P07 Rafael (bombeiro), P08 Emilio (chef),
P09 Andrés (músico), P10 Joaquín (carpinteiro), P11 Víctor (arquiteto).

## Execução
- Script `deploy/personas-seed/seed-personas.mjs` (fetch nativo, idempotente por persona_code):
  1. auth superuser; 2. cria as 11 personas (owner=alex, status active, campos visuais detalhados);
  3. reatribui cada página ao novo persona_id; 4. desativa (status inactive) as 10 do Weuker (sem deletar).
- DRY_RUN=1 primeiro; depois run real na druska (senha em ~/.secrets).

## Verificação
- GET personas → 11 ativas próprias + 10 inativas do Weuker; cada page.persona_id aponta pra nova.
- Idempotência: 2ª execução não duplica.

## Fora de escopo
Botão "Gerar com IA" na tela Personas + /api/generate-personas (item seguinte). B-02 scenarios.
