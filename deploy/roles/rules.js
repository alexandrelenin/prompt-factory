// Single source of truth for Phase 5 rule matrix.
// The RULES constant is imported by apply-rules.js and mirrored verbatim in 1700000004_api_rules.js.
// Any edit here MUST be replicated in the migration file.

export const OWNED_COLLECTIONS = ['pages', 'personas', 'technical_specs', 'generated_prompts']

export const CATALOG_COLLECTIONS = ['scenarios', 'outfits', 'speeches', 'competitor_refs', 'posting_slots']

export const RULES = {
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
  posting_slots: {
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
}
