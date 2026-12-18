import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const modulesRoot = path.join(repositoryRoot, 'backend', 'src', 'modules')
const sourceExtensions = new Set(['.ts', '.tsx', '.js', '.mjs'])
const importPattern = /(?:from\s*|import\s*)['"]([^'"]+)['"]/g
const violations = []

async function findSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...await findSourceFiles(fullPath))
    } else if (sourceExtensions.has(path.extname(entry.name))) {
      files.push(fullPath)
    }
  }

  return files
}

if (!(await readdir(modulesRoot, { withFileTypes: true })).length) {
  console.log('No business modules exist yet; boundary check passed.')
  process.exit(0)
}

const moduleNames = (await readdir(modulesRoot, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

for (const moduleName of moduleNames) {
  const moduleRoot = path.join(modulesRoot, moduleName)

  for (const sourceFile of await findSourceFiles(moduleRoot)) {
    const source = await readFile(sourceFile, 'utf8')
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1]
      if (!specifier.startsWith('.')) continue

      const resolvedPath = path.resolve(path.dirname(sourceFile), specifier)
      const relativePath = path.relative(modulesRoot, resolvedPath)
      const importedModule = relativePath.split(path.sep)[0]

      if (moduleNames.includes(importedModule) && importedModule !== moduleName) {
        violations.push(`${path.relative(repositoryRoot, sourceFile)} imports ${specifier}`)
      }
    }
  }
}

if (violations.length) {
  console.error('Cross-module implementation imports are not allowed:')
  for (const violation of violations) console.error(`- ${violation}`)
  process.exitCode = 1
} else {
  console.log(`Module boundaries passed for: ${moduleNames.join(', ')}`)
}
