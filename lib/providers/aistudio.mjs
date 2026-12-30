import fs from 'node:fs'
import path from 'node:path'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function authHeaders(token) {
  return { Authorization: `bearer ${token}` }
}

async function submitJob(source, { baseUrl, token, model, optionalPayload }) {
  if (!token) throw new Error('aistudio.token 未配置，请在 config.json 中填写 AccessToken')
  if (source.startsWith('http://') || source.startsWith('https://')) {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileUrl: source, model, optionalPayload }),
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`提交任务失败 HTTP ${res.status}: ${text.slice(0, 500)}`)
    const jobId = JSON.parse(text)?.data?.jobId
    if (!jobId) throw new Error(`返回中缺少 jobId: ${text.slice(0, 500)}`)
    return jobId
  }
  if (!fs.existsSync(source)) throw new Error(`文件不存在: ${source}`)
  const buf = fs.readFileSync(source)
  const form = new FormData()
  form.append('model', model)
  form.append('optionalPayload', JSON.stringify(optionalPayload || {}))
  form.append('file', new Blob([buf]), path.basename(source))
  const res = await fetch(baseUrl, { method: 'POST', headers: authHeaders(token), body: form })
  const text = await res.text()
  if (!res.ok) throw new Error(`提交任务失败 HTTP ${res.status}: ${text.slice(0, 500)}`)
  const jobId = JSON.parse(text)?.data?.jobId
  if (!jobId) throw new Error(`返回中缺少 jobId: ${text.slice(0, 500)}`)
  return jobId
}

async function pollJob(jobId, { baseUrl, token, pollIntervalMs, timeoutMs }) {
  const deadline = Date.now() + timeoutMs
  while (true) {
    if (Date.now() > deadline) throw new Error(`任务 ${jobId} 超时（${timeoutMs}ms）`)
    const res = await fetch(`${baseUrl}/${jobId}`, { headers: authHeaders(token) })
    const text = await res.text()
    if (!res.ok) throw new Error(`查询任务失败 HTTP ${res.status}: ${text.slice(0, 500)}`)
    const data = JSON.parse(text)?.data || {}
    const state = data.state
    if (state === 'done') return data
    if (state === 'failed') throw new Error(`任务失败: ${data.errorMsg || text.slice(0, 500)}`)
    await sleep(pollIntervalMs)
  }
}

export async function parse({ source, cfg, overrides = {} }) {
  const a = cfg.aistudio
  const opts = {
    baseUrl: a.baseUrl,
    token: a.token,
    model: overrides.model || a.model,
    optionalPayload: { ...a.optionalPayload, ...(overrides.optionalPayload || {}) },
    pollIntervalMs: a.pollIntervalMs,
    timeoutMs: a.timeoutMs,
  }
  const jobId = await submitJob(source, opts)
  const data = await pollJob(jobId, opts)
  const jsonUrl = data?.resultUrl?.jsonUrl
  if (!jsonUrl) throw new Error('任务完成但缺少 resultUrl.jsonUrl')
  const jres = await fetch(jsonUrl)
  if (!jres.ok) throw new Error(`下载结果失败 HTTP ${jres.status}`)
  const raw = await jres.text()
  const pages = []
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean)
  for (const line of lines) {
    let obj
    try {
      obj = JSON.parse(line)
    } catch {
      continue
    }
    const lpr = obj?.result?.layoutParsingResults || []
    for (const item of lpr) {
      pages.push({
        markdown: item?.markdown?.text || '',
        images: item?.markdown?.images || {},
        outputImages: item?.outputImages || {},
      })
    }
  }
  if (!pages.length) throw new Error('结果中没有 layoutParsingResults')
  return { pages, meta: { provider: 'aistudio', model: opts.model, jobId } }
}
