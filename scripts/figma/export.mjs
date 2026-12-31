// 把消费者端、商家端、快递公司端全部页面的第一屏导出成 Figma 插件（figma-xutu/code.js）和一组 SVG。
// 用法：开发服务器运行时执行 BASE=http://127.0.0.1:<端口>/ node scripts/figma/export.mjs
// ROWS 里的页面各导出第一屏；另外自动导出每页的其他页签、别的数据状态、空状态，以及下拉后的完整长页。
// SVG 按类别分文件夹写到 figma-xutu/svg/ 下。CHECK=目录 时另存 App 截图并打印没有照样翻译的效果，用来核对。
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { mkdir, readdir, rm } from 'node:fs/promises'
import { toSvg } from './svg.mjs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:3001/'
const OUT = new URL('../../figma-xutu/code.js', import.meta.url)
const PLUGIN = new URL('./plugin.js', import.meta.url)

// 每一行是 Figma 里的一排。路由里的 <pending> <returned> <coupon> 会换成演示数据里对应的编号。
// 演示控制台（/demo）是原型自己的调试工具，不是 App 的设计，不导出。
const ROWS = [
  ['一级界面', [['首页', '/'], ['网点', '/map'], ['扫码归还', '/scan'], ['兑换', '/rewards'], ['我的', '/profile']]],
  ['进入', []], // 身份选择和引导页在进入 App 的过程中顺手截取，见下面
  ['网点', [['网点列表', '/map', '列表'], ['搜索网点', '/map/search'], ['网点详情', '/station/s01'], ['收藏的网点', '/favorites'], ['消息通知', '/notifications']]],
  ['归还流程', [['包装信息', '/scan/<pending>/info'], ['归还指引', '/scan/<pending>/guide'], ['选择网点', '/scan/<pending>/station'], ['归还确认', '/scan/<pending>/confirm/s01'], ['归还成功', '/scan/<returned>/success'], ['积分到账', '/scan/<returned>/points']]],
  ['兑换与积分', [['商品详情', '/rewards/r01'], ['兑换确认', '/rewards/r01/confirm'], ['兑换成功', '/redeemed/<coupon>'], ['我的优惠券', '/coupons'], ['优惠券详情', '/coupons/<coupon>'], ['积分明细', '/points'], ['会员等级', '/tiers'], ['积分规则', '/rules']]],
  ['包装与押金', [['我的包装', '/packages'], ['包装详情', '/packages/<pending>'], ['包装追踪', '/packages/<pending>/tracking'], ['归还申诉', '/packages/<pending>/appeal'], ['押金与免押', '/deposit'], ['领用循环袋', '/deposit/new'], ['平台免押', '/credit']]],
  ['环保与社区', [['环保贡献', '/impact'], ['平台数据', '/impact/platform'], ['计算口径', '/impact/method'], ['合作商家', '/partners'], ['商家详情', '/partners/hemu'], ['社区活动', '/community'], ['挑战详情', '/challenge/season'], ['排行榜', '/leaderboard'], ['邀请好友', '/invite'], ['团队挑战', '/team']]],
  ['我的', [['编辑资料', '/profile/edit'], ['环保成就', '/achievements'], ['回收记录', '/history'], ['客服与反馈', '/support'], ['设置', '/settings']]],
  // 商家端和快递公司端：第三项是进页面后要点的页签或按钮（同一页的另一个状态）
  ['商家端', [
    ['总览', '/biz/merchant/overview'],
    ['订单 · 待绑定', '/biz/merchant/orders', /^待绑定/],
    ['订单 · 已绑袋', '/biz/merchant/orders', /^已绑袋/],
    ['订单 · 异常', '/biz/merchant/orders', /^异常/],
    ['资产 · 库存状态', '/biz/merchant/assets', /^库存状态/],
    ['资产 · 区域回流', '/biz/merchant/assets', /^区域回流/],
    ['我的', '/biz/merchant/me'],
  ]],
  ['快递公司端', [
    ['任务', '/biz/courier/tasks'],
    ['扫码', '/biz/courier/scan'],
    ['扫码 · 已识别', '/biz/courier/scan', /模拟扫码/],
    ['网点', '/biz/courier/stations'],
    ['数据', '/biz/courier/data'],
  ]],
  // 弹层：从页面底部升起的面板。第三项可以是一串步骤：按钮名（字符串或正则）、等待的毫秒数、或一个函数
  ['弹层-消费者端', [
    ['首页 · 语音助手', '/', '语音助手'],
    ['扫码归还 · 手动输入', '/scan', /手动输入/],
    ['扫码归还 · 识别成功', '/scan', [(page, ids) => page.locator('#phone button', { hasText: ids.pending }).first(), 1400]],
    ['扫码归还 · 无效二维码', '/scan', [/^无效二维码$/, 1400]],
    ['扫码归还 · 已归还的包装', '/scan', [/^已归还的包装$/, 1400]],
    ['扫码归还 · 他人的包装', '/scan', [/^他人的包装$/, 1400]],
    ['兑换 · 筛选和排序', '/rewards', /^筛选和排序/],
    ['包装详情 · 包装二维码', '/packages/<pending>', '查看包装二维码'],
    ['回收记录 · 记录详情', '/history', [(page) => page.locator('#phone button', { hasText: /RP-/ }).first()]],
  ]],
  ['弹层-商家端', [
    ['总览 · 选袋校验', '/biz/merchant/overview', /选袋校验/],
    ['订单 · 扫码绑定', '/biz/merchant/orders', [/^待绑定/, 300, /^扫码绑定$/]],
    ['资产 · 申领补货', '/biz/merchant/assets', [/^库存状态/, 300, /申领补货/]],
    ['我的 · 异常定责', '/biz/merchant/me', /异常定责/],
  ]],
]

