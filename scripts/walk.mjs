// End-to-end walk through the prototype with real clicks. Saves screenshots to ./shots.
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const BASE = process.env.BASE ?? 'http://127.0.0.1:5173/'
const out = fileURLToPath(new URL('../shots/', import.meta.url))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))

let i = 0
const shot = async (name) => {
  await page.waitForTimeout(350)
  await page.screenshot({ path: `${out}${String(++i).padStart(2, '0')}-${name}.png` })
}
const go = async (hash) => {
  await page.goto(`${BASE}#${hash}`)
  await page.waitForTimeout(250)
}
const tap = (text, opts = {}) => page.getByText(text, { exact: false, ...opts }).first().click()
const balance = async () => {
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('repack-demo-v2')).state)
  return s.ledger.reduce((a, e) => a + e.points, 0)
}
const log = (...a) => console.log(...a)

// identity, then onboarding
await go('/')
await page.waitForTimeout(350)
await page.screenshot({ path: `${out}00-identity.png` })
await page.getByRole('button', { name: '以消费者身份进入' }).click()
await shot('welcome-1')
await tap('下一步'); await tap('下一步'); await shot('welcome-3')
await tap('开始使用'); await shot('login')
await tap('进入续途')
await shot('home')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 620)); await shot('home-2')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 1400)); await shot('home-3')
const b0 = await balance(); log('balance at start', b0)

// deposit + internal credit
await go('/credit'); await shot('credit-record')
await go('/deposit'); await shot('deposit-current')
await tap('收支记录'); await shot('deposit-history')
await go('/deposit/new'); await shot('deposit-new-order')

// map
await go('/map'); await shot('map-permission')
await tap('允许使用位置'); await shot('map')
await page.getByLabel(/演示智能回收柜 · 澄江苑北门/).click(); await shot('map-marker')
await tap('查看网点详情'); await shot('station-detail')
await page.getByLabel('收藏网点').click(); await shot('station-fav')
await go('/map'); await page.getByLabel('切换为列表').click(); await shot('map-list')
await go('/map/search'); await page.getByLabel('搜索回收网点').fill('回收柜'); await shot('search')
await page.getByLabel('搜索回收网点').fill('北京'); await shot('search-other-city')

// scan: error cases first
await go('/scan'); await shot('scan')
await tap('无效二维码'); await page.waitForTimeout(1300); await shot('scan-invalid')
await tap('重新扫码')
await tap('已归还的包装'); await page.waitForTimeout(1300); await shot('scan-already')
await tap('重新扫码')
// happy path
await tap('RP-B-240817'); await page.waitForTimeout(1300); await shot('scan-result')
log('balance after package scan (must be unchanged)', await balance())
await tap('查看包装信息'); await shot('pkg-info')
await tap('查看归还指引'); await shot('guide')
await tap('选择回收网点'); await shot('choose-station')
await tap('我已到达网点，去确认'); await shot('confirm-scan')
await tap('模拟扫到其他网点的码'); await page.waitForTimeout(1300); await shot('confirm-mismatch')
await tap('工作人员确认'); await shot('confirm-staff')
await page.getByPlaceholder('······').fill('000000'); await tap('确认交付'); await shot('confirm-wrong-code')
await tap('扫网点码')
await tap('模拟扫描本网点的二维码'); await page.waitForTimeout(1500); await shot('verifying')
log('balance while Returning (must be unchanged)', await balance())
await page.waitForURL(/success/, { timeout: 8000 }); await shot('return-success')
await tap('查看积分到账'); await shot('points-credited')
const b1 = await balance(); log('balance after verified return', b1, 'delta', b1 - b0)

// rewards
await tap('去兑换'); await shot('rewards')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 420)); await shot('rewards-grid')
await go('/rewards/r04'); await shot('reward-detail')
await tap('立即兑换'); await shot('redeem-confirm')
await page.getByRole('button', { name: /确认兑换/ }).dblclick(); await page.waitForURL(/redeemed/); await shot('redeem-success')
const b2 = await balance(); log('balance after redeem (double-click)', b2, 'delta', b2 - b1)
await tap('查看优惠券'); await shot('coupon-detail')
await go('/coupons'); await shot('coupons')
await go('/points'); await shot('points-ledger')
await go('/tiers'); await shot('tiers')
await go('/rules'); await shot('rules')
await go('/rewards/r13'); await shot('reward-insufficient')

// impact
await go('/impact'); await shot('impact')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 520)); await shot('impact-2')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 1100)); await shot('impact-3')
await go('/impact/platform'); await shot('platform')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 560)); await shot('platform-2')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 1250)); await shot('platform-3')
await go('/impact/method'); await shot('method')

// partners
await go('/partners'); await shot('partners')
await page.getByLabel('搜索合作商家').fill('咖啡'); await shot('partners-search')
await go('/partners/hemu'); await shot('partner-detail')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 520)); await shot('partner-detail-2')

// packages
await go('/packages'); await shot('packages')
await go('/packages/RP-B-240817'); await shot('package-detail')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 420)); await shot('package-lifecycle')
await go('/packages/RP-B-240817/tracking'); await shot('package-tracking')
await go('/packages/RP-B-118205/appeal'); await shot('appeal')
await tap('提交申诉'); await shot('appeal-done')

// community
await go('/community'); await shot('community')
await page.evaluate(() => document.querySelector('.overflow-y-auto').scrollTo(0, 520)); await shot('community-2')
await tap('领取 +30'); await shot('task-claimed')
log('balance after claiming weekly task', await balance())
await go('/challenge/season'); await shot('challenge')
await go('/leaderboard'); await shot('leaderboard')
await go('/invite'); await shot('invite')
await go('/team'); await shot('team')

// profile
await go('/profile'); await shot('profile')
await go('/achievements'); await shot('achievements')
await go('/history'); await shot('history')
await go('/support'); await shot('support')
await go('/settings'); await shot('settings')
await go('/demo'); await shot('demo')
await go('/notifications'); await shot('notifications')
await go('/profile/edit'); await shot('profile-edit')
await go('/favorites'); await shot('favorites')

// failed verification branch
await go('/demo'); await page.getByLabel('让下一次核验失败').click()
await go('/scan/RP-B-118205/station'); await shot('choose-station-l')
await tap('我已到达网点，去确认'); await tap('模拟扫描本网点的二维码')
await page.getByText('核验未通过').first().waitFor({ timeout: 8000 }); await shot('verify-failed')
log('balance after failed verification', await balance())

log('errors:', errors.length ? errors : 'none')
await browser.close()
