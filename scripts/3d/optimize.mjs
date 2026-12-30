// 把 scripts/3d/out/*.png（Blender 渲染的母版）转成 WebP，放到 public/3d/。
// 用本机 Chrome 的画布编码，不需要额外安装图像工具。用法：node scripts/3d/optimize.mjs
import { chromium } from 'playwright-core'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const src = fileURLToPath(new URL('./out/', import.meta.url))
const dst = fileURLToPath(new URL('../../public/3d/', import.meta.url))
mkdirSync(dst, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
let total = 0
for (const f of readdirSync(src).filter((x) => x.endsWith('.png'))) {
  const b64 = readFileSync(src + f).toString('base64')
  const out = await page.evaluate(async ([data, q]) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + data
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    c.getContext('2d').drawImage(img, 0, 0)
    return c.toDataURL('image/webp', q).split(',')[1]
  }, [b64, f.startsWith('street-') || f.startsWith('track-') ? 0.84 : 0.9]) // 整幅街景是不透明的大图，压得稍重一点
  const buf = Buffer.from(out, 'base64')
  writeFileSync(dst + f.replace('.png', '.webp'), buf)
  total += buf.length
}
await browser.close()
console.log(`webp total ${(total / 1024).toFixed(0)} KB`)
