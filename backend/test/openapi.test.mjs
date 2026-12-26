import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { createOpenApiDocument } from '../dist/platform/http/openapi.js'

const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sourceFiles(path.join(dir, entry.name)) : entry.name.endsWith('.ts') ? [path.join(dir, entry.name)] : [],
  )
}

/** Every `router.<method>('<path>'` registration, as `method /path/{}` (parameter names ignored). */
function mountedRoutes() {
  const routes = new Set()
  for (const file of sourceFiles(srcRoot)) {
    const source = readFileSync(file, 'utf8')
    for (const match of source.matchAll(/router\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/g)) {
      routes.add(`${match[1]} ${match[2].replace(/:\w+/g, '{}')}`)
    }
  }
  return routes
}

test('Swagger documents every mounted API route', () => {
  const document = createOpenApiDocument()
  const documented = new Set(
    Object.entries(document.paths).flatMap(([route, operations]) =>
      Object.keys(operations).map((method) => `${method} ${route.replace(/\{\w+\}/g, '{}')}`),
    ),
  )
  const routes = mountedRoutes()
  assert.ok(routes.size > 100, `expected the route scan to find the API surface, found ${routes.size}`)
  const missing = [...routes].filter((route) => !documented.has(route)).sort()
  assert.deepEqual(missing, [], `add these routes to src/platform/http/openapi.ts: ${missing.join(', ')}`)
})

test('Swagger exposes query parameters for the new feed and reply endpoints', () => {
  const { paths } = createOpenApiDocument()
  const names = (route, method) => (paths[route][method].parameters ?? []).map((parameter) => parameter.name)
  assert.deepEqual(names('/comments/{id}/replies', 'get'), ['id', 'page', 'limit'])
  assert.ok(names('/statuses', 'get').includes('store_id'))
  assert.ok(names('/stores', 'get').includes('sort'))
  assert.equal(paths['/comments/{id}/replies'].post.security[0].bearerAuth.length, 0)
})
