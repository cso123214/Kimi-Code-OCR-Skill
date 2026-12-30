import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'

function readStdin() {
  return new Promise((resolve) => {
    let s = ''
    process.stdin.on('data', (c) => (s += c))
    process.stdin.on('end', () => resolve(s))
  })
}

function stateFile(sessionId) {
  const home = process.env.KIMI_CODE_HOME || path.join(os.homedir(), '.kimi-code')
  const safe = String(sessionId || 'default').replace(/[^A-Za-z0-9._-]/g, '_')
  return path.join(home, 'kimi-ocr', 'hook-state', safe + '.json')
}

const input = await readStdin()
let payload = {}
try {
  payload = JSON.parse(input || '{}')
} catch {}
const sid = payload.session_id || 'default'
const target = payload?.tool_input?.path ?? payload?.tool_input?.file_path ?? '该文件'

let active = false
try {
  const st = JSON.parse(fs.readFileSync(stateFile(sid), 'utf8'))
  active = Boolean(st && st.active && Date.now() - Number(st.ts || 0) < 2 * 3600 * 1000)
} catch {}

if (active) {
  console.error(
    `当前用户请求要求识别图片/PDF 中的文字或表格：禁止用 ReadMediaFile 直接看图（${target}）。` +
      `请改为调用 OCR 插件工具 ocr_parse(source=${target})，并使用它返回的 Markdown。`
  )
  process.exit(2)
}
process.exit(0)
