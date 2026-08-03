// Porta os 500 prompts de imagem do colega para o formato do motor.
// Fatia cena/gesto/roupa do texto dele, troca a persona pela DA PÁGINA e
// remonta com o buildImagePrompt REAL (bundle esbuild do src/lib/imageEngine.js).
import { buildImagePrompt } from './imageEngine.bundle.mjs'
import fs from 'fs'

const items = JSON.parse(fs.readFileSync('img_imp.json')).items
const personas = Object.fromEntries(JSON.parse(fs.readFileSync('personas.json')).items.map(p => [p.id, p]))
const pages = Object.fromEntries(JSON.parse(fs.readFileSync('pages.json')).items.map(g => [g.id, g]))
const specs = JSON.parse(fs.readFileSync('image_specs.json')).items
const specBy = n => specs.find(s => s.name === n)

// As 5 cenas do colega -> nome curto (vai pro cabeçalho "<Persona> | <Cena>")
// e escolha de spec: cena de noite/vela usa o spec indoor, resto o golden-hour.
const SCENES = {
  'in a candlelit cozy living room in the evening':
    { name: 'Candlelit Living Room', spec: 'Vela quente (indoor)' },
  'in a rustic kitchen in soft morning light':
    { name: 'Rustic Kitchen Morning', spec: 'Luz de janela suave' },
  'in a sunset garden with warm golden bokeh':
    { name: 'Sunset Garden', spec: 'Padrão silver-fox (achado)' },
  'sitting by a stone fireplace in the evening':
    { name: 'Stone Fireplace', spec: 'Vela quente (indoor)' },
  'standing by a large window at golden hour':
    { name: 'Window Golden Hour', spec: 'Luz de janela suave' },
}

const GEST_MARK = 'zero accessories on any finger, '
const SCENE_MARK = '. He is '
const OUTFIT_MARK = ', wearing '
const TAIL_MARK = '. Soft romantic natural lighting'

// "standing by X"/"sitting by X" -> "by X": o motor injeta a cena como
// locativo ("Photorealistic portrait photograph <cena>, of <persona>"),
// e o particípio quebraria a frase. O lugar é preservado; a pose não
// importa num close-up de cabeça-e-ombros.
const toLocative = s => s.replace(/^(standing|sitting) /, '')

const out = []
const problems = []
for (const r of items) {
  const p = r.prompt
  const gi = p.indexOf(GEST_MARK), si = p.indexOf(SCENE_MARK)
  const oi = p.indexOf(OUTFIT_MARK), ti = p.indexOf(TAIL_MARK)
  if (!(gi >= 0 && si > gi && oi > si && ti > oi)) { problems.push([r.id, 'marcadores fora de ordem']); continue }
  const gesture = p.slice(gi + GEST_MARK.length, si)
  const sceneRaw = p.slice(si + SCENE_MARK.length, oi)
  const outfit = p.slice(oi + OUTFIT_MARK.length, ti)
  const meta = SCENES[sceneRaw]
  if (!meta) { problems.push([r.id, `cena desconhecida: ${sceneRaw}`]); continue }
  const page = pages[r.page_id]
  const persona = page && personas[page.persona_id]
  if (!persona) { problems.push([r.id, 'persona da página não resolvida']); continue }
  const spec = specBy(meta.spec)

  const { prompt } = buildImagePrompt({
    persona,
    scenario: { scenario_description: toLocative(sceneRaw), scenario_name: meta.name },
    outfit: { outfit_description: `wearing ${outfit}` },
    gesture: { gesture_text: gesture },
    imageSpec: spec,
    kind: 'photo',
  })
  out.push({ id: r.id, prompt, spec_id: spec.id, title: `${persona.persona_name} | ${meta.name} (photo)` })
}
fs.writeFileSync('img_fix.json', JSON.stringify(out))
console.log(`remontados: ${out.length}/${items.length}`)
console.log('problemas:', problems.length ? problems.slice(0, 5) : 'nenhum')
console.log('\n--- ANTES ---\n' + items[0].prompt)
console.log('\n--- DEPOIS ---\n' + out.find(o => o.id === items[0].id).prompt)
