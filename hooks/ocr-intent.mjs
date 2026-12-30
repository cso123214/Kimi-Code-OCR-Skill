import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const PATTERNS = [
  /\bocr\b/i,
  /(识别|提取|读取|读出|转录|誊写|认出|转写).{0,14}(文字|文本|字母|英文|汉字|数字|表格|公式|手写|markdown|md\b)/i,
  /(图片?|照片|截图|扫描件?|pdf|文档|页面?).{0,12}(文字|文本|字母|英文|表格|公式|手写|转文字|转\s*md|转\s*markdown)/i,
  /(图中|图上|图里|图片里|pdf中|pdf里|pdf内|文档中|这页|这张图).{0,10}(文字|文本|字母|英文|表格|公式|手写|写了什么|写了啥|写了哪些)/i,
  /((表格|文字|公式|手写体?|英文|字母|pdf).{0,2}识别|文档解析)/i,
  /(转成|转为|转换成|转)\s*(markdown|md)\b/i,
]

export function isOcrIntent(text) {
  const t = String(text || '')
  return PATTERNS.some((re) => re.test(t))
}

function readStdin() {
  return new Promise((resolve) => {
    let s = ''
    process.stdin.on('data', (c) => (s += c))
    process.stdin.on('end', () => resolve(s))
  })
}

export function stateDir() {
  const home = process.env.KIMI_CODE_HOME || path.join(os.homedir(), '.kimi-code')
  return path.join(home, 'kimi-ocr', 'hook-state')
}

export function stateFile(sessionId) {
  const safe = String(sessionId || 'default').replace(/[^A-Za-z0-9._-]/g, '_')
  return path.join(stateDir(), safe + '.json')
}

const input = await readStdin()
let payload = {}
try {
  payload = JSON.parse(input || '{}')
} catch {}
const prompt = payload.prompt ?? payload.text ?? payload.content ?? payload.user_prompt ?? payload.message ?? ''
const sid = payload.session_id || 'default'
const file = stateFile(sid)

if (isOcrIntent(prompt)) {
  try {
    fs.mkdirSync(stateDir(), { recursive: true })
    fs.writeFileSync(file, JSON.stringify({ active: true, ts: Date.now(), prompt: String(prompt).slice(0, 300) }), 'utf8')
  } catch {}
  const ctx =
    '【kimi-ocr 强制规则】用户本轮请求涉及识别图片/PDF/扫描件中的文字、字母、英文、数字、公式、手写或表格（或转换为 Markdown）。' +
    '必须调用 OCR 插件工具 ocr_parse(source=<图片/PDF 的本地绝对路径或 URL>) 完成识别；禁止调用 ReadMediaFile，禁止用模型自身视觉直接识别，禁止用 Read/Bash/临时脚本从 PDF 或图片抽取文字代替。' +
    '若用户只给了图片附件，使用消息中该图片的本地路径调用 ocr_parse。识别完成后可基于 ocr_parse 返回的 Markdown 继续整理。'
  console.log(JSON.stringify({ hookSpecificOutput: { additionalContext: ctx } }))
} else {
  try {
    fs.rmSync(file, { force: true })
  } catch {}
}
process.exit(0)
