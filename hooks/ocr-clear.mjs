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

const input = await readStdin()
let payload = {}
try {
  payload = JSON.parse(input || '{}')
} catch {}
const sid = payload.session_id || 'default'
const home = process.env.KIMI_CODE_HOME || path.join(os.homedir(), '.kimi-code')
const safe = String(sid).replace(/[^A-Za-z0-9._-]/g, '_')
try {
  fs.rmSync(path.join(home, 'kimi-ocr', 'hook-state', safe + '.json'), { force: true })
} catch {}
process.exit(0)
