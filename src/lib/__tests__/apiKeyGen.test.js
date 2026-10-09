// Node-puro — rode: node src/lib/__tests__/apiKeyGen.test.js
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { generateApiKey, sha256Hex } from '../apiKeyGen.js'

const k1 = generateApiKey(), k2 = generateApiKey()
assert.match(k1, /^pfk_[A-Za-z0-9_-]{43}$/)
assert.notEqual(k1, k2)
assert.equal(await sha256Hex(k1), createHash('sha256').update(k1, 'utf8').digest('hex'))
console.log('PASS: formato, aleatoriedade e sha256 igual ao do Node\n\nResult: 1 passed, 0 failed')