// 同一个页面换一份数据时的样子（消费者端）。<pkg_状态> <coupon_状态> 换成演示数据里处于该状态的编号
const MORE = [
  ['网点 · 点开网点卡', '/map', [(page) => page.locator('#phone button[aria-label^="演示驿站 · 梧桐里店"]').first()]],
  ['网点详情 · 智能回收柜', '/station/s02'],
  ['网点详情 · 社区回收站（容量有限）', '/station/s03'],
  ['网点详情 · 便利店', '/station/s04'],
  ['网点详情 · 邮政网点', '/station/s05'],
  ['网点详情 · 驿站（已满）', '/station/s06'],
  ['网点详情 · 便利店（已关闭）', '/station/s08'],
  ['归还确认 · 自助回收柜', '/scan/<pending>/confirm/s02'],
  ['包装详情 · 已发货', '/packages/<pkg_shipped>'],
  ['包装详情 · 已签收', '/packages/<pkg_delivered>'],
  ['包装详情 · 归还确认中', '/packages/<pkg_returning>'],
  ['包装详情 · 已归还', '/packages/<pkg_returned>'],
  ['包装详情 · 清洁中', '/packages/<pkg_cleaning>'],
  ['包装详情 · 可再次投放', '/packages/<pkg_ready>'],
  ['包装追踪 · 已发货', '/packages/<pkg_shipped>/tracking'],
  ['包装追踪 · 归还确认中', '/packages/<pkg_returning>/tracking'],
  ['包装追踪 · 已归还', '/packages/<pkg_returned>/tracking'],
  ['优惠券详情 · 可使用', '/coupons/<coupon_unused>'],
  ['优惠券详情 · 已使用', '/coupons/<coupon_used>'],
  ['商品详情 · 已兑完', '/rewards/r12'],
  ['商品详情 · 公益捐赠', '/rewards/r16'],
  ['商家详情 · 山野集', '/partners/shanye'],
  ['商家详情 · 栖木', '/partners/qimu'],
  ['商家详情 · 青柠', '/partners/qingning'],
]
// 没有数据时的样子（消费者端）。先把演示数据里的包装、积分、优惠券、通知等清空再读
const EMPTY = [
  ['首页', '/'], ['我的包装', '/packages'], ['优惠券', '/coupons'], ['积分明细', '/points'], ['兑换', '/rewards'], ['回收记录', '/history'],
  ['消息通知', '/notifications'], ['收藏的网点', '/favorites'], ['我的', '/profile'], ['扫码归还', '/scan'], ['环保贡献', '/impact'], ['环保成就', '/achievements'],
  ['押金与免押', '/deposit'], ['包装不存在', '/packages/RP-B-000000'],
  ['搜索网点 · 无结果', '/map/search', [async (page) => { await page.locator('#phone input').first().fill('不存在的地方'); return null }, 500]],
]

