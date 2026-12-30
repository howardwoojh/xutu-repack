// 临时：把 Illustrator 渲染的 PNG 和 App 截图逐屏对比
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const dir = process.env.CHECK || '/tmp/xutu-check'
const names = fs.readdirSync(dir).filter(f => f.endsWith('.ai.png')).map(f => f.slice(0, -7)).sort()
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1240, height: 900 } })
const res = []
for (const n of names) {
  const a = fs.readFileSync(`${dir}/${n}.app.png`).toString('base64'), i = fs.readFileSync(`${dir}/${n}.ai.png`).toString('base64')
  const r = await p.evaluate(async ({ a, i }) => {
    const load = (s) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.src = 'data:image/png;base64,' + s })
    const A = await load(a), I = await load(i)
    const w = A.naturalWidth, h = A.naturalHeight
    const px = (im) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h); return x.getImageData(0, 0, w, h).data }
    const da = px(A), di = px(I)
    let bad = 0
    // 按 8px 小格统计平均色差，忽略文字抗锯齿这种细碎差异
    const G = 8, cells = []
    for (let y = 0; y < h; y += G) for (let x = 0; x < w; x += G) {
      let s = 0, c = 0
      for (let yy = y; yy < Math.min(h, y + G); yy++) for (let xx = x; xx < Math.min(w, x + G); xx++) { const k = (yy * w + xx) * 4; s += Math.abs(da[k] - di[k]) + Math.abs(da[k + 1] - di[k + 1]) + Math.abs(da[k + 2] - di[k + 2]); c++ }
      const d = s / c / 3
      if (d > 14) { bad++; cells.push([x, y, Math.round(d)]) }
    }
    return { size: `${I.naturalWidth}x${I.naturalHeight} vs ${w}x${h}`, bad, total: Math.ceil(w / G) * Math.ceil(h / G), cells }
  }, { a, i })
  res.push({ n, ...r })
}
res.sort((x, y) => y.bad - x.bad)
for (const r of res) console.log(String(r.bad).padStart(5), (r.bad / r.total * 100).toFixed(1).padStart(5) + '%', r.n, r.size.startsWith('390x844 vs 390x844') ? '' : r.size)
// 最差的若干屏拼成对照图：App | Illustrator | 差异位置
const top = (process.env.ONLY ? res.filter(r => process.env.ONLY.split(',').includes(r.n.slice(0, r.n.indexOf('-')))) : res.slice(0, Number(process.env.TOP || 12)))
for (let k = 0; k < top.length; k += 2) {
  const part = top.slice(k, k + 2)
  const html = part.map(r => {
    const a = fs.readFileSync(`${dir}/${r.n}.app.png`).toString('base64'), i = fs.readFileSync(`${dir}/${r.n}.ai.png`).toString('base64')
    const marks = r.cells.map(([x, y]) => `<i style="position:absolute;left:${x * .7}px;top:${y * .7}px;width:5.6px;height:5.6px;background:rgba(255,0,60,.55)"></i>`).join('')
    return `<figure style="margin:0 6px;display:inline-block;vertical-align:top"><div style="white-space:nowrap"><img style="width:273px" src="data:image/png;base64,${a}"> <img style="width:273px" src="data:image/png;base64,${i}"> <span style="position:relative;display:inline-block;width:273px;height:590px;background:#fff;vertical-align:top">${marks}</span></div><figcaption style="font:12px sans-serif">${r.n} · App | Illustrator | 差异</figcaption></figure>`
  }).join('')
  const q = await b.newPage({ viewport: { width: 1720, height: 640 } })
  await q.setContent(`<body style="margin:8px;background:#ccc;white-space:nowrap">${html}</body>`); await q.waitForTimeout(600)
  await q.screenshot({ path: `${dir}/_cmp-${String(k / 2).padStart(2, '0')}.png` }); await q.close()
}
await b.close()
