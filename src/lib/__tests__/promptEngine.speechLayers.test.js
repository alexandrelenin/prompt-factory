/**
 * Tests for generateSlotPrompt speech layer logic:
 * - Layer 0: AI session speeches (aiSessionSpeechIds)
 * - Repeat layer: allowRepeat fallback with use_count + last_used_at sort
 *
 * These tests replicate the pure selection logic inline (no module import)
 * to avoid PocketBase/storage dependencies.
 */

// --- Helpers replicated from promptEngine.js implementation ---
const dateOrMin = s => s.last_used_at ? new Date(s.last_used_at).getTime() : 0;

function selectSpeechLayer({ poolSpeeches, aiSessionSpeechIds, usedSpeechIds, allowRepeat, slotEmotions = [] }) {
  // Layer 0: AI session speeches
  let available = [];
  const aiPool = poolSpeeches.filter(s => aiSessionSpeechIds.has(s.id) && !usedSpeechIds.has(s.id));
  const aiFiltered = slotEmotions.length > 0
    ? aiPool.filter(s => slotEmotions.includes(s.emotion_category))
    : aiPool;
  if (aiFiltered.length > 0) {
    available = aiFiltered;
  } else {
    // Normal ladder (simplified for test)
    available = poolSpeeches.filter(s => !usedSpeechIds.has(s.id));
    if (available.length === 0 && allowRepeat) {
      // Repeat layer
      available = poolSpeeches
        .filter(s => usedSpeechIds.has(s.id))
        .sort((a, b) => (a.use_count - b.use_count) || (dateOrMin(a) - dateOrMin(b)));
    }
  }
  return available;
}

let pass = 0, fail = 0;
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++; }
  else { console.error('FAIL:', label); fail++; }
}

// Mock data
const speechIA    = { id: 'ai-1', use_count: 0, last_used_at: '', emotion_category: 'happy' };
const speechNova  = { id: 'new-1', use_count: 0, last_used_at: '', emotion_category: 'happy' };
const speechUsada = { id: 'used-1', use_count: 3, last_used_at: '2026-01-01T00:00:00Z', emotion_category: 'happy' };
const speechUsada2 = { id: 'used-2', use_count: 1, last_used_at: '', emotion_category: 'happy' };

// Test (a): AI speech in aiSessionSpeechIds is returned before others
const resultA = selectSpeechLayer({
  poolSpeeches: [speechNova, speechIA],
  aiSessionSpeechIds: new Set(['ai-1']),
  usedSpeechIds: new Set(),
  allowRepeat: false,
});
assert('(a) AI layer returns AI speech before others', resultA.length > 0 && resultA[0].id === 'ai-1');

// Test (b): allowRepeat=true + exhausted unique pool returns used speech
const resultB = selectSpeechLayer({
  poolSpeeches: [speechUsada, speechUsada2],
  aiSessionSpeechIds: new Set(),
  usedSpeechIds: new Set(['used-1', 'used-2']),
  allowRepeat: true,
});
assert('(b) allowRepeat=true returns used speech when unique pool is empty', resultB.length > 0 && resultB[0].use_count > 0);

// Test (c): sort of repeat layer treats empty last_used_at as 0 (no NaN)
const speechEmpate1 = { id: 'e1', use_count: 1, last_used_at: '2026-06-01T00:00:00Z', emotion_category: 'happy' };
const speechEmpate2 = { id: 'e2', use_count: 1, last_used_at: '', emotion_category: 'happy' };
const resultC = selectSpeechLayer({
  poolSpeeches: [speechEmpate1, speechEmpate2],
  aiSessionSpeechIds: new Set(),
  usedSpeechIds: new Set(['e1', 'e2']),
  allowRepeat: true,
});
const sortedIds = resultC.map(s => s.id);
const e2BeforeE1 = sortedIds.indexOf('e2') < sortedIds.indexOf('e1');
const noNaN = resultC.every(s => !isNaN(dateOrMin(s)));
assert('(c) empty last_used_at produces value 0 (no NaN) and sorts before real date', e2BeforeE1 && noNaN);

// Test (d): allowRepeat=false — used speech must NEVER be returned even when only used ones match
const resultD = selectSpeechLayer({
  poolSpeeches: [speechUsada, speechUsada2],
  aiSessionSpeechIds: new Set(),
  usedSpeechIds: new Set(['used-1', 'used-2']),
  allowRepeat: false,
});
assert('(d) allowRepeat=false returns empty when only used speeches available (no repeat without confirmation)', resultD.length === 0);

// Test (e): allowRepeat=false — does not return used speech when new + used exist
const resultE = selectSpeechLayer({
  poolSpeeches: [speechNova, speechUsada],
  aiSessionSpeechIds: new Set(),
  usedSpeechIds: new Set(['used-1']),
  allowRepeat: false,
});
assert('(e) allowRepeat=false returns only unused speech when mix exists', resultE.length > 0 && resultE.every(s => s.id !== 'used-1'));

console.log('\nResult:', pass, 'passed,', fail, 'failed');
if (fail > 0) process.exit(1);