// route 为 null 时不跳转，直接读当前画面；click 是进页面后要先点一下的按钮（比如地图切到列表）
async function capture(page, name, route, click, ids) {
  if (route != null) {
    await page.goto(`${BASE}#${route}`)
    await page.waitForTimeout(900)
    const hash = await page.evaluate(() => location.hash.slice(1))
    if (hash !== route) console.warn(`  ! ${name}: 打开 ${route} 后被转到了 ${hash}`)
    if (click) {
      for (const step of Array.isArray(click) ? click : [click]) {
        if (typeof step === 'number') { await page.waitForTimeout(step); continue }
        const target = typeof step === 'function' ? await step(page, ids) : page.getByRole('button', { name: step }).first()
        // 用元素自己的 click：按钮在第一屏以下时也不会把页面滚下去。函数步骤自己做完了动作就返回 null
        if (target) await target.evaluate((el) => el.click())
      }
      await page.waitForTimeout(600)
      // 点击后弹出的临时提示（2.4 秒自动消失）不属于界面本身，等它消失再读
      await page.locator('[role="status"][aria-live="polite"]').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
    }
  } else await page.waitForTimeout(500)
  await page.evaluate(() => document.fonts.ready)

  const screen = await page.evaluate(({ name, route }) => {
    const phone = document.getElementById('phone')
    if (!phone) throw new Error(`Missing #phone for ${route}`)
    const base = phone.getBoundingClientRect()
    const round = (n) => Math.round(n * 100) / 100
    const num = (v, d = 0) => { const x = Number.parseFloat(v); return Number.isFinite(x) ? x : d }

    // 任意 CSS 颜色 → {r,g,b,a}（0–1）。rgb()/rgba()、color(srgb …) 直接解析，其余用画布兜底
    const cache = new Map()
    const cv = document.createElement('canvas'); cv.width = cv.height = 1
    const cx = cv.getContext('2d', { willReadFrequently: true })
    const color = (value) => {
      if (!value || value === 'transparent' || value === 'none') return null
      if (cache.has(value)) return cache.get(value)
      let out = null
      let m = value.match(/^rgba?\(([^)]+)\)$/)
      if (m) {
        const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
        out = { r: p[0] / 255, g: p[1] / 255, b: p[2] / 255, a: p.length > 3 ? p[3] : 1 }
      } else if ((m = value.match(/^color\(srgb ([^)]+)\)$/))) {
        const p = m[1].split(/[ /]+/).filter(Boolean).map(Number)
        out = { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }
      } else {
        cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = value; cx.fillRect(0, 0, 1, 1)
        const d = cx.getImageData(0, 0, 1, 1).data
        out = { r: d[0] / 255, g: d[1] / 255, b: d[2] / 255, a: d[3] / 255 }
      }
      if (!out || !(out.a > 0.005) || ![out.r, out.g, out.b].every(Number.isFinite)) out = null
      else out = { r: Math.min(1, Math.max(0, out.r)), g: Math.min(1, Math.max(0, out.g)), b: Math.min(1, Math.max(0, out.b)), a: Math.min(1, out.a) }
      cache.set(value, out)
      return out
    }
    const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')

    const inView = (r) => r.bottom > base.top + 0.5 && r.top < base.bottom - 0.5 && r.right > base.left + 0.5 && r.left < base.right - 0.5
    const box = (r, pr) => ({ x: round(r.left - pr.left), y: round(r.top - pr.top), w: round(r.width), h: round(r.height) })
    const snippet = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 18)

    // SVG：把 CSS 里的颜色、线宽写成属性，Figma 才能照着画成可编辑的矢量
    const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan'])
    const svgOf = (el) => {
      const clone = el.cloneNode(true)
      const src = [el, ...el.querySelectorAll('*')]
      const dst = [clone, ...clone.querySelectorAll('*')]
      const drop = []
      src.forEach((s, i) => {
        const d = dst[i]
        const st = getComputedStyle(s)
        const tag = s.tagName.toLowerCase()
        if (i > 0 && (st.display === 'none' || st.visibility === 'hidden')) { drop.push(d); return }
        if (SHAPES.has(tag)) {
          const f = color(st.fill)
          if (f) { d.setAttribute('fill', hex(f)); if (f.a < 1) d.setAttribute('fill-opacity', String(round(f.a * num(st.fillOpacity, 1)))); else if (num(st.fillOpacity, 1) < 1) d.setAttribute('fill-opacity', st.fillOpacity) } else d.setAttribute('fill', 'none')
          const k = color(st.stroke)
          if (k && num(st.strokeWidth) > 0) {
            d.setAttribute('stroke', hex(k))
            d.setAttribute('stroke-width', String(num(st.strokeWidth)))
            const so = k.a * num(st.strokeOpacity, 1)
            if (so < 1) d.setAttribute('stroke-opacity', String(round(so)))
            d.setAttribute('stroke-linecap', st.strokeLinecap)
            d.setAttribute('stroke-linejoin', st.strokeLinejoin)
            if (st.strokeDasharray && st.strokeDasharray !== 'none') d.setAttribute('stroke-dasharray', st.strokeDasharray.replace(/px/g, ''))
          } else d.setAttribute('stroke', 'none')
          if (tag === 'text') { d.setAttribute('font-size', String(num(st.fontSize, 12))); d.setAttribute('font-family', 'PingFang SC'); d.setAttribute('font-weight', st.fontWeight) }
        }
        if (num(st.opacity, 1) < 1) d.setAttribute('opacity', st.opacity)
        d.removeAttribute('class'); d.removeAttribute('style')
        for (const a of [...d.attributes]) if (a.name.startsWith('aria-') || a.name.startsWith('data-') || a.name === 'role' || a.name === 'focusable') d.removeAttribute(a.name)
      })
      drop.forEach((d) => d.remove())
      const r = el.getBoundingClientRect()
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      clone.setAttribute('width', String(round(r.width)))
      clone.setAttribute('height', String(round(r.height)))
      if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${num(el.getAttribute('width'), r.width)} ${num(el.getAttribute('height'), r.height)}`)
      clone.setAttribute('fill', 'none'); clone.removeAttribute('stroke'); clone.removeAttribute('stroke-width'); clone.removeAttribute('stroke-linecap'); clone.removeAttribute('stroke-linejoin')
      return clone.outerHTML
    }
    const svgName = (el) => {
      const lucide = [...el.classList].find((c) => c.startsWith('lucide-'))
      if (lucide) return `图标 · ${lucide.slice(7)}`
      if (el.getAttribute('viewBox') === '0 0 60 60') return '续途 Logo'
      return el.getAttribute('aria-label') ? `矢量图 · ${el.getAttribute('aria-label')}` : '矢量图'
    }

    const shadows = (value) => {
      const out = { ring: null, drops: [] }
      if (!value || value === 'none') return out
      for (const part of value.split(/,(?![^(]*\))/)) {
        const s = part.trim()
        const cm = s.match(/(rgba?\([^)]+\)|color\([^)]+\)|oklab\([^)]+\)|oklch\([^)]+\)|#[0-9a-f]+)/i)
        const c = cm ? color(cm[1]) : null
        const rest = cm ? s.replace(cm[1], '') : s
        if (/inset/.test(rest) || !c) continue
        const n = rest.trim().split(/\s+/).map((v) => num(v))
        const [x = 0, y = 0, blur = 0, spread = 0] = n
        if (x === 0 && y === 0 && blur === 0 && spread > 0) { if (!out.ring) out.ring = { color: c, width: spread } }
        else if (blur > 0 || x || y) out.drops.push({ color: c, x, y, blur, spread })
      }
      return out
    }

    const textStyle = (st) => ({
      color: color(st.color),
      size: num(st.fontSize, 14),
      weight: Number(st.fontWeight) || 400,
      lh: st.lineHeight === 'normal' ? round(num(st.fontSize, 14) * 1.25) : num(st.lineHeight),
      ls: st.letterSpacing === 'normal' ? 0 : num(st.letterSpacing),
      align: st.textAlign,
      mono: /mono/i.test(st.fontFamily) || undefined,
      under: /underline/.test(st.textDecorationLine || '') || undefined,
    })
    // 文字：位置取实际字形所在的范围；记下它在容器里是靠左、居中还是靠右，Figma 里字宽略有出入时也能对齐
    const pushText = (out, text, r, pr, st, holder) => {
      const value = String(text || '').replace(/\s+/g, ' ').trim()
      if (!value || r.width < 0.3 || r.height < 0.3 || !inView(r)) return
      const s = textStyle(st)
      if (!s.color) return
      const lines = Math.max(1, Math.round(r.height / s.lh))
      let anchor = s.align === 'center' ? 'C' : s.align === 'right' || s.align === 'end' ? 'R' : 'L'
      let trunc = 0
      if (holder) {
        const hr = holder.getBoundingClientRect()
        const hs = getComputedStyle(holder)
        const cl = hr.left + num(hs.paddingLeft) + num(hs.borderLeftWidth), crr = hr.right - num(hs.paddingRight) - num(hs.borderRightWidth)
        const gl = r.left - cl, gr = crr - r.right
        if (anchor === 'L' && lines === 1) { if (gl > 1.5 && Math.abs(gl - gr) < 1.5) anchor = 'C'; else if (gl > 2 && Math.abs(gr) < 1) anchor = 'R' }
        let e = holder
        for (let i = 0; i < 3 && e && e !== phone; i += 1, e = e.parentElement) {
          const es = getComputedStyle(e)
          if (es.textOverflow === 'ellipsis' && es.overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1) { trunc = round(e.getBoundingClientRect().right - num(es.paddingRight) - r.left); break }
        }
      }
      out.push({ t: 'text', name: snippet(value), text: value, ...box(r, pr), lines, anchor, trunc, ...s })
    }

    // 体检：记下这一屏里用到、但导出时没有照样翻译的效果，导出结束后汇总打印
    const fx = []
    const note = (kind, el) => fx.push(`${kind} @ ${el.tagName.toLowerCase()}.${String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className).split(/\s+/).slice(0, 6).join('.')}`)
    const probe = (el, st, tag) => {
      if (st.filter && st.filter !== 'none' && tag !== 'img' && !/^blur\([\d.]+px\)$/.test(st.filter) && !/url\(/.test(st.backgroundImage || '')) note(`filter ${st.filter}`, el)
      if (st.backdropFilter && st.backdropFilter !== 'none') note(`backdrop ${st.backdropFilter}`, el)
      if (st.mixBlendMode && st.mixBlendMode !== 'normal') note(`blend ${st.mixBlendMode}`, el)
      const mask = st.maskImage || st.webkitMaskImage
      if (mask && mask !== 'none') note('mask', el)
      if (st.backgroundImage && st.backgroundImage.includes('gradient') && !st.backgroundImage.startsWith('repeating-linear-gradient(')) note(`gradient ${st.backgroundImage.slice(0, 150)} size ${st.backgroundSize}`, el)
      if (st.rotate && st.rotate !== 'none' && tag !== 'svg') note(`rotate ${st.rotate}`, el)
      if (st.scale && st.scale !== 'none') note(`scale ${st.scale}`, el)
      if (st.transform && st.transform !== 'none') {
        const m = st.transform.match(/^matrix\(([^)]+)\)$/)
        const v = m ? m[1].split(',').map(Number) : null
        if (!v || Math.abs(v[0] - 1) > 0.01 || Math.abs(v[3] - 1) > 0.01 || Math.abs(v[1]) > 0.01 || Math.abs(v[2]) > 0.01) note(`transform ${st.transform.slice(0, 40)}`, el)
      }
      if (st.animationName && st.animationName !== 'none') note(`animation ${st.animationName}`, el)
      if (/inset/.test(st.boxShadow || '')) note('inset-shadow', el)
      if (st.textTransform && st.textTransform !== 'none' && el.childNodes.length && [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) note(`text-transform ${st.textTransform}`, el)
      if (/line-through/.test(st.textDecorationLine || '')) note(`text-decoration ${st.textDecorationLine}`, el)
      if (tag === 'img' && st.objectFit && !['fill', 'contain', 'cover'].includes(st.objectFit)) note(`object-fit ${st.objectFit}`, el)
      for (const pe of ['::before', '::after']) {
        const ps = getComputedStyle(el, pe)
        if (ps.content && ps.content !== 'none' && ps.content !== 'normal' && ps.display !== 'none') note(`pseudo ${pe} ${ps.content.slice(0, 12)}`, el)
      }
    }

    // 一段文字（可以是相邻的几个文字节点）按浏览器实际的折行拆成一行一行，每行的位置取这一行里第一个字到最后一个字。
    // 这样换到别的软件、别的字体也不会重新折行；逐字取位置是因为文字节点开头的空格也占宽度，按整段取会偏左
    const linesOf = (nodes) => {
      const range = document.createRange()
      const rows = []; let cur = null
      for (const nd of nodes) {
        const text = nd.textContent
        for (let i = 0; i < text.length; i += 1) {
          const ch = text[i]
          // 空白不参与定位：行首行尾的空白直接丢掉，中间的留一个空格
          if (/\s/.test(ch)) { if (cur && cur.text && !cur.text.endsWith(' ')) cur.text += ' '; continue }
          range.setStart(nd, i); range.setEnd(nd, i + 1)
          const cr = range.getClientRects()[0]
          if (!cr || cr.width < 0.01) continue
          if (!cur || Math.abs(cr.top - cur.t) > cr.height * 0.5) { cur = { text: '', l: cr.left, r: cr.right, t: cr.top, b: cr.bottom }; rows.push(cur) }
          cur.text += ch; cur.l = Math.min(cur.l, cr.left); cur.r = Math.max(cur.r, cr.right); cur.b = Math.max(cur.b, cr.bottom)
        }
      }
      return rows.map((o) => ({ text: o.text.trim(), r: new DOMRect(o.l, o.t, o.r - o.l, o.b - o.t) }))
    }
    // 多行文字：各行对得齐（同左、同中或同右）就合成一个带换行的文字图层；
    // 第一行接在别的字后面（比如加粗的开头后面跟正文）就一行一个图层，各放各的位置
    const pushLines = (out, list, pr, st, holder) => {
      const rows = list.filter((l) => l.text.replace(/\s+/g, '') && l.r.width > 0.3 && l.r.height > 0.3)
      if (!rows.length) return
      if (rows.length === 1) { pushText(out, rows[0].text, rows[0].r, pr, st, holder); return }
      const s = textStyle(st)
      if (!s.color) return
      const anchor = s.align === 'center' ? 'C' : s.align === 'right' || s.align === 'end' ? 'R' : 'L'
      const at = rows.map((l) => (anchor === 'C' ? l.r.left + l.r.width / 2 : anchor === 'R' ? l.r.right : l.r.left))
      const union = { left: Math.min(...rows.map((l) => l.r.left)), top: rows[0].r.top, right: Math.max(...rows.map((l) => l.r.right)), bottom: rows[rows.length - 1].r.bottom }
      union.width = union.right - union.left; union.height = union.bottom - union.top
      if (Math.max(...at) - Math.min(...at) > 2.5 || !inView(union)) { rows.forEach((l) => pushText(out, l.text, l.r, pr, st, null)); return }
      const text = rows.map((l) => l.text.replace(/[ \t\r\f\n]+/g, ' ').trim()).join('\n')
      out.push({ t: 'text', name: snippet(text), text, ...box(union, pr), lines: rows.length, anchor, trunc: 0, ...s })
    }

    const SEMANTIC = { a: '链接', button: '按钮', nav: '导航', header: '顶栏', section: '区块', article: '卡片', li: '列表项', label: '表单项', form: '表单' }
    const images = new Set()

    const walk = (el, out, pr) => {
      if (!(el instanceof Element)) return
      const st = getComputedStyle(el)
      if (st.display === 'none' || st.visibility === 'hidden' || num(st.opacity, 1) <= 0.005) return
      const r = el.getBoundingClientRect()
      const tag = el.tagName.toLowerCase()
      if (st.display === 'contents' || r.width <= 0.3 || r.height <= 0.3) { for (const c of el.children) walk(c, out, pr); return }
      if (!inView(r)) return
      const opacity = num(st.opacity, 1)
      probe(el, st, tag)

      // 旋转（比如展开后箭头朝上）：位置按没旋转时的大小算，再记下角度
      const rot = st.rotate && st.rotate !== 'none' ? num(st.rotate) % 360 : 0
      if (tag === 'svg') {
        let b = box(r, pr)
        if (rot && rot % 180 !== 0) { const w0 = num(st.width, r.width), h0 = num(st.height, r.height); b = { x: round(r.left + r.width / 2 - w0 / 2 - pr.left), y: round(r.top + r.height / 2 - h0 / 2 - pr.top), w: round(w0), h: round(h0) } }
        out.push({ t: 'svg', name: svgName(el), ...b, svg: svgOf(el), opacity, rot: rot || undefined })
        return
      }
      if (tag === 'img') {
        const path = el.getAttribute('src') || ''
        // 图片上的滤镜（灰度、提亮）直接做进图片里，键名是「路径#滤镜」
        const src = st.filter && st.filter !== 'none' ? `${path}#${st.filter}` : path
        images.add(src)
        const name = `3D · ${path.split('/').pop().replace(/\.\w+$/, '')}`
        if (st.objectFit === 'cover') {
          // 铺满容器、超出部分裁掉：写成「带裁切的容器 + 里面一张图」，位置由下面的背景图算法算
          const rad = [st.borderTopLeftRadius, st.borderTopRightRadius, st.borderBottomRightRadius, st.borderBottomLeftRadius].map((v) => round(Math.min(num(v), Math.min(r.width, r.height) / 2)))
          out.push({ t: 'frame', name, ...box(r, pr), fill: null, border: null, ring: null, drops: [], radius: rad, clip: true, opacity, bg: { src, size: 'cover', pos: st.objectPosition || '50% 50%' }, kids: [] })
        } else out.push({ t: 'img', name, ...box(r, pr), src, opacity })
        return
      }

      const fill = color(st.backgroundColor)
      const bw = { t: num(st.borderTopWidth), r: num(st.borderRightWidth), b: num(st.borderBottomWidth), l: num(st.borderLeftWidth) }
      const side = bw.t ? 'Top' : bw.b ? 'Bottom' : bw.l ? 'Left' : bw.r ? 'Right' : null
      const border = side && st[`border${side}Style`] !== 'none' ? { ...bw, color: color(st[`border${side}Color`]), dashed: st[`border${side}Style`] === 'dashed', dotted: st[`border${side}Style`] === 'dotted' || undefined } : null
      const sh = shadows(st.boxShadow)
      const blur = (st.filter.match(/blur\(([\d.]+)px\)/) || [])[1]
      const bgm = st.backgroundImage && st.backgroundImage !== 'none' ? st.backgroundImage.match(/url\("?([^")]+)"?\)/) : null
      let bg = null
      // 背景图上的滤镜（比如已关闭网点的建筑是灰色的）也做进图片里
      if (bgm) { const path = new URL(bgm[1], location.href).pathname; const src = st.filter && st.filter !== 'none' && !blur ? `${path}#${st.filter}` : path; images.add(src); bg = { src, size: st.backgroundSize, pos: st.backgroundPosition } }
      const radius = [st.borderTopLeftRadius, st.borderTopRightRadius, st.borderBottomRightRadius, st.borderBottomLeftRadius].map((v) => Math.min(num(v), Math.min(r.width, r.height) / 2))
      // 进度条上的斜纹（repeating-linear-gradient）：画成一组斜线
      const sm = (st.backgroundImage || '').match(/^repeating-linear-gradient\(([\d.]+)deg, (rgba?\([^)]+\)) 0px, rgba?\([^)]+\) ([\d.]+)px, rgba\(0, 0, 0, 0\) [\d.]+px, rgba\(0, 0, 0, 0\) ([\d.]+)px\)$/)
      // 裁切只在真的需要时才加：内容确实超出了容器，或者容器有圆角而里面有会顶到角上的色块、图片。
      // 只是为了「文字太长时省略」而设的裁切，内容没超出就不加——换了字体字宽略有出入时，多余的裁切会把字切掉一截
      const clipCss = ['hidden', 'auto', 'scroll', 'clip'].some((v) => st.overflowX === v || st.overflowY === v)
      const spills = () => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 || [...el.querySelectorAll('*')].some((d) => { const q = d.getBoundingClientRect(); return q.width > 0.3 && q.height > 0.3 && (q.left < r.left - 1 || q.top < r.top - 1 || q.right > r.right + 1 || q.bottom > r.bottom + 1) })
      const clip = !!sm || (clipCss && el.children.length > 0 && (radius.some((v) => v > 0.5) || spills()))
      const visual = !!(fill || (border && border.color) || sh.ring || sh.drops.length || bg || opacity < 1)
      const isInput = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
      const elementKids = [...el.children].filter((c) => c.tagName.toLowerCase() !== 'br')
      const keep = visual || clip || tag in SEMANTIC || isInput

      const target = keep ? [] : out
      const tr = keep ? r : pr
      if (sm) {
        const ang = (num(sm[1]) * Math.PI) / 180, on = num(sm[3]), period = num(sm[4])
        const ax = Math.sin(ang), ay = -Math.cos(ang) // 渐变方向；斜线和它垂直
        const step = period / Math.abs(ax || 1), lean = (-ay / (ax || 1)) * r.height
        let d = ''
        for (let x0 = -Math.abs(lean) - step + on / 2; x0 < r.width + Math.abs(lean) + step; x0 += step) d += `M${round(x0 + lean)} ${round(r.height)}L${round(x0)} 0`
        target.push({ t: 'svg', name: '斜纹', x: 0, y: 0, w: round(r.width), h: round(r.height), opacity: 1, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${round(r.width)}" height="${round(r.height)}" viewBox="0 0 ${round(r.width)} ${round(r.height)}" fill="none"><path d="${d}" stroke="${hex(color(sm[2]))}" stroke-width="${on}"/></svg>` })
      }
      if (isInput && (el.type === 'range' || el.type === 'checkbox')) {
        // 系统自带的滑杆和勾选框读不到样式，按浏览器画出来的样子用形状重画，保证是可编辑的矢量
        const accent = color(st.accentColor) || color(getComputedStyle(document.documentElement).getPropertyValue('--color-leaf').trim())
        const line = color(getComputedStyle(document.documentElement).getPropertyValue('--color-line').trim())
        const white = { r: 1, g: 1, b: 1, a: 1 }
        const shape = (name, x, y, w, h, extra) => ({ t: 'frame', name, x: round(x), y: round(y), w: round(w), h: round(h), fill: null, border: null, ring: null, drops: [], radius: [h / 2, h / 2, h / 2, h / 2], clip: false, opacity: 1, bg: null, kids: [], ...extra })
        if (el.type === 'range') {
          const min = num(el.min, 0), max = num(el.max, 100)
          const k = max > min ? Math.min(1, Math.max(0, (num(el.value) - min) / (max - min))) : 0
          const thumb = 16, track = 4, cy = r.height / 2
          const tx = k * (r.width - thumb)
          target.push(shape('滑杆轨道', 0, cy - track / 2, r.width, track, { fill: line }))
          target.push(shape('滑杆已选', 0, cy - track / 2, tx + thumb / 2, track, { fill: accent }))
          target.push(shape('滑杆手柄', tx, cy - thumb / 2, thumb, thumb, { fill: accent }))
        } else {
          const rad = 4
          const box = shape(el.checked ? '勾选框 · 已选' : '勾选框', 0, 0, r.width, r.height, { radius: [rad, rad, rad, rad], fill: el.checked ? accent : white, border: el.checked ? null : { t: 1.5, r: 1.5, b: 1.5, l: 1.5, color: color(getComputedStyle(document.documentElement).getPropertyValue('--color-ink-3').trim()) || line, dashed: false } })
          if (el.checked) box.kids.push({ t: 'svg', name: '对勾', x: 0, y: 0, w: round(r.width), h: round(r.height), opacity: 1, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${round(r.width)}" height="${round(r.height)}" viewBox="0 0 20 20" fill="none"><path d="M5 10.5l3.2 3.2L15 6.9" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>` })
          target.push(box)
        }
      } else if (isInput) {
        const ps = getComputedStyle(el, '::placeholder')
        const v = el.value || el.placeholder
        const tsz = textStyle(el.value ? st : ps)
        const fs = num(st.fontSize, 14)
        target.push({ t: 'text', name: snippet(v), text: v, x: round(num(st.paddingLeft) + num(st.borderLeftWidth)), y: round(el instanceof HTMLTextAreaElement ? num(st.paddingTop) + num(st.borderTopWidth) : (r.height - tsz.lh) / 2), w: round(r.width - num(st.paddingLeft) - num(st.paddingRight)), h: tsz.lh, lines: 1, anchor: 'L', trunc: round(r.width - num(st.paddingLeft) - num(st.paddingRight)), ...tsz, size: fs })
      } else if (!elementKids.length) {
        // 只有文字（可以带换行）：整段作为一个文字图层
        pushLines(target, linesOf([...el.childNodes].filter((c) => c.nodeType === Node.TEXT_NODE)), tr, st, el)
      } else {
        // 相邻的文字节点（React 会把「{数量} 个网点」拆成几个节点）合成一段，中间隔着元素的各算各的
        const kids = []
        for (const c of el.childNodes) {
          if (c.nodeType === Node.TEXT_NODE) { const last = kids[kids.length - 1]; if (Array.isArray(last)) last.push(c); else kids.push([c]) }
          else if (c.nodeType === Node.ELEMENT_NODE && c.tagName !== 'BR') kids.push(c)
        }
        const z = (n) => (!Array.isArray(n) && getComputedStyle(n).position !== 'static' ? num(getComputedStyle(n).zIndex, 0) : 0)
        kids.map((n, i) => [n, z(n), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).forEach(([c]) => {
          if (Array.isArray(c)) pushLines(target, linesOf(c), tr, st, el)
          else walk(c, target, tr)
        })
      }
      if (!keep) return
      const label = el.getAttribute('aria-label') || snippet(el.innerText)
      const kind = SEMANTIC[tag] || (isInput ? '输入框' : fill && radius[0] >= 12 && r.width > 120 ? '卡片' : fill || bg ? '底块' : '容器')
      out.push({ t: 'frame', name: label ? `${kind} · ${snippet(label)}` : kind, ...box(r, pr), fill, border, ring: sh.ring, drops: sh.drops, radius: radius.map(round), clip, opacity, bg, glow: blur ? num(blur) : undefined, kids: target })
    }

    const tree = []
    for (const c of phone.children) walk(c, tree, base)
    return { name, route, w: round(base.width), h: round(base.height), bg: color(getComputedStyle(phone).backgroundColor), tree, images: [...images], fx }
  }, { name, route })
  // CHECK=目录 时顺手存一张 App 的截图，用来和导出的 SVG 对比
  if (process.env.CHECK) screen.shot = await page.locator('#phone').screenshot()
  return screen
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))

