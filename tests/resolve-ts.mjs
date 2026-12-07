import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export async function resolve(specifier, context, next) {
  let spec = specifier
  if (spec.startsWith('@/')) spec = pathToFileURL(path.join(root, spec.slice(2))).href
  const relative = spec.startsWith('.') || spec.startsWith('file:')
  if (relative && !/\.[cm]?[jt]sx?$/.test(spec)) {
    const base = spec.startsWith('file:') ? spec : new URL(spec, context.parentURL).href
    for (const ext of ['.ts', '.tsx', '/index.ts']) {
      const url = base + ext
      if (existsSync(fileURLToPath(url))) return next(url, context)
    }
  }
  return next(spec, context)
}
