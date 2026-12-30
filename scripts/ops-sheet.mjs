// 把 shots/ops/ 里的走查截图拼成总览图（shots/ops/sheet-N.png），每张 6 屏。
import { chromium } from 'playwright-core'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'ops')
const files = readdirSync(dir).filter((f) => /^\d\d-.*\.png$/.test(f)).sort()
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1990, height: 1290 } })
for (let i = 0; i < files.length; i += 6) {
  const group = files.slice(i, i + 6)
  await page.setContent(
    `<body style="margin:0;background:#8a94a0;display:flex;gap:8px;padding:8px;font:13px sans-serif;color:#fff">${group
      .map((f) => `<figure style="margin:0"><img width="322" src="data:image/png;base64,${readFileSync(path.join(dir, f)).toString('base64')}"><figcaption>${f}</figcaption></figure>`)
      .join('')}</body>`,
  )
  await page.screenshot({ path: path.join(dir, `sheet-${i / 6 + 1}.png`) })
}
await browser.close()
console.log(`${files.length} shots -> ${Math.ceil(files.length / 6)} sheets`)
