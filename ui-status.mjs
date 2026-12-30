// Check Kimi OCR UI patch status in boot.js.
// Usage: node ui-status.mjs [--boot <path-to-boot.js>] [--kimi-home <dir>]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const argv = process.argv.slice(2)
const argVal = (name) => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}
const kimiHome = argVal('--kimi-home') || process.env.KIMI_CODE_HOME || path.join(os.homedir(), '.kimi-code')
const START = '/*==kimi-ocr-ui:start==*/'
const END = '/*==kimi-ocr-ui:end==*/'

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
const out = {
  bootFile: bootFile || null,
  patched: false,
  startMarkers: 0,
  endMarkers: 0,
  matchesSource: false,
  backupExists: false,
}
if (bootFile && fs.existsSync(bootFile)) {
  const content = fs.readFileSync(bootFile, 'utf8')
  out.startMarkers = content.split(START).length - 1
  out.endMarkers = content.split(END).length - 1
  out.patched = out.startMarkers === 1 && out.endMarkers === 1
  const m = content.match(/\/\*==kimi-ocr-ui:start==\*\/[\s\S]*?\/\*==kimi-ocr-ui:end==\*\//)
  const src = path.join(HERE, 'ui', 'boot-patch.js')
  if (m && fs.existsSync(src)) {
    const srcBlock = fs.readFileSync(src, 'utf8').replace(/\s+$/, '')
    out.matchesSource = m[0].trim() === srcBlock.trim()
  }
  out.bootSha256 = crypto.createHash('sha256').update(content).digest('hex')
  const backupFile = path.join(kimiHome, 'kimi-ocr-backup', 'boot.js.orig')
  out.backupFile = backupFile
  out.backupExists = fs.existsSync(backupFile)
}
out.healthy = Boolean(out.patched && out.matchesSource)
console.log(JSON.stringify(out, null, 2))
