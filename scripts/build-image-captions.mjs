// Passo 2: regera as legendas das 500 imagens no padrao vencedor (fala de fe
// + CTA de palavra-chave, ja embutido na fala do Weuker) usando o generateCaption
// REAL do motor, via buildImagePrompt. E separa 20 no formato `quote`.
import { buildImagePrompt } from './imageEngine.bundle.mjs'
import fs from 'fs'

const items = JSON.parse(fs.readFileSync('img_new.json')).items
const personas = Object.fromEntries(JSON.parse(fs.readFileSync('personas.json')).items.map(p => [p.id, p]))
const pages = Object.fromEntries(JSON.parse(fs.readFileSync('pages.json')).items.map(g => [g.id, g]))
const specs = JSON.parse(fs.readFileSync('image_specs.json')).items
const falas = JSON.parse(fs.readFileSync('falas_pb.json')).items

// Ordem estavel: pagina -> data -> code. Garante que rodar de novo da o mesmo
// pareamento fala<->post (nada de Math.random, que tornaria isso irrepetivel).
const sorted = items.slice().sort((a, b) =>
  a.page_id.localeCompare(b.page_id) ||
  String(a.production_date).localeCompare(String(b.production_date)) ||
  a.code.localeCompare(b.code))

// 20 em quote, espalhados por pagina/data (1 a cada 25).
const QUOTE_EVERY = Math.floor(sorted.length / 20)
const quoteIds = new Set(sorted.filter((_, i) => i % QUOTE_EVERY === 0).slice(0, 20).map(r => r.id))

// Remonta as fatias do colega a partir do prompt ja corrigido, pra poder
// re-chamar o motor (o prompt atual e a saida, nao a entrada).
const old = Object.fromEntries(JSON.parse(fs.readFileSync('snapshot_images_before.json')).map(r => [r.id, r.prompt]))
const SCENES = {
  'in a candlelit cozy living room in the evening': ['Candlelit Living Room', 'Vela quente (indoor)'],
  'in a rustic kitchen in soft morning light': ['Rustic Kitchen Morning', 'Luz de janela suave'],
  'in a sunset garden with warm golden bokeh': ['Sunset Garden', 'Padrão silver-fox (achado)'],
  'sitting by a stone fireplace in the evening': ['Stone Fireplace', 'Vela quente (indoor)'],
  'standing by a large window at golden hour': ['Window Golden Hour', 'Luz de janela suave'],
}
const toLoc = s => s.replace(/^(standing|sitting) /, '')

const out = []
sorted.forEach((r, idx) => {
  const o = old[r.id]
  const gesture = o.slice(o.indexOf('on any finger, ') + 15, o.indexOf('. He is '))
  const sceneRaw = o.slice(o.indexOf('. He is ') + 8, o.indexOf(', wearing '))
  const outfit = o.slice(o.indexOf(', wearing ') + 10, o.indexOf('. Soft romantic natural lighting'))
  const [sceneName, specName] = SCENES[sceneRaw]
  const persona = personas[pages[r.page_id].persona_id]
  const speech = falas[idx % falas.length]
  const kind = quoteIds.has(r.id) ? 'quote' : 'photo'
  const { prompt, caption } = buildImagePrompt({
    persona,
    scenario: { scenario_description: toLoc(sceneRaw), scenario_name: sceneName },
    outfit: { outfit_description: `wearing ${outfit}` },
    gesture: { gesture_text: gesture },
    imageSpec: specs.find(s => s.name === specName),
    speech,
    kind,
  })
  out.push({ id: r.id, prompt, caption, image_kind: kind,
             title: `${persona.persona_name} | ${sceneName} (${kind})`, speech_code: speech.speech_code })
})
fs.writeFileSync('img_caption_fix.json', JSON.stringify(out))
const q = out.filter(o => o.image_kind === 'quote')
console.log(`preparados: ${out.length} | quote: ${q.length} | legendas distintas: ${new Set(out.map(o => o.caption)).size}`)
console.log('\n--- LEGENDA ANTES ---\n' + (items[0].caption || '').split('\n').slice(0, 3).join('\n'))
const sample = out.find(o => o.id === items[0].id)
console.log('\n--- LEGENDA DEPOIS ---\n' + sample.caption.split('\n').slice(0, 3).join('\n'))
console.log('\n--- EXEMPLO QUOTE (trecho do prompt) ---\n' + q[0].prompt.split('\n\n').slice(-2).join('\n\n').slice(0, 500))
