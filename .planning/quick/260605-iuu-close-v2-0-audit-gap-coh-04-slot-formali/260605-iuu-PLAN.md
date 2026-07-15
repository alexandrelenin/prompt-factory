---
phase: quick-260605-iuu
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - deploy/pocketbase/pb_migrations/1700000008_backfill_slot_formality.js   # repo prompt-factory-db
  - /home/alex/projects/prompt-factory/src/pages/Slots.jsx                  # repo prompt-factory
  - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx          # repo prompt-factory
autonomous: true
requirements: [COH-04]
must_haves:
  truths:
    - "Todos os 5 slots de prod têm formality não-vazio após apply da migration"
    - "BulkGenerator mapeia formality='' como null (string vazia não vaza para o engine)"
    - "promptEngine.js:if(formality) dispara para os 5 slots (08:00→casual, 20:00→formal etc.)"
    - "Slots.jsx exibe formality atual no card e permite editar via select no modal"
  artifacts:
    - path: "deploy/pocketbase/pb_migrations/1700000008_backfill_slot_formality.js"
      provides: "Migration idempotente que escreve formality nos 5 slots se vazio"
    - path: "src/pages/Slots.jsx"
      provides: "Campo formality no emptyForm + select no modal + display no card + populate no handleEdit"
    - path: "src/pages/BulkGenerator.jsx"
      provides: "Coerce formality: s.formality || null ('' vira null)"
  key_links:
    - from: "posting_slots.formality (PB prod)"
      to: "promptEngine.js:443 if(formality)"
      via: "BulkGenerator.jsx:66 .map → generateSlotPrompt"
      pattern: "formality.*casual|smart-casual|formal"
---

<objective>
Fechar o gap COH-04 do audit v2.0: slot filters outfit by formality está MORTO em produção
apesar do engine estar correto. O problema é que o data path do lado do slot nunca foi construído:
a seed nunca escreveu `formality`, e o CRUD de Slots.jsx não tem campo formality.

Entregáveis:
1. Migration idempotente que escreve formality nos 5 slots prod (apenas se vazio)
2. Slots.jsx atualizado com select de formality (emptyForm, modal, handleEdit, card display)
3. BulkGenerator.jsx: `s.formality ?? null` → `s.formality || null` (coerce '' → null)
4. Apply da migration em prod via docker + deploy do frontend via git push

Purpose: COH-04 é o único req não satisfeito do milestone v2.0. Com outfit dress_code 100%
populado (Phase 15), a única ausência é o valor de formality nos slots. Após este fix o
engine outfit-by-formality dispara de verdade em prod.

Output: migration commitada em prompt-factory-db; Slots.jsx + BulkGenerator.jsx commitados e
deployados em prompt-factory.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
</execution_context>

<context>
@/home/alex/projects/prompt-factory-db/.planning/STATE.md
@/home/alex/projects/prompt-factory-db/.planning/v2.0-MILESTONE-AUDIT.md

# Referência de padrão JSVM migration (repo prompt-factory-db):
# deploy/pocketbase/pb_migrations/1700000007_seed_posting_slots.js
# - Padrão: MID const, findRecordsByFilter com DOUBLE-QUOTED filter, console.log por slot
# - app.save(rec) funciona confirmado em prod (coollabsio/pocketbase:0.38.2)
# - rec.set("campo", valor) para cada campo
#
# BulkGenerator.jsx:66 atual:
#   .map(s => ({ ..., formality: s.formality ?? null, ... }))
# ?? não coerce '' (string vazia não é nullish) → engine recebe '' → if(formality) = falsy mas o
# valor já passou. Fix: || null para coerce '' → null explicitamente.
#
# Slots.jsx emptyForm atual (linha 10):
#   { horario, label, intensities, emotion_categories, status }  ← sem formality
# Modal: linhas 156-201; handleEdit: linhas 66-72; save payload: linhas 47-53
</context>

<tasks>

<task type="auto">
  <name>Task 1: Migration idempotente backfill_slot_formality (repo prompt-factory-db)</name>
  <files>deploy/pocketbase/pb_migrations/1700000008_backfill_slot_formality.js</files>
  <action>
Criar a migration JSVM em deploy/pocketbase/pb_migrations/1700000008_backfill_slot_formality.js.

Seguir EXATAMENTE o padrão de 1700000007 (MID const, DOUBLE-QUOTED filter, console.log por slot, up + down).

Mapeamento locked (D-COH-04):
- "08:00" → "casual"
- "11:30" → "casual"
- "14:00" → "smart-casual"
- "16:30" → "smart-casual"
- "20:00" → "formal"

