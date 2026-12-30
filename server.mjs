import readline from 'node:readline'
import http from 'node:http'
import fs from 'node:fs'
import { loadConfig, maskToken, getConfigPath } from './lib/config.mjs'
import { runOcr } from './lib/providers/index.mjs'
import { joinMarkdown, saveOutputs } from './lib/output.mjs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const pkg = require('./package.json')
const VERSION = pkg.version || '0.1.0'

const log = (...args) => process.stderr.write('[kimi-ocr] ' + args.join(' ') + '\n')

function startConfigBridge() {
  const bridgePort = Number(process.env.KIMI_OCR_BRIDGE_PORT || loadConfig().cfg.bridge?.port || 18897)
  const allowedOrigin = (origin) => {
    if (!origin) return true
    if (origin === 'app://renderer') return true
    try {
      const u = new URL(origin)
      return (u.hostname === '127.0.0.1' || u.hostname === 'localhost') && (u.protocol === 'http:' || u.protocol === 'https:')
    } catch {
      return false
    }
  }
  const sendJson = (res, status, obj, origin) => {
    const headers = { 'Content-Type': 'application/json; charset=utf-8' }
    if (origin && allowedOrigin(origin)) {
      headers['Access-Control-Allow-Origin'] = origin
      headers['Vary'] = 'Origin'
    }
    res.writeHead(status, headers)
    res.end(JSON.stringify(obj))
  }
  const configInfo = () => {
    const { cfg, configPath, configExists } = loadConfig()
    return {
      ok: true,
      configPath,
      configExists,
      provider: cfg.provider,
      model: cfg.aistudio.model,
      tokenConfigured: Boolean(cfg.aistudio.token) && !String(cfg.aistudio.token).startsWith('<'),
      tokenMasked: maskToken(cfg.aistudio.token),
      outputDir: cfg.output.dir,
      saveToDisk: cfg.output.saveToDisk,
    }
  }
  const writeConfigPatch = (patch) => {
    const configPath = getConfigPath()
    let cfg = {}
    if (fs.existsSync(configPath)) {
      cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'))
    }
    cfg.aistudio = cfg.aistudio || {}
    if (typeof patch.token === 'string' && patch.token.trim()) cfg.aistudio.token = patch.token.trim()
    if (typeof patch.model === 'string' && patch.model.trim()) cfg.aistudio.model = patch.model.trim()
    if (typeof patch.provider === 'string' && ['aistudio', 'generic'].includes(patch.provider)) cfg.provider = patch.provider
    if (typeof patch.saveToDisk === 'boolean') {
      cfg.output = cfg.output || {}
      cfg.output.saveToDisk = patch.saveToDisk
    }
    if (typeof patch.mergePages === 'boolean') {
      cfg.output = cfg.output || {}
      cfg.output.mergePages = patch.mergePages
    }
    if (typeof patch.outputDir === 'string' && patch.outputDir.trim()) {
      cfg.output = cfg.output || {}
      cfg.output.dir = patch.outputDir.trim()
    }
    fs.mkdirSync(require('node:path').dirname(configPath), { recursive: true })
    const tmp = configPath + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + '\n', 'utf8')
    fs.renameSync(tmp, configPath)
    return configInfo()
  }
  const server = http.createServer((req, res) => {
    const origin = req.headers.origin
    if (!allowedOrigin(origin)) return sendJson(res, 403, { ok: false, error: 'origin not allowed' })
    const url = new URL(req.url, 'http://127.0.0.1')
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': origin || '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      })
      return res.end()
    }
    if (req.method === 'GET' && url.pathname === '/config') {
      try {
        return sendJson(res, 200, configInfo(), origin)
      } catch (e) {
        return sendJson(res, 500, { ok: false, error: String(e?.message || e) }, origin)
      }
    }
    if (req.method === 'POST' && url.pathname === '/config') {
      let body = ''
      req.setEncoding('utf8')
      req.on('data', (c) => {
        body += c
        if (body.length > 32768) req.destroy()
      })
      req.on('end', () => {
        try {
          const patch = JSON.parse(body || '{}')
          const info = writeConfigPatch(patch)
          return sendJson(res, 200, { ...info, saved: true }, origin)
        } catch (e) {
          return sendJson(res, 400, { ok: false, error: String(e?.message || e) }, origin)
        }
      })
      return
    }
    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { ok: true, name: 'kimi-ocr', version: VERSION }, origin)
    }
    return sendJson(res, 404, { ok: false, error: 'not found' }, origin)
  })
  server.on('error', (e) => log('config bridge unavailable:', e?.code || e?.message || e))
  server.listen(bridgePort, '127.0.0.1', () => log(`config bridge on http://127.0.0.1:${bridgePort}`))
  return server
}

