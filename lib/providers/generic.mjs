import fs from 'node:fs'
import path from 'node:path'

function getPath(obj, dotPath) {
  if (!dotPath) return undefined
  let cur = obj
  for (const part of dotPath.split('.')) {
    if (cur === null || cur === undefined) return undefined
    const m = part.match(/^([^[]*)\[(\d+)\]$/)
    if (m) {
      cur = cur[m[1]]
      if (!Array.isArray(cur)) return undefined
      cur = cur[Number(m[2])]
    } else {
      cur = cur[part]
    }
  }
  return cur
}

export async function parse({ source, cfg, overrides = {} }) {
  const g = cfg.generic
  if (!g.url) throw new Error('generic.url 未配置，请在 config.json 中填写 OCR API 地址')
  const headers = {}
  if (g.apiKey) headers[g.apiKeyHeader || 'Authorization'] = `${g.apiKeyPrefix || ''}${g.apiKey}`
  let res
  if (source.startsWith('http://') || source.startsWith('https://')) {
    const body = { ...(g.fields || {}), ...(overrides.optionalPayload || {}), fileUrl: source }
    if (overrides.model) body.model = overrides.model
    res = await fetch(g.url, {
      method: g.method || 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } else {
    if (!fs.existsSync(source)) throw new Error(`文件不存在: ${source}`)
    const form = new FormData()
    for (const [k, v] of Object.entries(g.fields || {})) {
      form.append(k, typeof v === 'string' ? v : JSON.stringify(v))
    }
    if (overrides.model) form.append('model', overrides.model)
    form.append(g.fileField || 'file', new Blob([fs.readFileSync(source)]), path.basename(source))
    res = await fetch(g.url, { method: g.method || 'POST', headers, body: form })
  }
  const text = await res.text()
  if (!res.ok) throw new Error(`通用 OCR API 失败 HTTP ${res.status}: ${text.slice(0, 500)}`)
  if (g.responseType === 'text') {
    return { pages: [{ markdown: text, images: {}, outputImages: {} }], meta: { provider: 'generic', model: overrides.model || g.fields?.model || '' } }
  }
  let json
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`通用 OCR API 返回不是 JSON: ${text.slice(0, 300)}`)
  }
  const md = getPath(json, g.markdownPath)
  if (typeof md !== 'string') {
    throw new Error(`按 markdownPath="${g.markdownPath}" 未取到字符串，返回键: ${Object.keys(json).join(',')}`)
  }
  return { pages: [{ markdown: md, images: {}, outputImages: {} }], meta: { provider: 'generic', model: overrides.model || g.fields?.model || '' } }
}
