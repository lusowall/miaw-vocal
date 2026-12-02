import {build} from 'esbuild'
import {readdir, readFile, writeFile} from 'node:fs/promises'
import {join, relative, sep} from 'node:path'

// Pas minifié : si Chrome affiche une erreur, le code reste lisible.
const common = {bundle: true, format: 'iife', target: 'chrome116', legalComments: 'none', minify: false}

await build({...common, entryPoints: ['src/offscreen.js'], outfile: 'extension/offscreen.js'})
await build({...common, entryPoints: ['test/fake-ext.js'], outfile: 'test/fake-ext.bundle.js'})

// files.json : la liste que la mise à jour automatique télécharge depuis le dépôt.
async function list(dir) {
  const out = []
  for (const e of await readdir(dir, {withFileTypes: true})) {
    const p = join(dir, e.name)
    if (e.isDirectory()) out.push(...(await list(p)))
    else out.push(relative('extension', p).split(sep).join('/'))
  }
  return out
}
const {version} = JSON.parse(await readFile('extension/manifest.json', 'utf8'))
const files = (await list('extension')).filter(f => f !== 'files.json').sort()
await writeFile('extension/files.json', `${JSON.stringify({version, files}, null, 2)}\n`)
console.log(`build ok · v${version} · ${files.length} fichiers`)
