/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000022_api_keys.js
/*
 * Chaves da API v1 de leitura (plano 011). Só o sha256 da chave é gravado; a chave
 * aparece uma vez na tela /api-keys. Tudo só admin (o servidor lê com o usuário de serviço).
 * GOTCHA: em collection NOVA, campos como objetos planos (ver 1700000006).
 */
const MID = "1700000022_api_keys";
const ADMIN = '@request.auth.active = true && @request.auth.role = "admin"';

migrate((app) => {
  const col = new Collection({
    type: "base",
    name: "api_keys",
    listRule: ADMIN, viewRule: ADMIN, createRule: ADMIN, updateRule: ADMIN, deleteRule: ADMIN,
    fields: [
      { name: "name",         type: "text", required: true, max: 64 },
      { name: "key_hash",     type: "text", required: true, max: 64 },
      { name: "key_prefix",   type: "text", max: 16 },
      { name: "last_used_at", type: "date" },
      { name: "created",      type: "autodate", onCreate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX `idx_api_keys_hash` ON `api_keys` (`key_hash`)"],
  });
  app.save(col);
  console.log(`[migration ${MID}] api_keys criada`);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("api_keys"));
  console.log(`[migration ${MID}] api_keys removida`);
});
