import fs from 'node:fs'
import path from 'node:path'

function safeBaseName(source) {
  if (source.startsWith('http://') || source.startsWith('https://')) {
    try {
      const u = new URL(source)
      return path.basename(u.pathname) || 'remote'
    } catch {
      return 'remote'
    }
  }
  return path.basename(source)
}

export function joinMarkdown(pages) {
  return pages.map((p) => p.markdown).join('\n\n---\n\n')
}

export async function saveOutputs({ source, pages, cfg, overrides = {} }) {
  const out = cfg.output
  const shouldSave = overrides.save !== undefined ? overrides.save : out.saveToDisk
  if (!shouldSave) return { saved: [], dir: '' }
  const dir = overrides.outputDir || out.dir
  const mergePages = overrides.mergePages !== undefined ? overrides.mergePages : out.mergePages
  const saveImages = overrides.saveImages !== undefined ? overrides.saveImages : out.saveImages
  fs.mkdirSync(dir, { recursive: true })
  const base = safeBaseName(source).replace(/\.[^.]+$/, '')
  const saved = []
  if (mergePages || pages.length === 1) {
    const file = path.join(dir, `${base}.md`)
    fs.writeFileSync(file, joinMarkdown(pages), 'utf8')
    saved.push(file)
  } else {
    pages.forEach((p, i) => {
      const file = path.join(dir, `${base}_p${i + 1}.md`)
      fs.writeFileSync(file, p.markdown, 'utf8')
      saved.push(file)
    })
  }
  if (saveImages) {
    let idx = 0
    for (const p of pages) {
      const all = { ...(p.images || {}) }
      for (const [k, v] of Object.entries(p.outputImages || {})) all[`out_${k}`] = v
      for (const [rel, url] of Object.entries(all)) {
        try {
          const res = await fetch(url)
          if (!res.ok) continue
          const ext = path.extname(rel) || '.jpg'
          const name = path.basename(rel, ext).replace(/[^\w.-]/g, '_') || `img${idx}`
          const file = path.join(dir, `${base}_${name}${ext}`)
          fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()))
          saved.push(file)
          idx += 1
        } catch {
          /* 图片下载失败不影响主结果 */
        }
      }
    }
  }
  return { saved, dir }
}