// 走完开场引导，再以消费者身份进入，路上把引导页和身份选择截下来（App 里的顺序：引导 → 身份 → 主页）
const entry = []
await page.goto(BASE)
await page.waitForURL(/welcome/)
entry.push(await capture(page, '引导 1', null))
await page.getByText('下一步', { exact: true }).first().click()
entry.push(await capture(page, '引导 2', null))
await page.getByText('下一步', { exact: true }).first().click()
entry.push(await capture(page, '引导 3', null))
await page.getByText('开始使用', { exact: true }).first().click()
await page.waitForURL(/identity/)
await page.getByText('消费者', { exact: true }).first().click()
entry.push(await capture(page, '身份选择', null))
await page.getByRole('button', { name: '以消费者身份进入' }).click(); await page.waitForTimeout(400)
// 允许位置（网点页才会显示地图和网点）
await page.goto(`${BASE}#/map`); await page.waitForTimeout(900)
const locationSheet = await capture(page, '网点 · 位置授权', null)
await page.getByRole('button', { name: '允许使用位置' }).click(); await page.waitForTimeout(500)

// 路由里要用到的编号从演示数据里取
const ids = await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('repack-demo-v2')).state
  const pending = st.packages.filter((p) => p.status === 'pending').sort((a, b) => (a.deliveredAt ?? 0) - (b.deliveredAt ?? 0))[0]
  const more = {}
  for (const p of st.packages) if (!more[`pkg_${p.status}`]) more[`pkg_${p.status}`] = p.id
  for (const c of st.coupons) if (!more[`coupon_${c.status}`]) more[`coupon_${c.status}`] = c.id
  return { ...more, pending: pending.id, returned: (st.packages.find((p) => p.status === 'returned' && st.returns.some((r) => r.pkgId === p.id)) || st.packages.find((p) => p.status === 'returned') || {}).id || '', coupon: st.coupons[0] ? st.coupons[0].id : '' }
})
console.log('ids', JSON.stringify(ids))

