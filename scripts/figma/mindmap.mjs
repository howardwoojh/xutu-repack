// 生成三张思维导图（消费者端、商家端、快递公司端的功能结构），写成可编辑的 SVG。
// 用法：node scripts/figma/mindmap.mjs   → figma-xutu/mindmap/*.svg
// 内容是照着 App 里实际的页面和功能写的；页面改了要回来改这里的 MAPS。
import { mkdir, writeFile } from 'node:fs/promises'

// 每张图：中心主题 + 若干一级分支；分支下是页面或功能，再下一层是要点。
// 写成 [标题, [子项…]]，没有子项的直接写字符串。
const MAPS = [
  {
    file: '思维导图-消费者端',
    root: ['续途', '消费者端'],
    note: '续途 XUTU · 消费者端功能结构（依据 App 原型整理，数据为模拟）',
    branches: [
      ['进入', [
        ['身份选择', ['消费者 / 商家 / 快递公司']],
        ['引导页', ['三屏介绍循环包装怎么用']],
        ['进入续途', ['演示登录，不做真实验证']],
      ]],
      ['首页', [
        '搜索网点与语音助手',
        '扫码归还入口',
        '押金与免押入口',
        ['归还进度', ['当前包装走到哪一步', '查看进度 → 包装追踪']],
        '最近活动',
        '消息通知',
      ]],
      ['网点', [
        ['地图 / 列表', ['按类型筛选：驿站、回收柜、回收站等', '按距离 / 按状态排序']],
        '搜索网点',
        '收藏的网点',
        ['网点详情', ['3D 街景与步行距离', '回收容量与状态', '营业时间、确认方式、地址', '滑动归还']],
      ]],
      ['扫码归还', [
        ['1 扫描包装码', ['也可以手动输入编号', '识别结果：成功 / 无效 / 已归还 / 他人的包装']],
        '2 包装信息',
        '3 归还指引',
        '4 选择网点',
        ['5 归还确认', ['扫网点码或输入工作人员确认码']],
        '6 归还成功',
        '7 积分到账',
      ]],
      ['兑换', [
        ['我的积分', ['积分明细', '积分规则', '会员等级']],
        ['积分商品', ['分类、搜索、筛选和排序', '商品详情', '兑换确认 → 兑换成功']],
        ['优惠券', ['可使用 / 已使用 / 已过期', '优惠券详情']],
        '赚积分 → 社区活动',
      ]],
      ['我的', [
        ['个人资料', ['编辑资料']],
        ['我的包装', ['包装详情', '包装追踪', '归还申诉']],
        '回收记录',
        ['押金与免押', ['我的押金 / 收支记录', '领用循环袋：M / L，免押金或支付押金', '续途平台免押']],
        '客服与反馈',
        '设置',
        '切换身份',
      ]],
      ['环保与社区', [
        ['环保贡献', ['平台数据', '计算口径']],
        '环保成就',
        ['合作商家', ['商家详情']],
        ['社区活动', ['每周挑战与限时活动', '排行榜', '邀请好友', '团队挑战']],
      ]],
      ['关键规则', [
        '扫包装码只是识别，网点确认后才算归还',
        '积分只在核验通过时发放，不重复发',
        '余额由流水求和，不会变成负数',
        '同一次兑换只成功一次',
        '等级按累计归还次数，花掉积分不降级',
        '所有模拟数据都有标注',
      ]],
    ],
  },
  {
    file: '思维导图-商家端',
    root: ['续途', '商家端'],
    note: '续途 XUTU · 商家端功能结构（依据 App 原型整理，数据为模拟）',
    branches: [
      ['总览', [
        '门店信息与 3D 门店',
        ['四项数据', ['今日循环单', '可用袋', '待回流', '异常']],
        ['快捷操作', ['扫码绑袋', '选袋校验', '申领补货']],
        '回流率：近 7 天',
      ]],
      ['订单', [
        ['待绑定', ['推荐码型（M / L）', '扫码绑定', '不能用循环袋时说明原因']],
        ['已绑袋', ['码型与袋体编号']],
        ['异常', ['查看定责']],
      ]],
      ['资产', [
        ['库存状态', ['M / L 可用数与安全库存', '在途、待回流、清洁维修', '补货申请：申领补货、到货']],
        ['区域回流', ['各片区的滞留与回流率', '发送回流提醒', '申请上门回收']],
      ]],
      ['我的', [
        '门店信息',
        ['成本对比', ['一次性纸箱 与 循环袋', '单均成本 / 本月合计']],
        ['异常定责', ['袋体破损、袋码不匹配等', '提交举证']],
        '补货记录',
        '切换身份',
      ]],
      ['弹层操作', [
        ['选袋校验', ['输入体积、重量、是否含液体', '给出能装下的最小码']],
        ['扫码绑袋', ['选码型', '模拟扫码并绑定']],
        ['申领补货', ['按安全库存带入建议数量']],
      ]],
      ['关键规则', [
        '推荐能装下的最小码',
        '装不下的码禁用并说明原因',
        '禁寄品或超过 L 码，整单不能用循环袋',
        '一单只能绑一只袋',
        '库存不够不能绑',
      ]],
    ],
  },
  {
    file: '思维导图-快递公司端',
    root: ['续途', '快递公司端'],
    note: '续途 XUTU · 快递公司端功能结构（依据 App 原型整理，数据为模拟）',
    branches: [
      ['任务', [
        ['当前任务', ['取件点与时间窗', '待取件数与预估收益', '进度：已派单 → 已接单 → 已取袋', '接单 / 确认取袋']],
        '今日任务完成进度',
        '其他任务',
      ]],
      ['扫码', [
        ['收袋', ['模拟扫码 → 已识别', '确认后袋体状态才变化']],
        '入库',
        ['质检', ['袋体健康分', '判定：继续投放 / 转维修 / 退役']],
        '本次操作记录',
      ]],
      ['网点', [
        '筛选：全部 / 告警 >85% / 已满',
        ['网点卡', ['占用率', '指派清运', '暂停 C 端显示']],
      ]],
      ['数据', [
        ['本周 / 上周应结', ['基础费', '合格加成', '异常扣减']],
        '结算明细',
        '清洁批次记录',
      ]],
      ['关键规则', [
        '扫码只识别，点确认才改状态',
        '收袋 → 入库 → 质检，不能跳步',
        '健康分低或拉链、封口损坏，不能继续投放',
        '达到设计寿命只能退役',
        '结算 = 基础费 + 合格加成 − 异常扣减',
        '同一任务、同一只袋不重复计数',
      ]],
    ],
  },
]

