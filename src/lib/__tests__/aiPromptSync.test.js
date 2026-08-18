/**
 * aiPromptSync.test.js — a constante do código e a migration têm de dizer a MESMA coisa.
 *
 * Node-puro — rode: node src/lib/__tests__/aiPromptSync.test.js
 *
 * POR QUE ESTE ARQUIVO EXISTE (decisão do Alex, 18/08):
 * O prompt que o gerador usa em runtime vem do banco (`ai_prompts`), não da constante
 * `SCENARIOS_FACTORY` de `api/server.js` — `getSystemPrompt` só cai na constante quando
 * o registro não existe ou o PocketBase está fora do ar. Quem propaga doutrina nova para
 * o banco é uma MIGRATION, não um script rodado à mão.
 *
 * Sobram então dois textos no repositório, com papéis diferentes:
 *   • a MIGRATION — o que chega aos ambientes que já existem;
 *   • a CONSTANTE — socorro para banco virgem e para PocketBase inacessível.
 *
 * Eles precisam ser idênticos. Se divergirem, o sintoma é silencioso e cruel: tudo
 * funciona, e só num incidente (PB fora do ar) o gerador passa a usar um texto de
 * doutrina diferente do que você revisou. Este teste é o que torna isso barulhento.
 *
 * Falhou aqui? Editou um dos dois sozinho. Edite o outro no MESMO commit.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..')
const migDir = path.join(root, 'deploy/pocketbase/pb_migrations')

let pass = 0, fail = 0
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++ }
  else { console.error('FAIL:', label); fail++ }
}

/** Última migration que escreve o prompt de cenários (maior timestamp). */
const migFile = readdirSync(migDir)
  .filter(f => /ai_prompt_scenarios/.test(f) && f.endsWith('.js'))
  .sort()
  .pop()

assert('(0) existe migration do prompt de cenários', Boolean(migFile))
if (!migFile) { console.log(`\naiPromptSync.test.js: ${pass} passed, ${fail} failed`); process.exit(1) }

const migSrc = readFileSync(path.join(migDir, migFile), 'utf8')
const serverSrc = readFileSync(path.join(root, 'api/server.js'), 'utf8')

// A migration guarda o texto como literal JSON — dá para recuperá-lo exatamente.
const mMig = migSrc.match(/const NOVO_TEXTO = ("(?:[^"\\]|\\.)*");/s)
assert('(1) migration declara NOVO_TEXTO', mMig !== null)

// A constante é template literal; o texto vai até a primeira crase de fechamento.
const mSrv = serverSrc.match(/const SCENARIOS_FACTORY = `(.*?)`\n/s)
assert('(1) server.js declara SCENARIOS_FACTORY', mSrv !== null)

if (mMig && mSrv) {
  const daMigration = JSON.parse(mMig[1])
  const daConstante = mSrv[1]

  assert('(2) migration e constante são byte a byte idênticas', daMigration === daConstante)

  if (daMigration !== daConstante) {
    // Diagnóstico útil em vez de um booleano seco.
    console.error(`      migration: ${daMigration.length} chars`)
    console.error(`      constante: ${daConstante.length} chars`)
    const linhasM = daMigration.split('\n')
    const linhasC = daConstante.split('\n')
    for (let i = 0; i < Math.max(linhasM.length, linhasC.length); i++) {
      if (linhasM[i] !== linhasC[i]) {
        console.error(`      1ª divergência na linha ${i + 1}:`)
        console.error(`        migration: ${String(linhasM[i]).slice(0, 120)}`)
        console.error(`        constante: ${String(linhasC[i]).slice(0, 120)}`)
        break
      }
    }
  }

  // O conteúdo que motivou a migration precisa estar nos dois.
  assert('(3) o texto ensina companion_role', /CAMPO companion_role/.test(daMigration))
  assert('(3) e distingue filha adulta de mãe idosa',
    /daughter/.test(daMigration) && /mother/.test(daMigration))
}

// A migration tem de saber voltar: sem TEXTO_ANTERIOR o down não restaura nada.
assert('(4) migration declara TEXTO_ANTERIOR (down restaura a doutrina anterior)',
  /const TEXTO_ANTERIOR = "/.test(migSrc))
assert('(4) e o anterior é DIFERENTE do novo (senão a migration não muda nada)',
  (migSrc.match(/const TEXTO_ANTERIOR = ("(?:[^"\\]|\\.)*");/s)?.[1] ?? '') !== (mMig?.[1] ?? ''))

console.log(`\naiPromptSync.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
