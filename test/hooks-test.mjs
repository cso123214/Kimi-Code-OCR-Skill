import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const HOME = process.env.KIMI_CODE_HOME || path.join(os.homedir(), '.kimi-code')
const env = { ...process.env, KIMI_CODE_HOME: HOME }

function run(script, payload) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'hooks', script)], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env,
  })
  return { status: r.status, stdout: r.stdout.trim(), stderr: r.stderr.trim() }
}

let fails = 0
const check = (cond, msg) => {
  console.log((cond ? 'OK: ' : 'FAIL: ') + msg)
  if (!cond) fails++
}

const triggers = [
  '识别图中的文字',
  '帮我识别这张图里的文字',
  '识别pdf中的文字',
  '识别pdf中的表格',
  '识别图中表格',
  '识别图片中的英文',
  '识别图里的字母',
  '手写体识别',
  '把这份 pdf 转成 markdown',
  'OCR 一下这张图片',
  '提取图片里的表格',
]
const nonTriggers = ['帮我写个快速排序', '解释一下这段代码的作用', '今天天气怎么样', '分析这个 bug 的原因']

const sid = 'hook-test-' + Date.now()
for (const p of triggers) {
  const r = run('ocr-intent.mjs', { hook_event_name: 'UserPromptSubmit', session_id: sid, prompt: p })
  let ctx = ''
  try {
    ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext || ''
  } catch {}
  check(r.status === 0 && ctx.includes('ocr_parse') && ctx.includes('ReadMediaFile'), 'trigger: ' + p)
}
for (const p of nonTriggers) {
  const r = run('ocr-intent.mjs', { hook_event_name: 'UserPromptSubmit', session_id: sid, prompt: p })
  check(r.status === 0 && r.stdout === '', 'no-trigger: ' + p)
}

// 触发后应拦截 ReadMediaFile
run('ocr-intent.mjs', { hook_event_name: 'UserPromptSubmit', session_id: sid, prompt: '识别图中的文字' })
const blocked = run('ocr-guard-read-image.mjs', { hook_event_name: 'PreToolUse', session_id: sid, tool_name: 'ReadMediaFile', tool_input: { path: 'D:/a.png' } })
check(blocked.status === 2 && blocked.stderr.includes('ocr_parse'), 'block ReadMediaFile when OCR intent active')

// 非 OCR 提问应清除状态并放行
run('ocr-intent.mjs', { hook_event_name: 'UserPromptSubmit', session_id: sid, prompt: '帮我写个排序算法' })
const allowed = run('ocr-guard-read-image.mjs', { hook_event_name: 'PreToolUse', session_id: sid, tool_name: 'ReadMediaFile', tool_input: { path: 'D:/a.png' } })
check(allowed.status === 0, 'allow ReadMediaFile when OCR intent inactive')

// Stop 清理状态
run('ocr-intent.mjs', { hook_event_name: 'UserPromptSubmit', session_id: sid, prompt: '识别pdf中的表格' })
run('ocr-clear.mjs', { hook_event_name: 'Stop', session_id: sid })
const afterStop = run('ocr-guard-read-image.mjs', { hook_event_name: 'PreToolUse', session_id: sid, tool_name: 'ReadMediaFile', tool_input: { path: 'D:/a.png' } })
check(afterStop.status === 0, 'Stop hook clears OCR intent state')

// 清理测试状态文件
const safe = sid.replace(/[^A-Za-z0-9._-]/g, '_')
try {
  fs.rmSync(path.join(HOME, 'kimi-ocr', 'hook-state', safe + '.json'), { force: true })
} catch {}
process.exit(fails ? 1 : 0)