Lógica do up:
- Para cada entrada do mapeamento, findRecordsByFilter com horario = "HH:MM"
- Se não encontrar o slot: console.log de aviso e skip (slot pode não existir)
- Se encontrar: checar se rec.get("formality") já é não-vazio. Se já tiver valor: console.log skip (idempotência — nunca sobrescreve edição manual do Alex)
- Só se vazio: rec.set("formality", valor) + app.save(rec) + console.log

Lógica do down:
- Para cada horário, findRecordsByFilter; se formality atual = valor que esta migration escreveria → limpar (rec.set("formality", "") + app.save). Se já foi editado para outro valor, não tocar.

Depois de escrever o arquivo:
- Aplicar em prod via: ssh alex@druska "docker exec \$(docker ps --filter name=pocketbase -q | head -1) /app/pocketbase migrate up --dir /app/pb_data/migrations"
  (NOTA: o coollabsio/pocketbase serve de /app/pb_data; verificar o path das migrations no container antes. Alternativa: docker cp do arquivo para o container e usar o comando de migrate)

ATENÇÃO — o path correto das migrations no container coollabsio/pocketbase é diferente do repo local.
Verificar via: ssh alex@druska "docker exec \$(docker ps --filter name=pocketbase -q | head -1) ls /app/pb_data/migrations/" para confirmar onde as migrations existentes estão.
Depois: docker cp do novo arquivo para o container no mesmo diretório + migrate up.

Commit NESTE repo (prompt-factory-db) com mensagem:
"feat(coh-04): backfill formality on 5 prod slots — closes audit gap COH-04"
  </action>
  <verify>
    <automated>
Após apply, verificar via API PB prod que os 5 slots têm formality não-vazio:

python3 -c "
import urllib.request, json
req = urllib.request.Request(
  'https://pb.institutosintonia.com.br/api/collections/posting_slots/records?perPage=50',
  headers={'User-Agent': 'Mozilla/5.0'}
)
data = json.loads(urllib.request.urlopen(req).read())
items = data.get('items', [])
for s in items:
  print(s.get('horario'), repr(s.get('formality', '')))
missing = [s for s in items if not s.get('formality')]
print('MISSING formality:', len(missing))
"

Esperado: 0 slots com formality vazio. Os 5 ativos devem mostrar casual/casual/smart-casual/smart-casual/formal.
    </automated>
  </verify>
  <done>Todos os 5 slots em prod têm campo formality preenchido com o valor locked. Migration commitada em prompt-factory-db.</done>
</task>

<task type="auto">
  <name>Task 2: Slots.jsx + BulkGenerator.jsx — formality no CRUD e coerce (repo prompt-factory)</name>
  <files>
    /home/alex/projects/prompt-factory/src/pages/Slots.jsx,
    /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
  </files>
  <action>
Trabalhar no repo /home/alex/projects/prompt-factory.

--- BulkGenerator.jsx linha 66 ---
Trocar:
  formality: s.formality ?? null
Por:
  formality: s.formality || null

Isso coerce string vazia '' para null. Quando formality tiver valor real (ex: "casual"), || não
muda nada (truthy). Quando vier '' (slot sem formality), vira null e o engine `if(formality)`
retorna falsy corretamente → graceful degrade.

--- Slots.jsx ---

1. emptyForm (linha 10): adicionar `formality: ''` ao objeto.

2. handleEdit (linhas 66-72): adicionar linha:
   formality: slot.formality ?? '',

3. payload em save() (linhas 47-53): adicionar linha:
   formality: form.formality,
   (string direta — PocketBase armazena como text field, sem split/parse)

4. Modal (após o campo "Categorias de emoção", antes do fechamento do div.space-y-3):
   Adicionar um novo campo select:

   <div>
     <label className="label">Formalidade (filtro de roupa)</label>
     <select
       className="select-field"
       value={form.formality}
       onChange={e => setForm({ ...form, formality: e.target.value })}
     >
       <option value="">— (sem filtro)</option>
       <option value="casual">casual</option>
       <option value="smart-casual">smart-casual</option>
       <option value="formal">formal</option>
       <option value="black-tie">black-tie</option>
     </select>
   </div>

5. Card de slot (exibição — após o bloco de emotion_categories badges, antes do div flex gap-2):
   Adicionar exibição da formality quando presente:

   {slot.formality && (
     <p className="text-xs text-gray-400 mb-1">
       Formalidade: <span className="text-brand-accent font-mono">{slot.formality}</span>
     </p>
   )}

Commit no repo prompt-factory com mensagem:
"feat(coh-04): add formality select to Slots CRUD + coerce '' to null in BulkGenerator"

