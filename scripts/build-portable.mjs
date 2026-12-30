import { spawnSync } from 'node:child_process'
import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { extname, join, relative, resolve, sep } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const outDir = join(root, 'portable')
const publicDir = join(root, 'public')

const vite = spawnSync(
  process.execPath,
  [join(root, 'node_modules/vite/bin/vite.js'), 'build', '--config', 'vite.portable.config.ts'],
  { cwd: root, stdio: 'inherit' },
)

if (vite.status !== 0) process.exit(vite.status ?? 1)

const mime = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

async function walk(dir) {
  const files = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...await walk(path))
    else files.push(path)
  }
  return files
}

const assets = {}
for (const file of await walk(publicDir)) {
  const type = mime[extname(file).toLowerCase()]
  if (!type) continue
  const key = relative(publicDir, file).split(sep).join('/')
  assets[key] = `data:${type};base64,${(await readFile(file)).toString('base64')}`
}

const htmlPath = join(outDir, 'index.html')
let html = await readFile(htmlPath, 'utf8')
const payload = JSON.stringify(assets).replaceAll('<', '\\u003c')
html = html.replace('</head>', `<script>window.__XUTU_ASSETS__=${payload}</script></head>`)

for (const entry of await readdir(outDir, { withFileTypes: true })) {
  if (entry.name !== 'index.html') await rm(join(outDir, entry.name), { recursive: true, force: true })
}

const finalPath = join(outDir, 'XUTU-Repack-Portable.html')
await writeFile(finalPath, html)
await rm(htmlPath)
console.log(`Portable HTML written to ${finalPath}`)
