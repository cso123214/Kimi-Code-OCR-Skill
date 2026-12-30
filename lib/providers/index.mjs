import fs from 'node:fs'
import path from 'node:path'
import * as aistudio from './aistudio.mjs'
import * as generic from './generic.mjs'

const PROVIDERS = { aistudio, generic }

export async function runOcr({ source, cfg, overrides = {} }) {
  const name = overrides.provider || cfg.provider
  const provider = PROVIDERS[name]
  if (!provider) throw new Error(`未知 provider: ${name}（可用: ${Object.keys(PROVIDERS).join(', ')}）`)
  return provider.parse({ source, cfg, overrides })
}