Push para origin alexandrelenin (main):
  cd /home/alex/projects/prompt-factory && git push alexandrelenin main

Aguardar Coolify deploy (tipicamente 1-2 min após push). Monitorar se necessário:
  ssh alex@druska "docker logs -f \$(docker ps --filter name=prompt-factory -q | head -1)" (Ctrl+C após ver build success)
  </action>
  <verify>
    <automated>
Verificar que o push chegou:
  cd /home/alex/projects/prompt-factory && git log --oneline -3

Verificar que o commit inclui os dois arquivos:
  cd /home/alex/projects/prompt-factory && git show --name-only HEAD | grep -E "Slots|BulkGenerator"

Verificar que o coerce foi aplicado:
  cd /home/alex/projects/prompt-factory && grep -n "formality" src/pages/BulkGenerator.jsx
  (deve mostrar: formality: s.formality || null)

Verificar que emptyForm tem formality:
  cd /home/alex/projects/prompt-factory && grep -n "formality" src/pages/Slots.jsx
  (deve aparecer em: emptyForm, handleEdit, payload, modal select, card display — mínimo 5 ocorrências)
    </automated>
  </verify>
  <done>BulkGenerator.jsx usa || null; Slots.jsx tem formality em emptyForm/handleEdit/payload/modal/card; commit pushado para alexandrelenin/main.</done>
</task>

<task type="checkpoint:human-verify" gate="blocking">
  <what-built>
Migration aplicada em prod (5 slots com formality). Frontend deployado pelo Coolify.
BulkGenerator agora passa formality real (não '') para o engine.
  </what-built>
  <how-to-verify>
1. Acesse https://prompt-factory.institutosintonia.com.br/slots
   - Cada card de slot deve mostrar "Formalidade: casual" ou "smart-casual" ou "formal"
   - Clique "Editar" em qualquer slot — o select "Formalidade" deve aparecer com o valor correto pré-selecionado

2. Acesse a tela de geração bulk (BulkGenerator) e gere um dia de prompts.
   - No output gerado, verificar se prompts dos slots 08:00/11:30 tendem a roupas casual,
     16:30 e 20:00 tendem a roupas smart-casual/formal (não é determinístico, mas a roupa
     não deve ser aleatória como antes)

3. Verificar que audit COH-04 está fechado:
   - o campo formality aparece nos slots via API:
     curl -s -H "User-Agent: Mozilla/5.0" "https://pb.institutosintonia.com.br/api/collections/posting_slots/records" | python3 -c "import sys,json; [print(r['horario'], r.get('formality')) for r in json.load(sys.stdin)['items']]"
  </how-to-verify>
  <resume-signal>Digite "aprovado" se os slots mostram formality e o select funciona no modal, ou descreva o problema.</resume-signal>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Descrição |
|----------|-----------|
| Admin UI → PocketBase API | Apenas usuários autenticados com role=admin podem editar slots |

## STRIDE Threat Register

| Threat ID | Category | Component | Disposition | Mitigation |
|-----------|----------|-----------|-------------|------------|
| T-iuu-01 | Tampering | posting_slots.formality | accept | Campo text editável apenas por admin (API rule existente em posting_slots). Valor inválido (ex: "praia") simplesmente não casa com nenhum dress_code → graceful degrade (engine skips block). |
| T-iuu-02 | Tampering | Migration backfill | accept | Guarda idempotente: só escreve se vazio → não sobrescreve edição manual. Down-path só apaga se for o valor que esta migration escreveu. |
</threat_model>

<verification>
- [ ] python3 API check: 0 slots com formality vazio em prod
- [ ] git log prompt-factory: commit feat(coh-04) presente
- [ ] grep BulkGenerator.jsx: `formality: s.formality || null`
- [ ] grep Slots.jsx: formality em >=5 locais (emptyForm, handleEdit, payload, select, card)
- [ ] Slots UI: card mostra badge de formalidade; modal tem select com 5 opções
</verification>

<success_criteria>
COH-04 satisfeito: slot.formality não-vazio chega ao promptEngine.js:443 if(formality) como
string truthy → bloco de outfit-by-formality dispara em prod. Audit v2.0: 25/25 requirements
satisfied.
</success_criteria>

<output>
Quick task — não gera SUMMARY.md formal. Registrar no STATE.md em Quick Tasks Completed:
| 260605-iuu | Close audit gap COH-04 — slot formality backfill + Slots.jsx CRUD | 2026-06-05 | [commit] | [260605-iuu-close-v2-0-audit-gap-coh-04-slot-formali] |
</output>
