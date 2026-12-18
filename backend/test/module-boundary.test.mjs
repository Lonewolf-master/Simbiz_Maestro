import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const catalogueRoot = path.join(repositoryRoot, 'backend', 'src', 'modules', 'catalogue')
const boundaryCheck = path.join(repositoryRoot, 'scripts', 'check-module-boundaries.mjs')

test('module boundary check rejects direct imports between modules', async () => {
  const probeDirectory = await mkdtemp(path.join(catalogueRoot, '.boundary-probe-'))

  try {
    await writeFile(
      path.join(probeDirectory, 'probe.ts'),
      "import { liveView } from '../../health/health.view.ts'\nvoid liveView\n",
    )

    const result = spawnSync(process.execPath, [boundaryCheck], { encoding: 'utf8' })
    const output = `${result.stdout}\n${result.stderr}`

    assert.equal(result.status, 1, output)
    assert.match(output, /Cross-module implementation imports are not allowed/)
  } finally {
    await rm(probeDirectory, { recursive: true, force: true })
  }
})
