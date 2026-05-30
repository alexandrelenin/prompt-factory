---
type: quick
slug: personas-proprias-b01
created: 2026-05-30
status: complete
target_repo: prompt-factory-db (script) + dados em prod PB
commit: (preenchido no commit)
files_modified:
  - deploy/personas-seed/seed-personas.mjs (novo)
---

# Quick (B-01): Personas próprias — concluído

## Descoberta
As 11 páginas usavam TODAS a mesma persona (Ethan Sterling). As outras 9 do Weuker existiam no
banco mas nenhuma página as usava. A análise dos competitor_refs (transcriptions) mostrou que o
concorrente usa vários ARQUÉTIPOS de silver-fox (capitão, médico, magnata), não 1 personagem.

## O que foi feito (one-shot, prod PB)
- Criadas **11 personas próprias** (1 por página), silver-fox românticas originais, arquétipos e
  aparências variados, só primeiro nome, persona_code P01..P11, owner=Alex, descrições visuais
  detalhadas (appearance/hair/beard/eyes/body/skin_texture + emotional_energy/voice_style/
  personality_rules/negative_rules), idades 46–57, nacionalidades variadas.
  - P01 Mateo (rancheiro), P02 Lorenzo (magnata), P03 Bruno (capitão), P04 Daniel (médico),
    P05 Thiago (vinhateiro), P06 Otávio (escritor), P07 Rafael (bombeiro), P08 Emilio (chef),
    P09 Andrés (músico), P10 Joaquín (carpinteiro), P11 Víctor (arquiteto).
- Cada uma das **11 páginas reatribuída** à sua nova persona (1:1).
- As **10 personas do Weuker desativadas** (status inactive) — sem deletar (preserva 664 prompts).
- Script idempotente por persona_code: `deploy/personas-seed/seed-personas.mjs`.

## Verificação (prod)
- 11 personas ativas próprias (P01..P11) + 10 inativas (Weuker). ✅
- Todas as 11 páginas → persona própria [active]. ✅
- Idempotência: 2ª execução → criadas=0, já-existiam=11. ✅
- Dry-run validado antes do run real.

## Pendente / próximo
- Validação visual no app (Alex): tela Personas mostra as 11 novas; Bulk Generator gera com elas.
- Item seguinte: botão "Gerar com IA" na tela Personas + endpoint /api/generate-personas (mecanismo
  "os dois"); depois B-02 (Scenarios com IA + /api/generate-scenarios).
- Nota: os 160 scenarios e 597 speeches ainda são herdados do Weuker — tratados em B-02 e/ou fase própria.