const fill = (v) => v.replace(/<(\w+)>/g, (_, k) => ids[k])

// 同一页的其他页签：找出第一屏里「一组按钮、其中一个是选中的」这种切换，逐个点开各导出一屏，再点回原来的
async function variants(page, name, ids) {
  const groups = await page.evaluate(() => {
    const phone = document.getElementById('phone'); const base = phone.getBoundingClientRect()
    phone.querySelectorAll('[data-xv]').forEach((b) => b.removeAttribute('data-xv'))
    const btns = [...phone.querySelectorAll('button[aria-pressed]')].filter((b) => { const r = b.getBoundingClientRect(); return !b.closest('#overlay') && r.width > 0 && r.top >= base.top && r.bottom <= base.bottom })
    const by = new Map()
    for (const b of btns) { const k = b.parentElement; if (!by.has(k)) by.set(k, []); by.get(k).push(b) }
    const out = []
    for (const list of by.values()) {
      if (list.length < 2 || list.filter((b) => b.getAttribute('aria-pressed') === 'true').length !== 1) continue
      const gi = out.length
      out.push(list.map((b, i) => { b.setAttribute('data-xv', `${gi}-${i}`); return { key: `${gi}-${i}`, on: b.getAttribute('aria-pressed') === 'true', label: (b.innerText || '').trim().split('\n')[0].replace(/\s+/g, ' ').trim().replace(/\s*\d+$/, '').slice(0, 14) } }))
    }
    return out
  })
  const shots = []
  const press = async (key) => { const b = page.locator(`[data-xv="${key}"]`).first(); if (await b.count()) await b.evaluate((el) => el.click()) }
  for (const g of groups) {
    // 顶栏的角色切换（商家端 / 快递公司端）不算页签：整组跳过，连「点回原来的」也不做——点它会跳回这一端的默认页
    if (g.some((it) => /^(商家端|快递公司端)$/.test(it.label))) continue
    let pressed = false
    for (const it of g) {
      // 没有文字的（地图上的网点标记）不算页签
      if (it.on || !it.label || shots.length >= 8) continue
      await press(it.key); await page.waitForTimeout(450); pressed = true
      await page.locator('[role="status"][aria-live="polite"]').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
      shots.push(await capture(page, `${name} · ${it.label}`, null, null, ids))
    }
    const on = g.find((it) => it.on)
    if (pressed && on) { await press(on.key); await page.waitForTimeout(300) }
  }
  return shots
}

