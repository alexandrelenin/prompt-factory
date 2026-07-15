/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000004_api_rules.js
/*
 * 1700000004_api_rules.js — hardened role×owner×active rule matrix (Phase 5)
 *
 * Project:   prompt-factory-db
 * Date:      2026-06-01
 * PB target: 0.38.x (JSVM migrate API)
 *
 * Implements D-01..D-07: full 5-rule matrix for 9 collections.
 * Closes T-05-01 (owner forge), T-05-02 (owner reassign), T-05-03 (catalog leak),
 * T-05-04 (cross-user data leak), T-05-05 (public signup), T-05-06 (inactive bypass),
 * T-05-07 (role self-elevation).
 *
 * Source of truth: deploy/roles/rules.js
 * Mirror of deploy/roles/rules.js — keep in sync. Per D-11, do NOT edit one without
 * editing the other.
 */

const MID = "1700000004_api_rules";

migrate((app) => {
  console.log(`[migration ${MID}] applying role×owner×active rule matrix`);

  // Mirror of deploy/roles/rules.js — keep in sync. Per D-11, do NOT edit one without editing the other.
  const RULES = {
    // Owned collections: D-01, D-02, D-03, D-04
    pages: {
      listRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      viewRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      createRule: '@request.auth.active = true && @request.body.owner = @request.auth.id',
      updateRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id) && @request.body.owner:isset = false',
      deleteRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
    },
    personas: {
      listRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      viewRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      createRule: '@request.auth.active = true && @request.body.owner = @request.auth.id',
      updateRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id) && @request.body.owner:isset = false',
      deleteRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
    },
    technical_specs: {
      listRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      viewRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      createRule: '@request.auth.active = true && @request.body.owner = @request.auth.id',
      updateRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id) && @request.body.owner:isset = false',
      deleteRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
    },
    generated_prompts: {
      listRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      viewRule:   '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
      createRule: '@request.auth.active = true && @request.body.owner = @request.auth.id',
      updateRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id) && @request.body.owner:isset = false',
      deleteRule: '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)',
    },

    // Shared catalog: D-05, D-06 — NO owner filter on list/view (T-10-16 guard)
    scenarios: {
      listRule:   '@request.auth.active = true',
      viewRule:   '@request.auth.active = true',
      createRule: '@request.auth.active = true && @request.auth.role = "admin"',
      updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
      deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
    },
    outfits: {
      listRule:   '@request.auth.active = true',
      viewRule:   '@request.auth.active = true',
      createRule: '@request.auth.active = true && @request.auth.role = "admin"',
      updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
      deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
    },
    speeches: {
      listRule:   '@request.auth.active = true',
      viewRule:   '@request.auth.active = true',
      createRule: '@request.auth.active = true && @request.auth.role = "admin"',
      updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
      deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
    },
    competitor_refs: {
      listRule:   '@request.auth.active = true',
      viewRule:   '@request.auth.active = true',
      createRule: '@request.auth.active = true && @request.auth.role = "admin"',
      updateRule: '@request.auth.active = true && @request.auth.role = "admin"',
      deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
    },

    // users: D-07
    users: {
      listRule:   '@request.auth.active = true && @request.auth.role = "admin"',
      viewRule:   '@request.auth.active = true && (@request.auth.role = "admin" || id = @request.auth.id)',
      createRule: '@request.auth.active = true && @request.auth.role = "admin"',
      updateRule: '@request.auth.active = true && (@request.auth.role = "admin" || (id = @request.auth.id && @request.body.role:isset = false && @request.body.active:isset = false))',
      deleteRule: '@request.auth.active = true && @request.auth.role = "admin"',
    },
  };

  for (const [name, r] of Object.entries(RULES)) {
    const col = app.findCollectionByNameOrId(name);
    col.listRule   = r.listRule   ?? null;
    col.viewRule   = r.viewRule   ?? null;
    col.createRule = r.createRule ?? null;
    col.updateRule = r.updateRule ?? null;
    col.deleteRule = r.deleteRule ?? null;
    app.save(col);
    console.log(`[migration ${MID}] rules applied to ${name}`);
  }

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting — restoring permissive Phase-3 rules`);

  // Down: restore permissive Phase-3 state (@request.auth.id != "" on all collections)
  const PERMISSIVE = '@request.auth.id != ""';
  const names = [
    'pages', 'personas', 'technical_specs', 'generated_prompts',
    'scenarios', 'outfits', 'speeches', 'competitor_refs', 'users',
  ];

  for (const name of names) {
    const col = app.findCollectionByNameOrId(name);
    col.listRule   = PERMISSIVE;
    col.viewRule   = PERMISSIVE;
    col.createRule = PERMISSIVE;
    col.updateRule = PERMISSIVE;
    col.deleteRule = PERMISSIVE;
    app.save(col);
    console.log(`[migration ${MID}] reverted ${name} to permissive`);
  }

  console.log(`[migration ${MID}] revert complete`);
});
