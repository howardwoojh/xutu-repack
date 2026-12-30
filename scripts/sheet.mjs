// Builds contact sheets (4 screenshots per image) into ./shots/sheets for quick review.
import { readdirSync, mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const dir = fileURLToPath(new URL('../shots/', import.meta.url))
const out = `${dir}sheets/`
mkdirSync(out, { recursive: true })
const files = readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1640, height: 900 } })
for (let i = 0; i < files.length; i += 4) {
  const group = files.slice(i, i + 4)
  const html = `<body style="margin:0;background:#bbb;display:flex;gap:20px;padding:10px;font:14px sans-serif">${group
    .map((f) => `<figure style="margin:0"><img width="390" src="data:image/png;base64,${readFileSync(dir + f).toString('base64')}"><figcaption>${f}</figcaption></figure>`)
    .join('')}</body>`
  await page.setContent(html)
  await page.screenshot({ path: `${out}${String(i / 4 + 1).padStart(2, '0')}.png`, clip: { x: 0, y: 0, width: 20 + group.length * 410, height: 880 } })
}
await browser.close()
console.log(Math.ceil(files.length / 4), 'sheets')