// 下拉后的完整长页：把窗口拉高到内容不用滚动为止，再读一遍。内容本来就一屏放得下的返回 null
async function longShot(page, name, ids) {
  const rest = () => page.evaluate(() => {
    let d = 0
    for (const el of document.getElementById('phone').querySelectorAll('*')) {
      if (el.closest('#overlay') || el.clientHeight < 120) continue
      const oy = getComputedStyle(el).overflowY
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight - el.clientHeight > 8) d = Math.max(d, el.scrollHeight - el.clientHeight)
    }
    return d
  })
  let d = await rest()
  if (d <= 8) return null
  let h = 844
  for (let i = 0; i < 4 && d > 2 && h < 7000; i += 1) { h = Math.min(7000, Math.ceil(h + d)); await page.setViewportSize({ width: 390, height: h }); await page.waitForTimeout(400); d = await rest() }
  const shot = await capture(page, name, null, null, ids)
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300)
  return shot
}

// 先读完消费者端的行，再读商家端和快递公司端：进过 /biz 之后身份会被切走，消费者页面就打不开了。
// 编号和排版仍然按 GROUPS 的顺序：ROWS 在前（编号不变），后面依次是页签、更多状态、空状态、长页。
const isBiz = (i) => ROWS[i][1].some(([, route]) => route.startsWith('/biz'))
const sideOf = (route) => (route.startsWith('/biz/courier') ? '快递公司端' : route.startsWith('/biz') ? '商家端' : '消费者端')
const rowShots = []
const tabs = { 消费者端: [], 商家端: [], 快递公司端: [] }
const longs = { 消费者端: [], 商家端: [], 快递公司端: [] }
const safely = async (what, fn) => { try { return await fn() } catch (e) { console.warn(`  ! ${what}: ${String(e.message || e).split('\n')[0]}`); await page.setViewportSize({ width: 390, height: 844 }); return null } }
const more = []
const order = ROWS.map((_, i) => i).sort((a, b) => isBiz(a) - isBiz(b))
for (let k = 0; k < order.length; k += 1) {
  const row = order[k]
  const [group, list] = ROWS[row]
  const shots = group === '进入' ? entry : group === '弹层-消费者端' ? [locationSheet] : []
  for (const [name, route, click] of list) {
    shots.push(await capture(page, name, fill(route), click, ids))
    if (group.startsWith('弹层')) continue
    const side = sideOf(route)
    const lg = await safely(`${name} 长页`, () => longShot(page, name, ids)); if (lg) longs[side].push(lg)
    if (!click) { const vs = await safely(`${name} 页签`, () => variants(page, name, ids)); if (vs) tabs[side].push(...vs) }
  }
  rowShots[row] = shots
  // 消费者端的行读完、进商家端之前：读「更多状态」和身份选择的另外两种
  if (!isBiz(row) && (k + 1 === order.length || isBiz(order[k + 1]))) {
    for (const [name, route, click] of MORE) {
      const r = fill(route)
      if (r.includes('undefined')) { console.warn(`  ! ${name}: 演示数据里没有这种状态，跳过`); continue }
      const sc = await safely(name, () => capture(page, name, r, click, ids)); if (sc) more.push(sc)
    }
    await page.goto(`${BASE}#/identity`); await page.waitForTimeout(700)
    for (const who of ['商家', '快递公司']) {
      const sc = await safely(`身份选择 ${who}`, async () => { await page.getByText(who, { exact: true }).first().click(); return capture(page, `身份选择 · ${who}`, null, null, ids) }); if (sc) more.push(sc)
    }
    await page.getByText('消费者', { exact: true }).first().click(); await page.getByRole('button', { name: '以消费者身份进入' }).click(); await page.waitForTimeout(500)
  }
}

