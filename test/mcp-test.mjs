// Integration test: spawn server.mjs over stdio, do MCP handshake and call tools.
// Usage: node test/mcp-test.mjs [--config <config.json>] [--source <file>]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const argv = process.argv.slice(2)
const argVal = (name) => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}
const configPath = argVal('--config') || process.env.KIMI_OCR_CONFIG
const source = argVal('--source') || path.join(ROOT, 'test', 'sample.png')

const env = { ...process.env }
if (configPath) env.KIMI_OCR_CONFIG = configPath

const child = spawn(process.execPath, [path.join(ROOT, 'server.mjs')], { cwd: ROOT, env, stdio: ['pipe', 'pipe', 'pipe'] })
const pending = new Map()
let nextId = 1
const rl = readline.createInterface({ input: child.stdout })
rl.on('line', (line) => {
  const msg = JSON.parse(line)
  const key = msg.id
  if (pending.has(key)) {
    pending.get(key)(msg)
    pending.delete(key)
  }
})
child.on('exit', (code) => {
  for (const [, cb] of pending) cb({ error: { message: `server exited early (code ${code})` } })
  pending.clear()
})
child.stderr.on('data', (d) => process.stderr.write(d))

function request(method, params) {
  const id = nextId++
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting ${method}`)), 900000)
    pending.set(id, (m) => {
      clearTimeout(timer)
      resolve(m)
    })
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
}
function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
}

const assert = (cond, msg) => {
  if (!cond) {
    console.error('FAIL: ' + msg)
    process.exitCode = 1
  } else {
    console.log('OK: ' + msg)
  }
}

const init = await request('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test-client', version: '1.0.0' } })
assert(init.result?.serverInfo?.name === 'kimi-ocr', 'initialize handshake: ' + JSON.stringify(init.result?.serverInfo))
notify('notifications/initialized', {})

const list = await request('tools/list', {})
const names = (list.result?.tools || []).map((t) => t.name)
assert(names.includes('ocr_parse') && names.includes('ocr_config'), 'tools/list: ' + names.join(','))

const cfgRes = await request('tools/call', { name: 'ocr_config', arguments: {} })
const cfgText = cfgRes.result?.content?.[0]?.text || ''
assert(cfgText.includes('"provider"') && JSON.parse(cfgText).aistudio.tokenMasked.includes('***'), 'ocr_config returns masked config')
console.log(cfgText)

if (fs.existsSync(source)) {
  const call = await request('tools/call', { name: 'ocr_parse', arguments: { source } })
  const text = call.result?.content?.[0]?.text || ''
  console.log('ocr_parse isError=', call.result?.isError)
  console.log('--- markdown head ---\n' + text.slice(0, 600))
  assert(!call.result?.isError && text.trim().length > 0, 'ocr_parse returns markdown')
  const metaMatch = text.match(/<kimi-ocr-meta>---\n([\s\S]+)$/)
  if (metaMatch) {
    const meta = JSON.parse(metaMatch[1])
    assert(Array.isArray(meta.savedFiles) && meta.savedFiles.every((f) => fs.existsSync(f)), 'savedFiles exist: ' + JSON.stringify(meta.savedFiles))
  }
} else {
  console.log('SKIP ocr_parse: sample not found ' + source)
}

child.stdin.end()
child.kill()
process.exit(process.exitCode || 0)
