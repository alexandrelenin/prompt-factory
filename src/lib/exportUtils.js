export async function copyToClipboard(text) {
  await navigator.clipboard.writeText(text)
}

export function exportAsMarkdown(prompt, filename) {
  const blob = new Blob([prompt], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || 'prompt.md'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function exportAsJson(content, filename) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || 'prompts.json'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function exportAllAsMarkdown(prompts) {
  const combined = prompts.map(p => p.final_prompt).join('\n\n---\n\n')
  exportAsMarkdown(combined, `prompts-${new Date().toISOString().split('T')[0]}.md`)
}
