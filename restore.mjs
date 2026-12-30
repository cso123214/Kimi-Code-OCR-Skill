// Uninstall kimi-ocr: remove from installed.json, optionally delete managed copy.
// Usage: node restore.mjs [--delete-dir] [--kimi-home <dir>]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const PLUGIN_ID = 'kimi-ocr'
const argv = process.argv.slice(2)
const argVal = (name) => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}
const kimiHome = argVal('--kimi-home') || process.env.KIMI_CODE_HOME || path.join(os.homedir(), '.kimi-code')
const pluginsDir = path.join(kimiHome, 'plugins')
const installedFile = path.join(pluginsDir, 'installed.json')
const target = path.join(pluginsDir, 'managed', PLUGIN_ID)
const DELETE_DIR = argv.includes('--delete-dir')

const summary = { pluginId: PLUGIN_ID, registered: null, removedFromRegistry: false, deletedDir: false, dryRun: argv.includes('--dry-run') }

if (fs.existsSync(installedFile)) {
  let installed
  try {
    installed = JSON.parse(fs.readFileSync(installedFile, 'utf8'))
  } catch (e) {
    console.error('installed.json 解析失败，未改动：' + e.message)
    process.exit(1)
  }
  const before = Array.isArray(installed.plugins) ? installed.plugins.length : 0
  if (Array.isArray(installed.plugins)) {
    installed.plugins = installed.plugins.filter((p) => !(p && p.id === PLUGIN_ID))
  }
  summary.removedFromRegistry = before !== (installed.plugins || []).length
  if (!summary.dryRun && summary.removedFromRegistry) {
    const tmp = installedFile + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(installed, null, 2) + '\n', 'utf8')
    fs.renameSync(tmp, installedFile)
  }
}
if (DELETE_DIR && fs.existsSync(target)) {
  if (!summary.dryRun) fs.rmSync(target, { recursive: true, force: true })
  summary.deletedDir = true
}
summary.note = '配置文件保留在 ' + path.join(kimiHome, PLUGIN_ID)
summary.ok = true
console.log(JSON.stringify(summary, null, 2))
