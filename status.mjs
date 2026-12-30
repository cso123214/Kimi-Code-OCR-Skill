// Check kimi-ocr install status.
// Usage: node status.mjs [--kimi-home <dir>]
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
const configFile = path.join(kimiHome, PLUGIN_ID, 'config.json')

const out = { pluginId: PLUGIN_ID, kimiHome, target, configFile }
out.managedDirExists = fs.existsSync(target)
out.manifestExists = fs.existsSync(path.join(target, 'kimi.plugin.json'))
out.serverExists = fs.existsSync(path.join(target, 'server.mjs'))
out.configExists = fs.existsSync(configFile)
try {
  const installed = JSON.parse(fs.readFileSync(installedFile, 'utf8'))
  const rec = (installed.plugins || []).find((p) => p && p.id === PLUGIN_ID)
  out.registered = Boolean(rec)
  out.enabled = rec ? rec.enabled : null
  out.registeredRoot = rec ? rec.root : null
} catch {
  out.registered = false
}
if (out.configExists) {
  try {
    const cfg = JSON.parse(fs.readFileSync(configFile, 'utf8'))
    out.provider = cfg.provider
    out.model = cfg.aistudio?.model
    out.tokenConfigured = Boolean(cfg.aistudio?.token) && !String(cfg.aistudio.token).startsWith('<')
    out.outputDir = cfg.output?.dir || path.join(kimiHome, PLUGIN_ID, 'output')
  } catch (e) {
    out.configError = e.message
  }
}
out.healthy = Boolean(out.managedDirExists && out.manifestExists && out.serverExists && out.configExists && out.registered && out.tokenConfigured !== false)
console.log(JSON.stringify(out, null, 2))
