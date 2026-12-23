/**
 * Validates every repository referenced by the SOURCE seed catalog.
 *
 * Uses a plain HTML request to github.com rather than the REST API so that
 * validation is not constrained by the 60 requests/hour unauthenticated
 * API limit. Redirects are reported so renamed repositories can be corrected.
 *
 *   node scripts/validate-catalog.mjs
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const seedPath = resolve(here, '../src/main/data/catalog.seed.json')

const CONCURRENCY = 4

const seed = JSON.parse(await readFile(seedPath, 'utf8'))

/** Marks entries whose HTML page resolved to a different repository path. */
const results = []

async function check(entry) {
  const url = `https://github.com/${entry.fullName}`
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'user-agent': 'source-catalog-validator' }
    })
    const finalUrl = response.url
    const ok = response.status === 200
    const moved = ok && !finalUrl.toLowerCase().endsWith(`/${entry.fullName.toLowerCase()}`)
    await response.arrayBuffer()
    return {
      fullName: entry.fullName,
      ok,
      status: response.status,
      movedTo: moved ? new URL(finalUrl).pathname.slice(1) : null
    }
  } catch (error) {
    return { fullName: entry.fullName, ok: false, status: 0, error: String(error.message ?? error) }
  }
}

async function runPool(items, worker, size) {
  const queue = [...items]
  const runners = Array.from({ length: size }, async () => {
    while (queue.length > 0) {
      const item = queue.shift()
      if (!item) return
      results.push(await worker(item))
    }
  })
  await Promise.all(runners)
}

const duplicates = seed.entries
  .map((e) => e.fullName)
  .filter((name, index, all) => all.indexOf(name) !== index)

await runPool(seed.entries, check, CONCURRENCY)

results.sort((a, b) => a.fullName.localeCompare(b.fullName))

const failed = results.filter((r) => !r.ok)
const moved = results.filter((r) => r.movedTo)

console.log(`Checked ${results.length} repositories`)
console.log(`  resolved  : ${results.length - failed.length}`)
console.log(`  unresolved: ${failed.length}`)
console.log(`  redirected: ${moved.length}`)

if (duplicates.length > 0) {
  console.log(`\nDuplicate entries (${duplicates.length}):`)
  for (const name of new Set(duplicates)) console.log(`  - ${name}`)
}

if (moved.length > 0) {
  console.log('\nRenamed / redirected repositories:')
  for (const r of moved) console.log(`  - ${r.fullName}  ->  ${r.movedTo}`)
}

if (failed.length > 0) {
  console.log('\nUnresolved repositories:')
  for (const r of failed) console.log(`  - ${r.fullName}  (status ${r.status}${r.error ? `, ${r.error}` : ''})`)
}

const categories = new Set()
for (const entry of seed.entries) for (const c of entry.categories) categories.add(c)

console.log(`\nCategories used: ${categories.size}`)
console.log(`Entries: ${seed.entries.length}`)

process.exitCode = failed.length > 0 ? 1 : 0