const TOOLS = [
  {
    name: 'ocr_parse',
    description:
      '对本地 PDF/图片或 http(s) 文件 URL 调用 OCR（默认云端 PaddleOCR-VL-1.8 API，可在配置中换为通用 HTTP OCR API），返回识别出的 Markdown。适用于把 PDF/扫描件/手写笔记转文字或 Markdown。',
    inputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string', description: '本地文件绝对路径（PDF/PNG/JPG 等）或 http(s) URL' },
        model: { type: 'string', description: '覆盖配置中的模型名，如 PaddleOCR-VL-1.8' },
        save: { type: 'boolean', description: '是否把结果保存到磁盘（默认按配置 output.saveToDisk）' },
        outputDir: { type: 'string', description: '覆盖保存目录' },
        mergePages: { type: 'boolean', description: '多页是否合并保存为一个 md（默认按配置）' },
        saveImages: { type: 'boolean', description: '是否下载并保存结果图片（默认按配置）' },
        optionalPayload: { type: 'object', description: '覆盖 aistudio optionalPayload，如 {"useChartRecognition": true}' },
        provider: { type: 'string', description: '临时覆盖 provider：aistudio | generic' },
      },
      required: ['source'],
      additionalProperties: false,
    },
  },
  {
    name: 'ocr_config',
    description: '查看当前 OCR 插件配置（token 脱敏）：provider、配置路径、输出目录等。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
]

function textResult(text, isError = false) {
  return { content: [{ type: 'text', text }], isError }
}

async function callTool(name, args = {}) {
  if (name === 'ocr_config') {
    const { cfg, configPath, configExists } = loadConfig()
    const info = {
      version: VERSION,
      configPath,
      configExists,
      provider: cfg.provider,
      aistudio: {
        baseUrl: cfg.aistudio.baseUrl,
        model: cfg.aistudio.model,
        tokenConfigured: Boolean(cfg.aistudio.token),
        tokenMasked: maskToken(cfg.aistudio.token),
        optionalPayload: cfg.aistudio.optionalPayload,
      },
      generic: {
        url: cfg.generic.url,
        apiKeyConfigured: Boolean(cfg.generic.apiKey),
        markdownPath: cfg.generic.markdownPath,
      },
      output: cfg.output,
    }
    return textResult(JSON.stringify(info, null, 2))
  }
  if (name === 'ocr_parse') {
    const source = String(args.source || '').trim().replace(/^"(.*)"$/, '$1')
    if (!source) return textResult('缺少参数 source', true)
    const { cfg } = loadConfig()
    const result = await runOcr({ source, cfg, overrides: args })
    const markdown = joinMarkdown(result.pages)
    const saved = await saveOutputs({ source, pages: result.pages, cfg, overrides: args })
    const blocks = [markdown]
    if (cfg.output.includeMeta) {
      const meta = {
        provider: result.meta.provider,
        model: result.meta.model,
        pages: result.pages.length,
        savedFiles: saved.saved,
      }
      blocks.push('---<kimi-ocr-meta>---\n' + JSON.stringify(meta))
    }
    return textResult(blocks.join('\n\n'))
  }
  return textResult(`未知工具: ${name}`, true)
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n')
}

async function handle(msg) {
  const { id, method, params } = msg
  const isNotification = id === undefined || id === null
  try {
    if (method === 'initialize') {
      const pv = params?.protocolVersion || '2024-11-05'
      return send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: pv,
          capabilities: { tools: {} },
          serverInfo: { name: 'kimi-ocr', version: VERSION },
        },
      })
    }
    if (method === 'notifications/initialized' || method === 'initialized') return
    if (method === 'ping') return isNotification ? undefined : send({ jsonrpc: '2.0', id, result: {} })
    if (method === 'tools/list') {
      if (isNotification) return
      return send({ jsonrpc: '2.0', id, result: { tools: TOOLS } })
    }
    if (method === 'tools/call') {
      if (isNotification) return
      try {
        const result = await callTool(params?.name, params?.arguments || {})
        return send({ jsonrpc: '2.0', id, result })
      } catch (e) {
        return send({ jsonrpc: '2.0', id, result: textResult('错误: ' + (e?.message || String(e)), true) })
      }
    }
    if (isNotification) return
    if (method === 'resources/list') return send({ jsonrpc: '2.0', id, result: { resources: [] } })
    if (method === 'prompts/list') return send({ jsonrpc: '2.0', id, result: { prompts: [] } })
    return send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } })
  } catch (e) {
    log('handler error:', e?.stack || e)
    if (!isNotification) send({ jsonrpc: '2.0', id, error: { code: -32603, message: String(e?.message || e) } })
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const t = line.trim()
  if (!t) return
  let msg
  try {
    msg = JSON.parse(t)
  } catch (e) {
    log('invalid JSON:', t.slice(0, 200))
    return
  }
  handle(msg)
})
rl.on('close', () => process.exit(0))
startConfigBridge()
log('server started v' + VERSION)
