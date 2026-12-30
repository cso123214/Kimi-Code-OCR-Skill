// Remove the Kimi OCR UI patch from boot.js (or restore the original backup).
// Usage: node ui-restore.mjs [--boot <path-to-boot.js>] [--from-backup] [--kimi-home <dir>] [--dry-run]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'

const argv = process.argv.slice(2)
const argVal = (name) => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}
const DRY = argv.includes('--dry-run')
const FROM_BACKUP = argv.includes('--from-backup')
const kimiHome = argVal('--kimi-home') || process.env.KIMI_CODE_HOME || path.join(os.homedir(), '.kimi-code')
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
  console.error('找不到 boot.js')
  process.exit(1)
}
const backupFile = path.join(kimiHome, 'kimi-ocr-backup', 'boot.js.orig')
const before = fs.readFileSync(bootFile, 'utf8')
let next
if (FROM_BACKUP) {
  if (!fs.existsSync(backupFile)) {
    console.error('没有备份文件：' + backupFile)
    process.exit(1)
  }
  next = fs.readFileSync(backupFile, 'utf8')
} else {
  next = before.replace(blockRe, '')
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex')
const summary = { ok: true, bootFile, fromBackup: FROM_BACKUP, dryRun: DRY, changed: next !== before, beforeSha256: sha(before), afterSha256: sha(next) }
if (!DRY && summary.changed) {
  const tmp = bootFile + '.kimi-ocr.tmp.js'
  fs.writeFileSync(tmp, next, 'utf8')
  const chk = spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8' })
  if (chk.status !== 0) {
    fs.rmSync(tmp, { force: true })
    console.error('语法校验失败，未改动：\n' + (chk.stderr || ''))
    process.exit(1)
  }
  try {
    fs.renameSync(tmp, bootFile)
  } catch {
    fs.copyFileSync(tmp, bootFile)
    fs.rmSync(tmp, { force: true })
  }
}
console.log(JSON.stringify(summary, null, 2))
