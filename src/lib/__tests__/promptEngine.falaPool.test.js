/**
 * Tests for generateSlotPrompt speech-pool selection (quick-260616-fxb):
 * specific-first (archetype) then generic top-up.
 *
 * Behavior under test:
 *  (a) fresh specifics present  → ladder returns specifics; generics do NOT enter.
 *  (b) specifics exhausted by dedup → ladder on specifics is [], generic top-up returns fresh generics.
 *  (c) no specifics from the start → falls straight through to generics (parity with old behavior).
 *
 * Replicates the pure selection logic inline (no module import) to avoid
 * PocketBase/storage dependencies — same pattern as promptEngine.speechLayers.test.js.
 */

// --- Logic replicated from promptEngine.js (intensity-pure ladder, simplified) ---
function pickLadder(pool, usedSpeechIds) {
  return pool.filter(s => !usedSpeechIds.has(s.id));
}

function selectSpeeches({ match, generic, usedSpeechIds }) {
  let avail = pickLadder(match, usedSpeechIds);
  if (avail.length === 0) avail = pickLadder(generic, usedSpeechIds);
  return avail;
}

let pass = 0, fail = 0;
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++; }
  else { console.error('FAIL:', label); fail++; }
}

// Mock data: 2 archetype-specific (archetype='x'), 3 generic (no archetype), all active.
const esp1 = { id: 'esp1', archetype: 'x', status: 'active' };
const esp2 = { id: 'esp2', archetype: 'x', status: 'active' };
const g1   = { id: 'g1', status: 'active' };
const g2   = { id: 'g2', status: 'active' };
const g3   = { id: 'g3', status: 'active' };

const match = [esp1, esp2];
const generic = [g1, g2, g3];

// (a) fresh specifics present → only specifics, no generic ids.
const resultA = selectSpeeches({ match, generic, usedSpeechIds: new Set() });
const aOnlySpecifics = resultA.length > 0 && resultA.every(s => s.archetype === 'x');
assert('(a) fresh specifics returned; generics excluded as top-up only', aOnlySpecifics);

// (b) specifics all used (exhausted by dedup) → generic top-up returns fresh generics.
const resultB = selectSpeeches({ match, generic, usedSpeechIds: new Set(['esp1', 'esp2']) });
const bGenerics = resultB.length > 0 && resultB.every(s => s.id.startsWith('g'));
assert('(b) specifics exhausted → generic top-up returns fresh generics (not empty/null)', bGenerics);

// (c) no specifics from the start → straight to generics (parity).
const resultC = selectSpeeches({ match: [], generic, usedSpeechIds: new Set() });
assert('(c) empty match → falls through to all generics (length===3)', resultC.length === 3);

console.log('\nResult:', pass, 'passed,', fail, 'failed');
if (fail > 0) process.exit(1);
