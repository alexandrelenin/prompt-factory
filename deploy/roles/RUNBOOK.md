# RUNBOOK — Gestão de Funcionários no Prompt Factory

Operações do dia a dia: criar funcionário, entregar senha, desativar acesso, resetar senha.

---

## 1. Criar um novo funcionário

**URL do admin:** `https://prompt-factory-pb.readclarito.com/_/` (prod, Contabo)

1. Acesse `/_/` e faça login como superuser.
2. No menu lateral, clique em **Collections** → **users**.
3. Clique em **+ New record**.
4. Preencha os campos:
   | Campo | Valor |
   |-------|-------|
   | `email` | E-mail de trabalho do funcionário |
   | `name` | Nome completo |
   | `role` | `funcionario` |
   | `active` | `true` (checked) |
   | `password` | Senha temporária (mínimo 10 caracteres) |
   | `passwordConfirm` | Mesma senha |
5. Clique em **Save**.

> **Nota:** O funcionário **não** é obrigado a trocar a senha no primeiro login (o fluxo de troca forçada está adiado). Alex deve resetar manualmente se necessário (ver Seção 4).

---

## 2. Entrega de senha (password handoff)

Após criar o registro:

1. Defina uma senha temporária forte na tela de criação/edição em `/_/`.
2. Comunique a senha via canal seguro:
   - **WhatsApp** (mensagem criptografada de ponta a ponta), ou
   - **1Password** (shared item com acesso temporário).
3. Oriente o funcionário a acessar o app em:
   **`https://prompt-factory.readclarito.com/prompt-factory/login`**
4. Ao fazer login, o funcionário verá apenas as telas de workflow:
   - Dashboard
   - Prompt Generator
   - Bulk Generator
   - Prompts History
   - Production Queue
   - Production Calendar

> As telas de gerenciamento de catálogo (Pages, Personas, Scenarios, Speeches, Outfits, Technical Specs) são visíveis apenas para `role = admin`.

> Se o acesso precisar ser revogado: veja a Seção 3 — **não delete o registro de usuário**.

---

## 3. Desativar funcionário

Para revogar o acesso **sem apagar o histórico**:

1. Acesse `/_/` → **Collections** → **users**.
2. Localize o registro do funcionário.
3. Clique em **Edit**.
4. Defina `active` = `false` (unchecked).
5. Clique em **Save**.

O funcionário perde o acesso na **próxima chamada à API** (sem necessidade de forçar logout imediato).

Para **reativar**, repita os passos acima e defina `active = true`.

> O registro é preservado para trilha de auditoria. Não use Delete a não ser que precise remover os dados permanentemente.

---

## 4. Resetar senha

Para trocar a senha de um funcionário (ex: acesso comprometido ou onboarding de novo funcionário):

1. Acesse `/_/` → **Collections** → **users**.
2. Localize o registro do funcionário.
3. Clique em **Edit**.
4. Preencha os campos:
   - `password` — nova senha (mínimo 10 caracteres)
   - `passwordConfirm` — mesma senha
5. Clique em **Save**.
6. Comunique a nova senha via canal seguro (ver Seção 2).