// 空状态：回到消费者身份，把演示数据清空后再读。只改这个临时浏览器里的数据，不影响别处
await page.evaluate(() => {
  localStorage.setItem('xutu-identity-v1', JSON.stringify({ state: { identity: 'consumer' }, version: 1 }))
  const raw = JSON.parse(localStorage.getItem('repack-demo-v2'))
  Object.assign(raw.state, { packages: [], ledger: [], returns: [], coupons: [], notices: [], favorites: [], appeals: [], depositLedger: [], invited: [] })
  localStorage.setItem('repack-demo-v2', JSON.stringify(raw))
})
await page.goto(`${BASE}#/`); await page.reload(); await page.waitForTimeout(900)
const empty = []
for (const [name, route, click] of EMPTY) { const sc = await safely(`空状态 ${name}`, () => capture(page, name, route, click, ids)); if (sc) empty.push(sc) }
{
  // 没有允许使用位置时的网点页
  await page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('repack-demo-v2')); raw.state.locationGranted = false; localStorage.setItem('repack-demo-v2', JSON.stringify(raw)) })
  await page.goto(`${BASE}#/`); await page.reload(); await page.waitForTimeout(600)
  const sc = await safely('空状态 网点', () => capture(page, '网点 · 未允许使用位置', '/map', null, ids)); if (sc) empty.push(sc)
}

// 分组：名字、放进哪个文件夹、里面的界面
const FOLDER = { 商家端: '2 商家端', 快递公司端: '3 快递公司端' }
const GROUPS = ROWS.map(([group], row) => ({ group, folder: group.startsWith('弹层') ? '4 弹层' : FOLDER[group] || '1 消费者端', shots: rowShots[row] }))
for (const side of ['消费者端', '商家端', '快递公司端']) GROUPS.push({ group: `页签-${side}`, folder: '5 页签和其他状态', shots: tabs[side] })
GROUPS.push({ group: '更多状态', folder: '5 页签和其他状态', shots: more })
GROUPS.push({ group: '空状态', folder: '6 空状态', shots: empty })
for (const side of ['消费者端', '商家端', '快递公司端']) GROUPS.push({ group: `长页-${side}`, folder: '7 下拉后的完整长页', shots: longs[side] })

