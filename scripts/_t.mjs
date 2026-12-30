import { chromium } from 'playwright-core'
const BASE = 'http://127.0.0.1:3001/'
const b = await chromium.launch({ channel: 'chrome' })
const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
await page.goto(BASE); await page.waitForURL(/identity/)
await page.getByText('消费者', { exact: true }).first().click()
await page.getByRole('button', { name: '以消费者身份进入' }).click()
for (const t of ['下一步', '下一步', '开始使用', '进入续途']) { await page.getByText(t, { exact: true }).first().click(); await page.waitForTimeout(300) }
const info = await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('repack-demo-v2')).state
  const out = { keys: Object.keys(st) }
  out.packages = st.packages.map(p => `${p.id}:${p.status}${p.mode ? ':' + p.mode : ''}`)
  out.coupons = (st.coupons || []).map(c => `${c.id}:${c.status || (c.usedAt ? 'used' : 'unused')}`)
  for (const k of Object.keys(st)) if (Array.isArray(st[k])) out['n_' + k] = st[k].length; else if (st[k] && typeof st[k] === 'object') out['o_' + k] = JSON.stringify(st[k]).slice(0, 260); else out['v_' + k] = st[k]
  out.identity = localStorage.getItem('xutu-identity-v1')
  return out
})
console.log(JSON.stringify(info, null, 1).slice(0, 3800))
await b.close()