// ---- 颜色：续途的设计变量（见 src/index.css），不另起色值 ----
// 背景是纯白（用户点名要白底），不用 App 页面的浅灰底
const C = { paper: '#f7f9fc', card: '#ffffff', line: '#e5eaf0', ink: '#112b4a', ink2: '#5b6f87', ink3: '#7e8fa3', forest: '#122f52', leaf: '#1d6fd6', soft: '#ebf3fe', leafInk: '#1a66c7' }

// ---- 文字：中英文分段各用各的字体，和设计稿 SVG 同一个做法（见 svg.mjs） ----
const LATIN = "Geist, Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif"
const HAN = "'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif"
const LATIN_CH = /[\u0020-\u024F\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const r2 = (n) => Math.round(n * 100) / 100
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
// 估算字宽：汉字和全角符号一个字宽，英文数字约 0.56 个字宽（只用来排版留位置，文字本身靠锚点对齐）
const widthOf = (text, size) => { let w = 0; for (const ch of text) w += LATIN_CH.test(ch) ? size * 0.56 : size; return w }
const text = (s, x, y, size, weight, fill, anchor = 'start') =>
  `<text font-family="${LATIN}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${runs(s).map((r, i) => `<tspan${i === 0 ? ` x="${r2(x)}" y="${r2(y)}"` : ''}${r.cjk ? ` font-family="${HAN}"` : ''}>${esc(r.s)}</tspan>`).join('')}</text>`

// ---- 排版 ----
const L1 = { h: 40, size: 16, pad: 20 } // 一级分支：蓝色胶囊
const L2 = { h: 32, size: 13.5, pad: 14 } // 页面 / 功能：白底描边
const L3 = { h: 24, size: 12.5 } // 要点：一行字
const GAP = { l1: 26, l2: 8, toL1: 76, toL2: 52, toL3: 34 }
const norm = (item) => (typeof item === 'string' ? { title: item, kids: [] } : { title: item[0], kids: item[1] })

function measure(branch) {
  const b = norm(branch)
  b.w = widthOf(b.title, L1.size) + L1.pad * 2
  b.kids = b.kids.map(norm)
  for (const k of b.kids) {
    k.w = widthOf(k.title, L2.size) + L2.pad * 2
    k.hh = Math.max(L2.h, k.kids.length * L3.h)
    k.kw = Math.max(0, ...k.kids.map((t) => widthOf(t, L3.size)))
  }
  b.hh = Math.max(L1.h, b.kids.reduce((a, k) => a + k.hh, 0) + GAP.l2 * Math.max(0, b.kids.length - 1))
  return b
}

function draw(map) {
  const all = map.branches.map(measure)
  // 分成左右两边：按高度尽量对半，右边从上往下排前几个，左边排剩下的
  const total = all.reduce((a, b) => a + b.hh, 0)
  let acc = 0, cut = all.length
  for (let i = 0; i < all.length; i += 1) { if (acc + all[i].hh / 2 >= total / 2) { cut = i; break } acc += all[i].hh }
  cut = Math.max(1, Math.min(all.length - 1, cut))
  const sides = [{ dir: 1, list: all.slice(0, cut) }, { dir: -1, list: all.slice(cut) }]
  for (const s of sides) {
    s.h = s.list.reduce((a, b) => a + b.hh, 0) + GAP.l1 * (s.list.length - 1)
    s.w1 = Math.max(...s.list.map((b) => b.w))
    s.w2 = Math.max(0, ...s.list.flatMap((b) => b.kids.map((k) => k.w)))
    s.w3 = Math.max(0, ...s.list.flatMap((b) => b.kids.map((k) => k.kw)))
    s.span = GAP.toL1 + s.w1 + (s.w2 ? GAP.toL2 + s.w2 : 0) + (s.w3 ? GAP.toL3 + s.w3 : 0)
  }
  const rootW = 148, rootH = 84, M = 56, TOP = 84
  const H = Math.max(sides[0].h, sides[1].h) + TOP + M
  const W = M + sides[1].span + rootW + sides[0].span + M
  const cx = M + sides[1].span + rootW / 2, cy = TOP + (H - TOP - M) / 2
  const links = [], nodes = []
  const curve = (x1, y1, x2, y2, stroke, w, op) => links.push(`<path d="M${r2(x1)} ${r2(y1)}C${r2((x1 + x2) / 2)} ${r2(y1)} ${r2((x1 + x2) / 2)} ${r2(y2)} ${r2(x2)} ${r2(y2)}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-opacity="${op}" stroke-linecap="round"/>`)

  for (const s of sides) {
    const d = s.dir
    const edge = cx + (d * rootW) / 2 // 中心主题靠这一边的边
    const x1 = edge + d * GAP.toL1 // 一级分支靠近中心的一边
    const x2 = x1 + d * (s.w1 + GAP.toL2)
    const x3 = x2 + d * (s.w2 + GAP.toL3)
    let y = cy - s.h / 2
    for (const b of s.list) {
      const by = y + b.hh / 2
      curve(edge, cy, x1, by, C.leaf, 2, 0.45)
      const bx = d > 0 ? x1 : x1 - b.w
      nodes.push(`<g><rect x="${r2(bx)}" y="${r2(by - L1.h / 2)}" width="${r2(b.w)}" height="${L1.h}" rx="${L1.h / 2}" fill="${C.leaf}"/>${text(b.title, bx + b.w / 2, by + L1.size * 0.36, L1.size, 600, '#ffffff', 'middle')}</g>`)
      let ky = y + (b.hh - (b.kids.reduce((a, k) => a + k.hh, 0) + GAP.l2 * Math.max(0, b.kids.length - 1))) / 2
      for (const k of b.kids) {
        const kc = ky + k.hh / 2
        curve(x1 + d * b.w, by, x2, kc, C.ink3, 1.25, 0.55)
        const kx = d > 0 ? x2 : x2 - k.w
        nodes.push(`<g><rect x="${r2(kx + 0.5)}" y="${r2(kc - L2.h / 2 + 0.5)}" width="${r2(k.w - 1)}" height="${L2.h - 1}" rx="10" fill="${C.card}" stroke="${C.line}" stroke-width="1"/>${text(k.title, kx + k.w / 2, kc + L2.size * 0.36, L2.size, 500, C.ink, 'middle')}</g>`)
        let ty = kc - (k.kids.length * L3.h) / 2
        for (const t of k.kids) {
          const tc = ty + L3.h / 2
          curve(x2 + d * k.w, kc, x3 - d * 10, tc, C.ink3, 1, 0.45)
          nodes.push(`<g><circle cx="${r2(x3 - d * 6)}" cy="${r2(tc)}" r="2" fill="${C.leaf}"/>${text(t, x3, tc + L3.size * 0.36, L3.size, 400, C.ink2, d > 0 ? 'start' : 'end')}</g>`)
          ty += L3.h
        }
        ky += k.hh + GAP.l2
      }
      y += b.hh + GAP.l1
    }
  }
  const root = `<g><rect x="${r2(cx - rootW / 2)}" y="${r2(cy - rootH / 2)}" width="${rootW}" height="${rootH}" rx="24" fill="${C.forest}"/>${text(map.root[0], cx, cy - 6, 15, 500, '#ffffff', 'middle').replace('fill="#ffffff"', 'fill="#ffffff" fill-opacity="0.75"')}${text(map.root[1], cx, cy + 20, 21, 600, '#ffffff', 'middle')}</g>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(W)}" height="${Math.ceil(H)}" viewBox="0 0 ${Math.ceil(W)} ${Math.ceil(H)}">
<rect id="背景" width="${Math.ceil(W)}" height="${Math.ceil(H)}" fill="${C.card}"/>
<g id="标题">${text(map.note, M, 46, 14, 400, C.ink3)}</g>
<g id="连线">${links.join('')}</g>
<g id="节点">${nodes.join('')}</g>
<g id="中心主题">${root}</g>
</svg>
`
}

const OUT = new URL('../../figma-xutu/mindmap/', import.meta.url)
await mkdir(OUT, { recursive: true })
for (const map of MAPS) {
  const svg = draw(map)
  await writeFile(new URL(`${encodeURIComponent(map.file)}.svg`, OUT), svg)
  const leaves = map.branches.reduce((a, b) => a + norm(b).kids.reduce((x, k) => x + Math.max(1, norm(k).kids.length), 0), 0)
  console.log(map.file, `${svg.match(/width="(\d+)" height="(\d+)"/).slice(1).join('×')}`, `${map.branches.length} 个分支`, `${leaves} 个末端`)
}