const out = []
let seq = 0
let rowNo = 0
for (const g of GROUPS) {
  if (!g.shots.length) continue
  g.shots.forEach((sc, col) => {
    seq += 1
    const no = String(seq).padStart(seq > 99 ? 3 : 2, '0')
    sc.title = sc.name
    sc.name = `${no} ${g.group} · ${sc.name}`
    sc.file = `${no}-${g.group}-${sc.title}`.replace(/\s*·\s*/g, '-').replace(/[\\/:*?"<>|%（）()]/g, '').replace(/\s+/g, '')
    sc.folder = g.folder
    sc.row = rowNo; sc.col = col
    out.push(sc)
    console.log('captured', sc.name, sc.h > 845 ? `(${sc.h}px)` : '')
  })
  rowNo += 1
}

// 图片：3D 物件是渲染出来的位图（WebP），Figma 只收 PNG，这里按显示尺寸的 3 倍转成 PNG
const need = new Map()
const visit = (n, fn) => { fn(n); (n.kids || []).forEach((k) => visit(k, fn)) }
for (const s of out) s.tree.forEach((n) => visit(n, (k) => {
  if (k.t === 'img') need.set(k.src, Math.max(need.get(k.src) || 0, k.w, k.h))
  if (k.bg) need.set(k.bg.src, Math.max(need.get(k.bg.src) || 0, k.w * 1.6, k.h * 1.6))
}))
const images = {}
for (const [src, size] of need) {
  images[src] = await page.evaluate(async ({ src, size }) => {
    const [path, flt] = src.split('#')
    const img = new Image(); img.src = path; await img.decode()
    const k = Math.min(1, (size * 3) / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
    const g = c.getContext('2d'); if (flt) g.filter = flt
    g.drawImage(img, 0, 0, c.width, c.height)
    // 整幅的街景不透明，用 JPEG 体积小得多；其余带透明底的用 PNG
    const mime = /\/3d\/(street|track)-/.test(src) ? 'image/jpeg' : 'image/png'
    return { w: img.naturalWidth, h: img.naturalHeight, mime, png: c.toDataURL(mime, 0.9).split(',')[1] }
  }, { src, size })
}
await browser.close()

// 背景图：把 background-size / background-position 算成图片在容器里的位置和大小
const px = (v, total, self) => (v.endsWith('%') ? ((total - self) * Number.parseFloat(v)) / 100 : Number.parseFloat(v))
for (const s of out) s.tree.forEach((n) => visit(n, (k) => {
  if (!k.bg) return
  const im = images[k.bg.src]
  const [sw, shh = 'auto'] = k.bg.size.split(' ')
  let w, h
  if (k.bg.size === 'cover' || k.bg.size === 'contain') {
    const f = (k.bg.size === 'cover' ? Math.max : Math.min)(k.w / im.w, k.h / im.h); w = im.w * f; h = im.h * f
  } else {
    const len = (v, total) => (v === 'auto' ? null : v.endsWith('%') ? (total * Number.parseFloat(v)) / 100 : Number.parseFloat(v))
    w = len(sw, k.w); h = len(shh, k.h)
    if (w == null && h == null) { w = im.w; h = im.h } else if (w == null) w = (h * im.w) / im.h; else if (h == null) h = (w * im.h) / im.w
  }
  const [pxs = '0%', pys = '0%'] = k.bg.pos.split(' ')
  k.bg = { src: k.bg.src, x: Math.round(px(pxs, k.w, w) * 100) / 100, y: Math.round(px(pys, k.h, h) * 100) / 100, w: Math.round(w * 100) / 100, h: Math.round(h * 100) / 100 }
}))

const count = { frame: 0, text: 0, svg: 0, img: 0 }
// 体检结果和截图不进插件数据：先取出来
const fxAll = new Map()
if (process.env.CHECK) await mkdir(process.env.CHECK, { recursive: true })
for (const s of out) {
  for (const f of s.fx || []) { const k = f.replace(/ @ .*/, ''); if (!fxAll.has(k)) fxAll.set(k, { n: 0, screens: new Set(), eg: f }); const e = fxAll.get(k); e.n += 1; e.screens.add(s.file.slice(0, 2)) }
  if (s.shot) await writeFile(`${process.env.CHECK}/${s.file}.app.png`, s.shot)
  delete s.fx; delete s.shot
}
if (process.env.CHECK) {
  console.log('没有照样翻译的效果（种类 · 出现次数 · 涉及的界面 · 例子）：')
  for (const [k, e] of [...fxAll].sort((x, y) => y[1].n - x[1].n)) console.log(`  ${k} · ${e.n} · ${[...e.screens].slice(0, 12).join(',')}${e.screens.size > 12 ? '…' : ''} · ${e.eg.replace(/^.* @ /, '').slice(0, 90)}`)
}
for (const s of out) { s.tree.forEach((n) => visit(n, (k) => { count[k.t] += 1 })); delete s.images }
const data = { generated: new Date().toISOString(), screens: out, images }
const plugin = await readFile(PLUGIN, 'utf8')
await writeFile(OUT, `/* 由 scripts/figma/export.mjs 生成，不要手改。 */\nconst XUTU = ${JSON.stringify(data)};\n${plugin}`)
// 每个界面再写一份 SVG：Illustrator 直接打开，也可以拖进 Figma
const SVG_DIR = new URL('../../figma-xutu/svg/', import.meta.url)
await mkdir(SVG_DIR, { recursive: true })
// 这个目录完全由本脚本生成：先清空（含子文件夹）再写，免得留下改过名的旧文件
for (const f of await readdir(SVG_DIR, { withFileTypes: true })) if (f.isDirectory() || f.name.endsWith('.svg')) await rm(new URL(f.name, SVG_DIR), { recursive: true })
for (const sc of out) {
  const dir = new URL(`${encodeURIComponent(sc.folder)}/`, SVG_DIR)
  await mkdir(dir, { recursive: true })
  await writeFile(new URL(`${encodeURIComponent(sc.file)}.svg`, dir), toSvg(sc, images))
}
console.log('layers', JSON.stringify(count), 'images', Object.keys(images).length, 'size', Math.round((JSON.stringify(data).length + plugin.length) / 1024), 'KB')
console.log('errors:', errors.length ? errors : 'none')
