import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DEFAULTS = {
  provider: 'aistudio',
  aistudio: {
    baseUrl: 'https://paddleocr.aistudio-app.com/api/v2/ocr/jobs',
    token: '',
    model: 'PaddleOCR-VL-1.8',
    optionalPayload: {
      useDocOrientationClassify: false,
      useDocUnwarping: false,
      useChartRecognition: false,
    },
    pollIntervalMs: 3000,
    timeoutMs: 600000,
  },
  generic: {
    url: '',
    method: 'POST',
    apiKey: '',
    apiKeyHeader: 'Authorization',
    apiKeyPrefix: 'Bearer ',
    fileField: 'file',
    fields: {},
    responseType: 'json',
    markdownPath: 'data.markdown',
  },
  output: {
    saveToDisk: true,
    dir: '',
    mergePages: false,
    saveImages: false,
    includeMeta: true,
  },
  bridge: {
    port: 18897,
  },
}

export function getKimiHome() {
  if (process.env.KIMI_CODE_HOME) return process.env.KIMI_CODE_HOME
  return path.join(os.homedir(), '.kimi-code')
}

export function getConfigPath() {
  if (process.env.KIMI_OCR_CONFIG) return process.env.KIMI_OCR_CONFIG
  return path.join(getKimiHome(), 'kimi-ocr', 'config.json')
}

function mergeDeep(base, extra) {
  if (extra === null || extra === undefined) return base
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return extra
  if (typeof extra !== 'object' || Array.isArray(extra)) return extra
  const out = { ...base }
  for (const k of Object.keys(extra)) out[k] = mergeDeep(base[k], extra[k])
  return out
}

export function loadConfig() {
  const configPath = getConfigPath()
  let user = {}
  let configExists = false
  if (fs.existsSync(configPath)) {
    configExists = true
    try {
      user = JSON.parse(fs.readFileSync(configPath, 'utf8'))
    } catch (e) {
      throw new Error(`配置文件不是合法 JSON: ${configPath}: ${e.message}`)
    }
  }
  const cfg = mergeDeep(DEFAULTS, user)
  if (!cfg.output.dir) {
    cfg.output.dir = path.join(path.dirname(configPath), 'output')
  }
  if (process.env.KIMI_OCR_PROVIDER) cfg.provider = process.env.KIMI_OCR_PROVIDER
  if (process.env.KIMI_OCR_OUTPUT_DIR) cfg.output.dir = process.env.KIMI_OCR_OUTPUT_DIR
  if (process.env.PADDLEOCR_AISTUDIO_TOKEN) cfg.aistudio.token = process.env.PADDLEOCR_AISTUDIO_TOKEN
  return { cfg, configPath, configExists }
}

export function maskToken(token) {
  if (!token) return ''
  if (token.length <= 8) return '***'
  return token.slice(0, 4) + '***' + token.slice(-4)
}
