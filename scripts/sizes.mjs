// Renders key screens at several device sizes into one comparison image (./shots/sizes.png).
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
const BASE = process.env.BASE ?? 'http://127.0.0.1:5173/'
const out = fileURLToPath(new URL('../shots/', import.meta.url))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const shots = []
const overflow = []
for (const [name, w, h] of [['android-360', 360, 740], ['iphone-430', 430, 932], ['desktop', 1280, 900]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  await page.goto(BASE)
  await page.getByRole('button', { name: '以消费者身份进入' }).click()
  await page.getByText('跳过').click(); await page.getByText('进入续途').click()
  await page.goto(`${BASE}#/map`); await page.getByText('允许使用位置').click()
  for (const route of ['/', '/map', '/scan/RP-B-240817/info', '/rewards', '/impact/platform', '/packages/RP-B-240817', '/deposit', '/credit', '/deposit/new', '/community', '/profile', '/station/s01', '/scan']) {
    await page.goto(`${BASE}#${route}`); await page.waitForTimeout(350)
    const bad = await page.evaluate(() => {
      const phone = document.getElementById('phone').getBoundingClientRect()
      return [...document.querySelectorAll('#phone *')].filter((el) => {
        if (el.closest('.overflow-x-auto') || el.closest('[class*="will-change-transform"]')) return false
        const r = el.getBoundingClientRect()
        return r.width > 0 && (r.right > phone.right + 1 || r.left < phone.left - 1)
      }).slice(0, 3).map((el) => `${el.tagName}.${String(el.className).slice(0, 50)}`)
    })
    if (bad.length) overflow.push(`${name} ${route}: ${bad.join(' | ')}`)
    if (['/', '/map', '/rewards'].includes(route)) shots.push({ name: `${name} ${route}`, w, b64: (await page.screenshot()).toString('base64') })
  }
  await ctx.close()
}
const page = await browser.newPage({ viewport: { width: 1700, height: 1900 } })
await page.setContent(`<body style="margin:0;background:#bbb;display:flex;flex-wrap:wrap;gap:16px;padding:10px;font:13px sans-serif;align-items:flex-start">${shots.map((s) => `<figure style="margin:0"><img width="${s.w > 500 ? 760 : s.w * 0.72}" src="data:image/png;base64,${s.b64}"><figcaption>${s.name}</figcaption></figure>`).join('')}</body>`)
await page.screenshot({ path: `${out}sizes.png`, fullPage: true })
await browser.close()
console.log('horizontal overflow:', overflow.length ? overflow : 'none')
