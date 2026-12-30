// Install the Kimi OCR settings UI patch into Kimi Code desktop boot.js.
// Usage: node ui-install.mjs [--boot <path-to-boot.js>] [--dry-run] [--kimi-home <dir>]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const argVal = (name) => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}
const DRY = argv.includes('--dry-run')
const kimiHome = argVal('--kimi-home') || process.env.KIMI_CODE_HOME || path.join(os.homedir(), '.kimi-code')
const START = '/*==kimi-ocr-ui:start==*/'
const END = '/*==kimi-ocr-ui:end==*/'
const blockRe = /\/\*==kimi-ocr-ui:start==\*\/[\s\S]*?\/\*==kimi-ocr-ui:end==\*\/\r?\n?/g

function findBoot() {
  const explicit = argVal('--boot')
  if (explicit) return explicit
  if (process.env.KIMI_DESKTOP_DIST) return path.join(process.env.KIMI_DESKTOP_DIST, 'boot.js')
  const localApp = process.env.LOCALAPPDATA || ''
  const candidates = [
    'D:\\KimiCode\\Kimi Code\\resources\\desktop-dist\\boot.js',
    'D:\\Agents\\Kimi Code\\resources\\desktop-dist\\boot.js',
    'D:\\Kimi Code\\resources\\desktop-dist\\boot.js',
    'C:\\Kimi Code\\resources\\desktop-dist\\boot.js',
    'E:\\Kimi Code\\resources\\desktop-dist\\boot.js',
    'F:\\Kimi Code\\resources\\desktop-dist\\boot.js',
    path.join(localApp, 'Programs', 'Kimi Code', 'resources', 'desktop-dist', 'boot.js'),
    'C:\\Program Files\\Kimi Code\\resources\\desktop-dist\\boot.js',
  ]
  return candidates.find((p) => fs.existsSync(p))
}

const bootFile = findBoot()
if (!bootFile || !fs.existsSync(bootFile)) {
  console.error('找不到 boot.js（可用 --boot 或 KIMI_DESKTOP_DIST 指定）')
  process.exit(1)
}
const patchFile = path.join(HERE, 'ui', 'boot-patch.js')
if (!fs.existsSync(patchFile)) {
  console.error('找不到 UI 补丁：' + patchFile)
  process.exit(1)
}
const patch = fs.readFileSync(patchFile, 'utf8')
if (!patch.includes(START) || !patch.includes(END)) {
  console.error('boot-patch.js 缺少标记块')
  process.exit(1)
}

const before = fs.readFileSync(bootFile, 'utf8')
const stripped = before.replace(blockRe, '')
const combined = stripped.replace(/\s*$/, '') + '\n\n' + patch.replace(/\s*$/, '') + '\n'
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex')
const backupDir = path.join(kimiHome, 'kimi-ocr-backup')
const backupFile = path.join(backupDir, 'boot.js.orig')

const summary = {
  ok: true,
  bootFile,
  backupFile,
  dryRun: DRY,
  hadPatch: before !== stripped,
  beforeSha256: sha(before),
  afterSha256: sha(combined),
  restartRequired: true,
}

if (!DRY) {
  fs.mkdirSync(backupDir, { recursive: true })
  if (!fs.existsSync(backupFile)) {
    fs.copyFileSync(bootFile, backupFile)
    summary.backupCreated = true
  }
  const tmp = bootFile + '.kimi-ocr.tmp.js'
  fs.writeFileSync(tmp, combined, 'utf8')
  const chk = spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8' })
  if (chk.status !== 0) {
    fs.rmSync(tmp, { force: true })
    console.error('boot.js 语法校验失败，未做任何修改：\n' + (chk.stderr || ''))
    process.exit(1)
  }
  try {
    fs.renameSync(tmp, bootFile)
  } catch {
    fs.copyFileSync(tmp, bootFile)
    fs.rmSync(tmp, { force: true })
  }
  summary.written = true
}
console.log(JSON.stringify(summary, null, 2))
