// Install kimi-ocr into Kimi Code's managed plugins directory and register it in installed.json.
// Usage: node install.mjs [--dry-run] [--token <aistudio-token>] [--kimi-home <dir>]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN_ID = 'kimi-ocr'
const argv = process.argv.slice(2)
const DRY = argv.includes('--dry-run')
const argVal = (name) => {
  const i = argv.indexOf(name)
  return i >= 0 ? argv[i + 1] : undefined
}

const kimiHome = argVal('--kimi-home') || process.env.KIMI_CODE_HOME || path.join(os.homedir(), '.kimi-code')
const pluginsDir = path.join(kimiHome, 'plugins')
const target = path.join(pluginsDir, 'managed', PLUGIN_ID)
const installedFile = path.join(pluginsDir, 'installed.json')
const configDir = path.join(kimiHome, PLUGIN_ID)
const configFile = path.join(configDir, 'config.json')
const token = argVal('--token') || process.env.PADDLEOCR_AISTUDIO_TOKEN

const manifestFile = path.join(HERE, 'kimi.plugin.json')
if (!fs.existsSync(manifestFile)) {
  console.error('找不到插件清单：' + manifestFile)
  process.exit(1)
}
let manifest
try {
  manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'))
} catch (e) {
  console.error('kimi.plugin.json 不是合法 JSON：' + e.message)
  process.exit(1)
}
if (manifest.name !== PLUGIN_ID) {
  console.error('清单 name 与插件 id 不一致：' + manifest.name)
  process.exit(1)
}
for (const [id, server] of Object.entries(manifest.mcpServers || {})) {
  if (server.command === 'node') {
    for (const a of server.args || []) {
      if (a.startsWith('./') && !fs.existsSync(path.join(HERE, a))) {
        console.error(`mcpServers.${id} 引用脚本不存在：${a}`)
        process.exit(1)
      }
    }
  }
}
for (const hook of manifest.hooks || []) {
  const cmd = String(hook.command || '')
  const m = cmd.match(/node\s+(\.\/\S+\.mjs)/)
  if (m && !fs.existsSync(path.join(HERE, m[1]))) {
    console.error('hook 脚本不存在：' + m[1])
    process.exit(1)
  }
}

const skipNames = new Set(['.git', 'node_modules', 'test', 'output'])
const shouldSkip = (src) => {
  const rel = path.relative(HERE, src)
  if (!rel) return false
  return rel.split(path.sep).some((p) => skipNames.has(p) || p.endsWith('.zip') || p.endsWith('.log'))
}

const summary = {
  pluginId: PLUGIN_ID,
  version: manifest.version || null,
  kimiHome,
  target,
  installedFile,
  configFile,
  copied: false,
  registered: false,
  configCreated: false,
  tokenWritten: false,
  dryRun: DRY,
}

if (!DRY) {
  let sameDir = false
  try {
    sameDir = fs.existsSync(target) && fs.realpathSync(HERE) === fs.realpathSync(target)
  } catch {}
  if (!sameDir) {
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.cpSync(HERE, target, { recursive: true, force: true, filter: (src) => !shouldSkip(src) })
    summary.copied = true
  }

  let installed = { version: 1, plugins: [] }
  if (fs.existsSync(installedFile)) {
    try {
      installed = JSON.parse(fs.readFileSync(installedFile, 'utf8'))
    } catch (e) {
      console.error('installed.json 解析失败，未改动：' + e.message)
      process.exit(1)
    }
  }
  if (!Array.isArray(installed.plugins)) installed.plugins = []
  const now = new Date().toISOString()
  const prev = installed.plugins.find((p) => p && p.id === PLUGIN_ID)
  const record = {
    id: PLUGIN_ID,
    root: fs.realpathSync(target),
    source: 'local-path',
    origin: 'custom',
    enabled: prev ? prev.enabled : true,
    installedAt: prev ? prev.installedAt : now,
    updatedAt: now,
    originalSource: HERE,
  }
  installed.plugins = installed.plugins.filter((p) => !p || p.id !== PLUGIN_ID)
  installed.plugins.push(record)
  fs.mkdirSync(pluginsDir, { recursive: true })
  const tmp = installedFile + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(installed, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, installedFile)
  summary.registered = true
  summary.root = record.root
  summary.enabled = record.enabled

  fs.mkdirSync(configDir, { recursive: true })
  if (!fs.existsSync(configFile)) {
    const example = fs.readFileSync(path.join(HERE, 'config.example.json'), 'utf8')
    fs.writeFileSync(configFile, example, 'utf8')
    summary.configCreated = true
  }
  if (token) {
    try {
      const cfg = JSON.parse(fs.readFileSync(configFile, 'utf8'))
      cfg.aistudio = cfg.aistudio || {}
      cfg.aistudio.token = token
      fs.writeFileSync(configFile, JSON.stringify(cfg, null, 2) + '\n', 'utf8')
      summary.tokenWritten = true
    } catch (e) {
      console.error('写入 token 失败：' + e.message)
    }
  }
}

summary.ok = true
console.log(JSON.stringify(summary, null, 2))
