// 续途 B 端（#/biz）走查：先走一遍身份选择，再把商家端与快递公司端各 4 个 Tab 逐个截图并把主要交互点一遍。
// 用法：开发服务器运行时执行 `BASE=http://127.0.0.1:5173/ node scripts/biz-walk.mjs`，截图存到 shots/biz/。
import { chromium } from 'playwright-core'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const BASE = process.env.BASE ?? 'http://127.0.0.1:5173/'
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'biz')
mkdirSync(OUT, { recursive: true })

const errors = []
const overflow = []
const browser = await chromium.launch({ channel: 'chrome' })

async function enter(viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(BASE)
  await page.waitForURL(/#\/welcome$/) // 打开先是开场引导
  await page.getByText('跳过').click()
  await page.waitForURL(/#\/identity$/) // 引导之后到身份选择
  return { ctx, page }
}

/** 在身份选择页选一个身份并进入。 */
async function chooseIdentity(page, label) {
  await page.getByText(label, { exact: true }).click()
  await page.getByRole('button', { name: `以${label}身份进入` }).click()
}

async function checkOverflow(page, label) {
  const bad = await page.evaluate(() => {
    const phone = document.getElementById('phone').getBoundingClientRect()
    return [...document.querySelectorAll('#phone *')]
      .filter((el) => {
        if (el.closest('.overflow-x-auto')) return false
        const r = el.getBoundingClientRect()
        return r.width > 0 && (r.right > phone.right + 1 || r.left < phone.left - 1)
      })
      .slice(0, 3)
      .map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`)
  })
  if (bad.length) overflow.push(`${label}: ${bad.join(' | ')}`)
}

/* ---------- 主流程：390 宽，加高视口方便一屏看全 ---------- */
{
  const { ctx, page } = await enter({ width: 390, height: 1320 })
  let i = 0
  const shot = async (label) => {
    await page.waitForTimeout(380)
    await checkOverflow(page, label)
    await page.screenshot({ path: path.join(OUT, `${String(++i).padStart(2, '0')}-${label}.png`) })
  }
  const sheet = page.locator('[role=dialog]')
  const closeSheet = async () => {
    await page.keyboard.press('Escape')
    await sheet.waitFor({ state: 'detached' })
  }
  const tab = (name) => page.locator('nav').getByRole('button', { name, exact: true }).click()
  const main = page.locator('main')
  const kpi = () => main.locator('.grid-cols-2 > button').evaluateAll((els) => els.map((b) => b.innerText.replace(/\n+/g, ' ')).join(' | '))

  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('xutu-identity-v1')).state.identity)

  // 身份选择：默认选中消费者；选快递公司落到任务页，选商家落到总览
  await page.screenshot({ path: path.join(OUT, '00-identity.png') })
  await checkOverflow(page, 'identity')
  console.log(`身份页默认按钮：${await page.locator('#phone button').last().innerText()}`)
  await chooseIdentity(page, '快递公司')
  await page.waitForURL(/biz\/courier\/tasks/)
  await page.getByRole('button', { name: '切换身份' }).click()
  await page.waitForURL(/#\/identity$/)
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(OUT, '00-identity-switch.png') })
  await chooseIdentity(page, '商家')
  await page.waitForURL(/biz\/merchant\/overview/)
  // 商家身份打开消费者端首页，会被送回商家端
  await page.goto(`${BASE}#/`)
  await page.waitForURL(/biz\/merchant\/overview/)
  console.log(`商家身份访问 #/ → ${new URL(page.url()).hash}，已存身份 = ${await saved()}`)

  // 商家端 · 总览
  await shot('merchant-overview')
  console.log(`商家 KPI：${await kpi()}`)
  await main.getByRole('button', { name: '选袋校验' }).click()
  await sheet.getByRole('button', { name: '羽绒被' }).click()
  await shot('merchant-check-sheet')
  await closeSheet()
  await main.getByRole('button', { name: '扫码绑袋' }).click()
  await shot('merchant-bind-sheet')
  await sheet.getByRole('button', { name: '模拟扫码并绑定' }).click()
  await sheet.waitFor({ state: 'detached' })
  await main.getByRole('button', { name: '申领补货' }).click()
  await shot('merchant-replenish-sheet')
  await sheet.getByRole('button', { name: /提交申请/ }).click()
  console.log(`绑 1 单后 KPI：${await kpi()}`)

  // 商家端 · 订单
  await tab('订单')
  await shot('merchant-orders-todo')
  await main.getByRole('button', { name: '扫码绑定' }).first().click()
  await sheet.getByRole('button', { name: '模拟扫码并绑定' }).click()
  await sheet.waitFor({ state: 'detached' })
  await main.getByRole('button', { name: /^已绑袋/ }).click()
  await shot('merchant-orders-bound')
  await main.getByRole('button', { name: /^异常/ }).click()
  await shot('merchant-orders-abnormal')
  await main.getByRole('button', { name: '查看定责' }).first().click()
  await shot('merchant-cases-sheet')
  await sheet.getByRole('button', { name: '提交举证' }).first().click()
  await closeSheet()

  // 商家端 · 我的
  await shot('merchant-me')
  await main.getByRole('button', { name: /^本月/ }).click()
  await shot('merchant-me-month')

  // 商家端 · 资产
  await tab('资产')
  await shot('merchant-assets-stock')
  await main.getByRole('button', { name: '模拟到货' }).last().click()
  await main.getByRole('button', { name: '区域回流' }).click()
  await main.getByRole('button', { name: '申请上门回收' }).first().click()
  await main.getByRole('button', { name: '发送回流提醒' }).first().click()
  await shot('merchant-assets-region')

  // 快递公司端 · 任务
  await page.locator('header').getByRole('button', { name: '快递公司端' }).click()
  await page.waitForURL(/biz\/courier\/tasks/)
  await shot('courier-tasks')
  // 大卡片上是当前任务：先把进行中的那单取袋，卡片自动换成下一单待接单的，再接单、取袋
  await main.getByRole('button', { name: /^确认取袋/ }).click()
  await main.getByRole('button', { name: '接单并入路线' }).click()
  await main.getByRole('button', { name: /^确认取袋/ }).click()
  await shot('courier-tasks-done')

  // 快递公司端 · 扫码
  await tab('扫码')
  await shot('courier-scan-idle')
  await main.getByRole('button', { name: '模拟扫码' }).click()
  await shot('courier-scan-collect')
  await main.getByRole('button', { name: '确认收袋' }).click()
  await main.getByRole('button', { name: /^质检/ }).first().click()
  await main.getByRole('button', { name: '模拟扫码' }).click()
  await shot('courier-scan-qc-good')
  await main.getByRole('button', { name: '继续投放' }).click()
  await main.getByRole('button', { name: '模拟扫码' }).click()
  await shot('courier-scan-qc-broken')
  console.log(`拉链损坏的袋：继续投放按钮禁用 = ${await main.getByRole('button', { name: '继续投放' }).isDisabled()}`)
  await main.getByRole('button', { name: '转维修' }).click()

  // 快递公司端 · 网点
  await tab('网点')
  await shot('courier-stations')
  await main.getByRole('button', { name: /^已满/ }).click()
  await main.getByRole('button', { name: '指派清运' }).first().click()
  await main.getByRole('switch').first().click()
  await shot('courier-stations-full')
  await main.getByRole('button', { name: '模拟清运完成' }).first().click()
  await main.getByRole('button', { name: /^告警/ }).click()
  await shot('courier-stations-warn')

  // 快递公司端 · 数据
  await tab('数据')
  await main.locator('button[aria-expanded]').first().click()
  await shot('courier-data')
  console.log(`今日结算行：${(await main.locator('button[aria-expanded]').first().innerText()).replace(/\n+/g, ' ')}`)
  await main.getByRole('button', { name: '上周' }).click()
  await shot('courier-data-last-week')
  console.log(`顶栏切到快递公司端后，已存身份 = ${await saved()}`)
  await ctx.close()
}

/* ---------- 其他尺寸：真实手机高度、窄屏、宽屏、桌面外框 ---------- */
const ROUTES = ['merchant/overview', 'merchant/orders', 'merchant/assets', 'merchant/me', 'courier/tasks', 'courier/scan', 'courier/stations', 'courier/data']
for (const [name, width, height] of [
  ['iphone-390', 390, 844],
  ['android-360', 360, 740],
  ['iphone-430', 430, 932],
  ['desktop', 1280, 900],
]) {
  const { ctx, page } = await enter({ width, height })
  await page.waitForTimeout(250)
  await checkOverflow(page, `${name} identity`)
  await page.screenshot({ path: path.join(OUT, `size-${name}-identity.png`) })
  await chooseIdentity(page, '商家')
  for (const r of ROUTES) {
    await page.goto(`${BASE}#/biz/${r}`)
    await page.waitForSelector('nav button[aria-current=page]')
    await page.waitForTimeout(250)
    await checkOverflow(page, `${name} ${r}`)
    if (name === 'iphone-390' || (name === 'desktop' && r === 'merchant/overview')) await page.screenshot({ path: path.join(OUT, `size-${name}-${r.replace('/', '-')}.png`) })
  }
  await ctx.close()
}

/* ---------- 总览图 ---------- */
{
  const files = readdirSync(OUT).filter((f) => /^\d\d-.*\.png$/.test(f)).sort()
  const page = await browser.newPage({ viewport: { width: 1990, height: 1140 } })
  for (let i = 0; i < files.length; i += 6) {
    const group = files.slice(i, i + 6)
    await page.setContent(
      `<body style="margin:0;background:#8a94a0;display:flex;gap:8px;padding:8px;font:13px sans-serif;color:#fff">${group
        .map((f) => `<figure style="margin:0"><img width="322" src="data:image/png;base64,${readFileSync(path.join(OUT, f)).toString('base64')}"><figcaption>${f}</figcaption></figure>`)
        .join('')}</body>`,
    )
    await page.screenshot({ path: path.join(OUT, `sheet-${i / 6 + 1}.png`) })
  }
}

await browser.close()
console.log(`errors: ${errors.length ? '\n' + errors.join('\n') : 'none'}`)
console.log(`horizontal overflow: ${overflow.length ? '\n' + overflow.join('\n') : 'none'}`)
