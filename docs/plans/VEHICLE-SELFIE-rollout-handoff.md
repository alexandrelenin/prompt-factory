# Vehicle Selfie + companion_role na UI e no gerador — rollout staging e PROD

**Data:** 2026-08-18 · **Ambientes:** staging (druska) e produção (Contabo), ambos concluídos.
Aprovação do Alex item a item; três pendências fechadas numa fatia.

---

## 1. O que entrou

| # | Entrega | Efeito medido |
|---|---|---|
| 1 | Spec **`Vehicle Selfie`** (migration `1700000020`) | As cenas de veículo deixam de cair na `Standard Veo3 Selfie`. Em prod: **148 de 3.000 sorteios** agora recebem a spec própria |
| 2 | `companion_role` na UI (`Scenarios.jsx`, `TechnicalSpecs.jsx`) | Cenário de mãe criado pela tela deixa de nascer sem papel (o que o motor lia como filha) |
| 3 | `companion_role` no gerador por IA (migration `1700000021`) | Prompt de cenários: prod 4346 → 4978 chars, staging **2616 → 4978** |

### A inversão deliberada da condição da PF-2

`vehicle` entrou em `SELFIE_CAMERA_TYPES`. Isso reverte a premissa que a PF-2 deixou escrita — e é
o que mantém as **26 descrições com linguagem de selfie válidas, sem reescrever nenhuma**.

O raciocínio: o valor do formato é a intimidade (homem falando perto da câmera). POV externo
jogaria isso fora e exigiria reescrever 26 textos. A spec assume o selfie e resolve o problema real
do Veo dentro de um carro — justificar por que a mão dele não segura o telefone — com a doutrina de
**mão ancorada** (volante, manche, câmbio, apoio de braço), que é o movimento que o Weuker adotou
em 15/08. O Weuker **não tem** modelo de veículo para copiar: o app dele é cópia congelada de
02/07 com `generated_prompts: []`; o que era transferível era a doutrina, não um formato.

A guarda segue inteira para `walk` e `dialogue`, que são de fato câmera externa. Se algum dia a
spec virar POV externo de verdade, tire `vehicle` de `SELFIE_CAMERA_TYPES` **antes** de ativar a
spec nova — está documentado no próprio módulo.

---

## 2. 🚫 Fim do passo manual de prompt (decisão do Alex, 18/08)

O prompt que vale em runtime mora em `ai_prompts`, e mudar doutrina exigia editar a constante
`SCENARIOS_FACTORY` **e lembrar** de rodar `scripts/patch-ai-prompt-scenarios.py` em cada ambiente.
Quem esquecia deployava sem efeito nenhum, em silêncio — mordeu na PF-1, na PF-3B e de novo na
manhã de 18/08.

**A prova de que o problema era real:** o staging estava com o prompt do **seed original de 2026**
(2.616 chars). A sincronização manual nunca tinha sido feita ali e ninguém sabia. A migration
resolveu no boot, sozinha.

Agora: doutrina viaja por migration (no git, revisada no diff, aplicada no boot). A constante virou
o que o nome diz — socorro para banco virgem ou PocketBase fora do ar. `aiPromptSync.test.js`
reprova se as duas divergirem. `patch-ai-prompt-scenarios.py` ficou como ferramenta de emergência,
com aviso no topo.

**A edição da tela é soberana:** `content == default_content` significa que ninguém customizou → o
código é o dono e a migration atualiza os dois. Se diferem, o operador editou em `/ai-prompts` → a
migration atualiza só o `default_content` e avisa alto. Validado nos dois sentidos (up e down) num
PocketBase local: o texto do operador sobreviveu intacto.

---

## 3. Prova, por ambiente

| | staging | produção |
|---|---|---|
| Deploy do app | webhook, **1** deploy (`98f2256e`) | API (`v13c2r9r12r11sbf3yuv1a2c`), `98f2256e` |
| Bundle servido | contém "Papel do acompanhante" e "Veículo (selfie de mão ancorada)" | idem (`index-DNELmJVo.js`) |
| Migrations 20 + 21 | sha256 conferido, `applied` | sha256 conferido, `applied` |
| Backup prévio do PB | — | `pre-vehicle-selfie-20260818.zip` |
| `pf2-guard-vehicle-spec.mjs` | **exit 0** — não-selfie ativas: `dialogue, walk` | **exit 0** — idem |
| `prova-companion-role.mjs` (3.000 sorteios) | 0 cruzamentos, 0 vazamentos | 0 cruzamentos, 0 vazamentos |
| `vehicle → spec` | `Vehicle Selfie` (60) | `Vehicle Selfie` (148) |

Suíte local: **16/16**. Os dois testes novos (`enumSingleSource`, `aiPromptSync`) nasceram vermelhos
e foram provados vermelhos de propósito antes de aceitar o verde — o `aiPromptSync` inclusive
mutando a constante para ver o diagnóstico de linha divergente.

---

## 4. Enums: uma fonte, com guarda

A UI passou a **importar** `VALID_SCENARIO_TYPES`, `VALID_SPEAKERS` e `VALID_COMPANION_ROLES` de
`src/lib/vehicleSpecGuard.js`. O `api/server.js` mantém cópia por necessidade — o stage 2 do
Dockerfile não copia `src/lib` para o container, e um import estático derrubaria a API no boot em
produção. `enumSingleSource.test.js` reprova se as cópias divergirem, que era o desvio D1 da PF-3B.

---

## 5. O que continua pendente

| # | Pendência | Nota |
|---|---|---|
| 1 | **Amostras de vídeo** | O Alex validará durante a execução dos lotes, checando a qualidade dos vídeos gerados. Inclui o caso das duas mãos, o `FAM-MUS-02` e agora **a mão ancorada dentro do veículo**, que é doutrina nova e não tem amostra nenhuma |
| 2 | Mão ancorada como doutrina **global** | Hoje só existe na `Vehicle Selfie`. Se render, é candidata à `Standard Veo3 Selfie`, que é ~78% do volume. Decisão de produto, com as amostras na mão |
| 3 | Falas de IA fora do caminho companion | Decisão v1 da PF-3, inalterada |

---

## 6. Como reverter

- **Spec de veículo:** `migrate down 1` na `1700000020` — inativa a spec (nunca apaga) e as cenas
  voltam a cair na `Standard Veo3 Selfie`. **Tire `vehicle` de `SELFIE_CAMERA_TYPES` no mesmo
  passo**, senão a guarda deixa de proteger um formato que voltou a ser fallback.
- **Prompt do gerador:** `migrate down 1` na `1700000021` — restaura a doutrina anterior (4346
  chars) sob a mesma regra que respeita edição de tela.
- **Código:** deploy do commit `176c009` pela API do Coolify.
- **Banco inteiro:** `pre-vehicle-selfie-20260818.zip` pelo admin UI do PocketBase.
