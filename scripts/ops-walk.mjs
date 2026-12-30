// 运营工作台（#/ops）走查：以消费者身份进入后直接打开 #/ops，逐个视图截图，并跑一遍完整流转。
// 用法：开发服务器运行时执行 `BASE=http://127.0.0.1:5173/ node scripts/ops-walk.mjs`，截图存到 shots/ops/。
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const BASE = process.env.BASE ?? 'http://127.0.0.1:5173/'
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'ops')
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
  await page.getByRole('button', { name: '以消费者身份进入' }).click()
  await page.getByText('跳过').click()
  await page.getByText('进入续途').click()
  await page.goto(`${BASE}#/ops`)
  return { ctx, page }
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
  const { ctx, page } = await enter({ width: 390, height: 1500 })
  let i = 0
  const shot = async (label) => {
    await page.waitForTimeout(380)
    await checkOverflow(page, label)
    await page.screenshot({ path: path.join(OUT, `${String(++i).padStart(2, '0')}-${label}.png`) })
  }
  const kpi = () => page.$$eval('.bg-forest .grid > button', (els) => els.map((b) => b.innerText.replace(/\n+/g, ' | ')).join('  ||  '))
  const sheet = page.locator('[role=dialog]')
  const closeSheet = async () => {
    await page.keyboard.press('Escape')
    await sheet.waitFor({ state: 'detached' })
  }

  await page.waitForSelector('text=当前门店')
  await shot('merchant-heat')
  console.log(`merchant KPI: ${await kpi()}`)

  await page.getByRole('button', { name: /^周二 14:00–16:00/ }).click()
  await shot('merchant-heat-cell-sheet')
  await closeSheet()
  await page.getByRole('button', { name: '切换为表格' }).click()
  await shot('merchant-heat-table')
  await page.getByRole('button', { name: '时间轴', exact: true }).click()
  await shot('merchant-timeline')
  await page.getByRole('button', { name: '分流表', exact: true }).click()
  await shot('merchant-flow')

  // 商家端：领用到店 → 绑定订单并发出 → 模拟签收
  await page.getByRole('group', { name: '按状态筛选' }).getByRole('button', { name: /^可再次投放/ }).click()
  await page.locator('ul.divide-y > li > button').first().click()
  const id = (await sheet.locator('h2').innerText()).trim()
  await shot('merchant-pkg-sheet')
  for (const label of ['领用到店', '绑定订单并发出', '模拟签收']) {
    await sheet.getByRole('button', { name: label }).click()
    await page.waitForTimeout(120)
  }
  await shot('merchant-pkg-awaiting-return')
  console.log(`${id}: 商家端不能确认入站 = ${await sheet.getByRole('button', { name: '确认入站' }).isDisabled()}`)

  // 切到站点运营端：确认入站 → 送入质检 → 质检通过 → 清洁完成
  await sheet.getByRole('button', { name: '切换到快递站点运营端' }).click()
  for (const label of ['确认入站', '送入质检', '质检通过，送清洁', '清洁完成，入库']) {
    await sheet.getByRole('button', { name: label }).click()
    await page.waitForTimeout(120)
  }
  await shot('station-pkg-ready-again')
  console.log(`${id}: 当前状态 ${(await sheet.locator('span.h-7.rounded-full').first().innerText()).trim()}`)
  await closeSheet()

  // 站点运营端
  await page.getByRole('group', { name: '按状态筛选' }).getByRole('button', { name: /^全部/ }).click()
  await page.getByRole('button', { name: '热力图', exact: true }).click()
  await shot('station-heat')
  console.log(`station KPI: ${await kpi()}`)
  await page.locator('.bg-forest .grid > button').nth(1).click()
  await shot('station-flow-qc')
  await page.getByRole('group', { name: '按状态筛选' }).getByRole('button', { name: /^全部/ }).click()
  await page.getByRole('group', { name: '按状态筛选' }).getByRole('button', { name: /^待质检/ }).click()
  await page.locator('ul.divide-y > li > button').first().click()
  await sheet.getByRole('button', { name: '判定报废' }).click()
  await shot('station-pkg-confirm-end')
  await sheet.getByRole('button', { name: '取消' }).click()
  await closeSheet()

  await page.getByRole('button', { name: /^切换/ }).first().click().catch(() => {})
  await page.getByText('当前站点').click()
  await shot('site-sheet')
  await sheet.getByRole('button', { name: /张江驿站/ }).click()
  await page.getByRole('button', { name: /^筛选/ }).click()
  await sheet.getByRole('button', { name: '近 7 天' }).click()
  await shot('filter-sheet')
  await sheet.getByRole('button', { name: '完成' }).click()
  await shot('station-single-site-7d')

  await page.getByPlaceholder('搜索包装编号 / 订单号').fill('XT-B-0001')
  await shot('search')
  await page.getByPlaceholder('搜索包装编号 / 订单号').fill('不存在')
  await shot('empty')
  await ctx.close()
}

/* ---------- 其他尺寸：真实手机高度、窄屏、宽屏、桌面外框 ---------- */
for (const [name, width, height] of [
  ['iphone-390', 390, 844],
  ['android-360', 360, 740],
  ['iphone-430', 430, 932],
  ['desktop', 1280, 900],
]) {
  const { ctx, page } = await enter({ width, height })
  await page.getByText('运营工作台').click()
  await page.waitForSelector('text=当前门店')
  for (const view of ['热力图', '时间轴', '分流表']) {
    await page.getByRole('button', { name: view, exact: true }).click()
    await page.waitForTimeout(250)
    await checkOverflow(page, `${name} ${view}`)
  }
  await page.locator('ul.divide-y > li > button').first().click()
  await page.waitForTimeout(350)
  await checkOverflow(page, `${name} 包装弹层`)
  await page.screenshot({ path: path.join(OUT, `size-${name}.png`) })
  await ctx.close()
}

await browser.close()
console.log(`errors: ${errors.length ? '\n' + errors.join('\n') : 'none'}`)
console.log(`horizontal overflow: ${overflow.length ? '\n' + overflow.join('\n') : 'none'}`)
