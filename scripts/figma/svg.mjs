// 把一个界面的图层数据写成一份 SVG：Illustrator 可以直接打开，也可以拖进 Figma。
// 图标和形状是矢量，文字是活字，3D 物件是嵌进去的位图。
// 位图必须用 xlink:href 嵌入：Illustrator 和 Figma 的 SVG 导入不认 SVG 2 的 href，用了图片会整张丢掉。
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
const r2 = (n) => Math.round(n * 100) / 100
const CJK = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/

export function toSvg(screen, images) {
  let uid = 0
  const used = new Set()
  const id = (name) => {
    let base = String(name || 'layer').replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '') || 'layer'
    if (/^[\d-]/.test(base)) base = '_' + base
    let out = base
    while (used.has(out)) out = `${base}_${(uid += 1)}`
    used.add(out)
    return out
  }
  const defs = []
  const paint = (c, attr = 'fill') => `${attr}="${hex(c)}"${c.a < 1 ? ` ${attr}-opacity="${r2(c.a)}"` : ''}`
  // 四个角半径可以不一样的圆角矩形
  const rrect = (x, y, w, h, rad) => {
    const [a, b, c, d] = rad.map((v) => Math.max(0, Math.min(v, w / 2, h / 2)))
    if (a === b && b === c && c === d) return { tag: 'rect', attrs: `x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}"${a ? ` rx="${r2(a)}"` : ''}` }
    const p = `M${r2(x + a)} ${r2(y)}H${r2(x + w - b)}${b ? `A${r2(b)} ${r2(b)} 0 0 1 ${r2(x + w)} ${r2(y + b)}` : ''}V${r2(y + h - c)}${c ? `A${r2(c)} ${r2(c)} 0 0 1 ${r2(x + w - c)} ${r2(y + h)}` : ''}H${r2(x + d)}${d ? `A${r2(d)} ${r2(d)} 0 0 1 ${r2(x)} ${r2(y + h - d)}` : ''}V${r2(y + a)}${a ? `A${r2(a)} ${r2(a)} 0 0 1 ${r2(x + a)} ${r2(y)}` : ''}Z`
    return { tag: 'path', attrs: `d="${p}"` }
  }
  const shape = (x, y, w, h, rad, extra) => { const s = rrect(x, y, w, h, rad); return `<${s.tag} ${s.attrs} ${extra}/>` }
  const clipOf = (x, y, w, h, rad) => { const cid = id('clip'); const s = rrect(x, y, w, h, rad); defs.push(`<clipPath id="${cid}"><${s.tag} ${s.attrs}/></clipPath>`); return cid }
  // 字体：英文和数字用 Geist，没装就依次退到 Inter、Helvetica Neue（Mac 自带，字宽和 Geist 接近）；中文用苹方。
  // 同一行里中英文混排时拆成几段各用各的字体——整行都用苹方的话英文数字会明显变宽，挤出容器。
  const LATIN = "Geist, Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif"
  const MONO = "'SF Mono', Menlo, Monaco, Consolas, monospace"
  const HAN = "'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif"
  // 英文字体里有的字（ASCII、拉丁扩展和几个常用标点）算英文段，其余（汉字、全角标点、箭头等符号）都交给中文字体，
  // 否则 Helvetica 里没有的符号（比如 →）会显示成别的字。空格算英文段：放在段尾的空格有的软件会吞掉
  const LATIN_CH = /[\u0020-\u024F\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/
  const runs = (text) => {
    const out = []
    for (const ch of text) {
      const cjk = !LATIN_CH.test(ch)
      const last = out[out.length - 1]
      if (last && last.cjk === cjk) last.s += ch
      else out.push({ cjk, s: ch })
    }
    return out
  }
  // 一行文字：第一段带坐标，后面的段接着排
  const line = (text, x, y) => runs(text).map((r, i) => `<tspan${i === 0 ? ` x="${r2(x)}" y="${r2(y)}"` : ''}${r.cjk ? ` font-family="${HAN}"` : ''}>${esc(r.s)}</tspan>`).join('')
  const fit = (text, width, size) => {
    const cw = (ch) => (CJK.test(ch) ? size : size * 0.56)
    let total = 0
    for (const ch of text) total += cw(ch)
    if (total <= width * 1.08) return text // 估算的字宽有出入，只在明显放不下时才截断
    let w = 0
    for (let i = 0; i < text.length; i += 1) {
      w += cw(text[i])
      if (w > width - size * 0.9) return text.slice(0, i) + '…'
    }
    return text
  }

  const node = (n, ox, oy) => {
    const x = ox + n.x, y = oy + n.y
    const op = n.opacity != null && n.opacity < 1 ? ` opacity="${r2(n.opacity)}"` : ''
    if (n.t === 'text') {
      const lines = n.text.split('\n')
      const tx = n.anchor === 'C' || (n.lines > 1 && n.align === 'center') ? x + n.w / 2 : n.anchor === 'R' ? x + n.w : x
      const anchor = n.anchor === 'C' || (n.lines > 1 && n.align === 'center') ? 'middle' : n.anchor === 'R' ? 'end' : 'start'
      const top = y + (n.h - n.lines * n.lh) / 2
      const base = top + n.lh / 2 + n.size * 0.35
      const attrs = `font-family="${n.mono ? MONO : LATIN}" font-size="${n.size}" font-weight="${n.weight}" ${paint(n.color)}${n.ls ? ` letter-spacing="${r2(n.ls)}"` : ''}${n.under ? ' text-decoration="underline"' : ''} text-anchor="${anchor}"`
      if (lines.length === 1 && n.lines > 1) {
        // 浏览器自动折行的段落：按宽度粗略折行，保证打开时不会跑出容器
        const out = []; let cur = '', w = 0
        for (const ch of n.text) { const cw = CJK.test(ch) ? n.size : n.size * 0.58; if (w + cw > n.w + 1 && cur) { out.push(cur); cur = ''; w = 0 } cur += ch; w += cw }
        if (cur) out.push(cur)
        return `<text id="${id(n.name)}" ${attrs}>${out.map((l, i) => line(l, tx, base + i * n.lh)).join('')}</text>`
      }
      if (lines.length > 1) return `<text id="${id(n.name)}" ${attrs}>${lines.map((l, i) => line(l, tx, base + i * n.lh)).join('')}</text>`
      return `<text id="${id(n.name)}" ${attrs}>${line(n.trunc > 0 ? fit(n.text, n.trunc, n.size) : n.text, tx, base)}</text>`
    }
    if (n.t === 'img') {
      return `<image id="${id(n.name)}" x="${r2(x)}" y="${r2(y)}" width="${r2(n.w)}" height="${r2(n.h)}" preserveAspectRatio="xMidYMid meet" xlink:href="data:${images[n.src].mime};base64,${images[n.src].png}"${op}/>`
    }
    if (n.t === 'svg') {
      const m = n.svg.match(/^<svg([^>]*)>([\s\S]*)<\/svg>$/)
      if (!m) return ''
      const vb = (m[1].match(/viewBox="([^"]+)"/) || [])[1]
      const [vx, vy, vw, vh] = vb ? vb.split(/[ ,]+/).map(Number) : [0, 0, n.w, n.h]
      const sx = n.w / vw, sy = n.h / vh
      const root = [...m[1].matchAll(/\s(stroke-width|stroke-linecap|stroke-linejoin)="([^"]*)"/g)].map((a) => ` ${a[1]}="${a[2]}"`).join('')
      const spin = n.rot ? `rotate(${r2(n.rot)} ${r2(x + n.w / 2)} ${r2(y + n.h / 2)}) ` : ''
      return `<g id="${id(n.name)}" transform="${spin}translate(${r2(x - vx * sx)} ${r2(y - vy * sy)}) scale(${r2(sx)} ${r2(sy)})" fill="none"${root}${op}>${m[2]}</g>`
    }
    // 画框
    let out = `<g id="${id(n.name)}"${op}>`
    if (n.glow && n.fill) {
      // 模糊成一团的光晕：用从中心往外变透明的渐变椭圆代替（Illustrator 和 Figma 都不认 SVG 的模糊滤镜）
      const sg = n.glow, R = Math.min(n.w, n.h) / 2, ext = 2 * sg, total = R + ext
      const erfc = (v) => { const z = Math.abs(v), t = 1 / (1 + 0.5 * z); const e = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return v >= 0 ? e : 2 - e }
      const gid = id('glow')
      const stops = [0, 0.2, 0.4, 0.55, 0.7, 0.85, 1].map((t) => `<stop offset="${t}" stop-color="${hex(n.fill)}" stop-opacity="${t === 1 ? 0 : r2(n.fill.a * 0.5 * erfc((t * total - R) / (sg * Math.SQRT2)))}"/>`).join('')
      defs.push(`<radialGradient id="${gid}">${stops}</radialGradient>`)
      return out + `<ellipse cx="${r2(x + n.w / 2)}" cy="${r2(y + n.h / 2)}" rx="${r2(n.w / 2 + ext)}" ry="${r2(n.h / 2 + ext)}" fill="url(#${gid})"/></g>`
    }
    if (n.drops && n.drops.length && (n.fill || n.bg)) {
      // 投影：几层很淡的形状从里到外叠出渐隐的边（SVG 滤镜在 Illustrator 里不生效）。整组叫「投影」，不要可以直接删
      const K = 6
      let sh = ''
      for (const d of n.drops) {
        if (!(d.color.a > 0.004)) continue
        const half = Math.max(d.blur, 0) / 2
        for (let i = 0; i < K; i += 1) {
          const g = d.spread + half - (i * 2 * half) / (K - 1 || 1)
          const w = n.w + 2 * g, h = n.h + 2 * g
          if (w <= 0 || h <= 0) continue
          sh += shape(x + d.x - g, y + d.y - g, w, h, n.radius.map((v) => Math.max(0, v + g)), `fill="${hex(d.color)}" fill-opacity="${Math.round((d.color.a / K) * 1000) / 1000}"`)
          if (half === 0) break
        }
      }
      if (sh) out += `<g id="${id('投影')}">${sh}</g>`
    }
    if (n.fill) out += shape(x, y, n.w, n.h, n.radius, paint(n.fill))
    if (n.bg) {
      const cid = clipOf(x, y, n.w, n.h, n.radius)
      out += `<image clip-path="url(#${cid})" x="${r2(x + n.bg.x)}" y="${r2(y + n.bg.y)}" width="${r2(n.bg.w)}" height="${r2(n.bg.h)}" preserveAspectRatio="none" xlink:href="data:${images[n.bg.src].mime};base64,${images[n.bg.src].png}"/>`
    }
    const kids = n.kids.map((k) => node(k, x, y)).join('')
    if (n.clip && kids) out += `<g clip-path="url(#${clipOf(x, y, n.w, n.h, n.radius)})">${kids}</g>`
    else out += kids
    if (n.border && n.border.color) {
      const b = n.border, bw = b.t || b.b || b.l || b.r
      const dash = b.dashed ? ' stroke-dasharray="4 4"' : b.dotted ? ` stroke-dasharray="0.01 ${r2(bw * 2)}" stroke-linecap="round"` : ''
      if (b.t === b.r && b.r === b.b && b.b === b.l) out += shape(x + b.t / 2, y + b.t / 2, n.w - b.t, n.h - b.t, n.radius.map((v) => Math.max(0, v - b.t / 2)), `fill="none" ${paint(b.color, 'stroke')} stroke-width="${b.t}"${dash}`)
      else if ([b.t, b.r, b.b, b.l].filter(Boolean).length === 2 && (b.t || b.b) && (b.l || b.r)) {
        // 相邻两条边加一个圆角（比如扫码框的四个角）：画成一条带圆弧的折线
        const w = b.t || b.b, top = !!b.t, left = !!b.l
        const rad = Math.max(0, n.radius[top ? (left ? 0 : 1) : left ? 3 : 2] - w / 2)
        const ex = left ? x + w / 2 : x + n.w - w / 2, ey = top ? y + w / 2 : y + n.h - w / 2 // 拐角处
        const hx = left ? x + n.w : x, vy = top ? y + n.h : y // 两条边各自的另一头
        const dx = left ? 1 : -1, dy = top ? 1 : -1
        const sweep = (left ? 1 : 0) ^ (top ? 1 : 0) ? 1 : 0
        out += `<path d="M${r2(ex)} ${r2(vy)}V${r2(ey + dy * rad)}${rad ? `A${r2(rad)} ${r2(rad)} 0 0 ${sweep ? 0 : 1} ${r2(ex + dx * rad)} ${r2(ey)}` : ''}H${r2(hx)}" fill="none" ${paint(b.color, 'stroke')} stroke-width="${w}"${dash}/>`
      } else {
        if (b.t) out += `<line x1="${r2(x)}" y1="${r2(y + b.t / 2)}" x2="${r2(x + n.w)}" y2="${r2(y + b.t / 2)}" ${paint(b.color, 'stroke')} stroke-width="${b.t}"${dash}/>`
        if (b.b) out += `<line x1="${r2(x)}" y1="${r2(y + n.h - b.b / 2)}" x2="${r2(x + n.w)}" y2="${r2(y + n.h - b.b / 2)}" ${paint(b.color, 'stroke')} stroke-width="${b.b}"${dash}/>`
        if (b.l) out += `<line x1="${r2(x + b.l / 2)}" y1="${r2(y)}" x2="${r2(x + b.l / 2)}" y2="${r2(y + n.h)}" ${paint(b.color, 'stroke')} stroke-width="${b.l}"${dash}/>`
        if (b.r) out += `<line x1="${r2(x + n.w - b.r / 2)}" y1="${r2(y)}" x2="${r2(x + n.w - b.r / 2)}" y2="${r2(y + n.h)}" ${paint(b.color, 'stroke')} stroke-width="${b.r}"${dash}/>`
      }
    } else if (n.ring) {
      const w = n.ring.width
      out += shape(x - w / 2, y - w / 2, n.w + w, n.h + w, n.radius.map((v) => v + w / 2), `fill="none" ${paint(n.ring.color, 'stroke')} stroke-width="${w}"`)
    }
    return out + '</g>'
  }

  const body = screen.tree.map((n) => node(n, 0, 0)).join('\n')
  const bg = screen.bg ? `<rect id="${id('背景')}" width="${screen.w}" height="${screen.h}" ${paint(screen.bg)}/>` : ''
  const root = clipOf(0, 0, screen.w, screen.h, [0, 0, 0, 0])
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${screen.w}" height="${screen.h}" viewBox="0 0 ${screen.w} ${screen.h}">\n<defs>${defs.join('')}</defs>\n<g id="${id(screen.name)}" clip-path="url(#${root})">\n${bg}\n${body}\n</g>\n</svg>\n`
}
