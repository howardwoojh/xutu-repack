import { readFile, writeFile } from 'node:fs/promises'

const blueprintUrl = new URL('../figma-plugin/blueprints.generated.js', import.meta.url)
const runtimeUrl = new URL('../figma-plugin/code.js', import.meta.url)
const outputUrl = new URL('../figma-plugin/code.all-editable.js', import.meta.url)

const [blueprints, runtime] = await Promise.all([
  readFile(blueprintUrl, 'utf8'),
  readFile(runtimeUrl, 'utf8'),
])

await writeFile(outputUrl, `${blueprints}\n${runtime}`)
console.log(`Built Figma sync runtime: ${outputUrl.pathname}`)
