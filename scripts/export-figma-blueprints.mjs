import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const BASE = process.env.BASE ?? 'http://127.0.0.1:3001/'
const OUT = new URL('../figma-plugin/blueprints.generated.js', import.meta.url)

const screens = [
  ['01 · Welcome', '/welcome'],
  ['02 · Home', '/'],
  ['03 · Notifications', '/notifications'],
  ['04 · Map', '/map'],
  ['05 · Map Search', '/map/search'],
  ['06 · Station Detail', '/station/s02'],
  ['07 · Favorites', '/favorites'],
  ['08 · Scan', '/scan'],
  ['09 · Package Info', '/scan/RP-B-240817/info'],
  ['10 · Return Guide', '/scan/RP-B-240817/guide'],
  ['11 · Choose Station', '/scan/RP-B-240817/station'],
  ['12 · Confirm Return', '/scan/RP-B-240817/confirm/s01'],
  ['13 · Return Success', '/scan/RP-B-239544/success'],
  ['14 · Points Credited', '/scan/RP-B-239544/points'],
  ['15 · Rewards', '/rewards'],
  ['16 · Reward Detail', '/rewards/r04'],
  ['17 · Redeem Confirm', '/rewards/r04/confirm'],
  ['18 · Redeem Success', '/redeemed/C0003'],
  ['19 · Coupons', '/coupons'],
  ['20 · Coupon Detail', '/coupons/C0003'],
  ['21 · Points Ledger', '/points'],
  ['22 · Membership Tiers', '/tiers'],
  ['23 · Points Rules', '/rules'],
  ['24 · Environmental Impact', '/impact'],
  ['25 · Platform Impact', '/impact/platform'],
  ['26 · Impact Method', '/impact/method'],
  ['27 · Partners', '/partners'],
  ['28 · Partner Detail', '/partners/hemu'],
  ['29 · My Packages', '/packages'],
  ['30 · Package Detail', '/packages/RP-B-240817'],
  ['31 · Package Tracking', '/packages/RP-B-240102/tracking'],
  ['32 · Appeal', '/packages/RP-B-118205/appeal'],
  ['33 · Deposit Management', '/deposit'],
  ['34 · New Deposit Order', '/deposit/new'],
  ['35 · Credit Record', '/credit'],
  ['36 · Community', '/community'],
  ['37 · Challenge Detail', '/challenge/season'],
  ['38 · Leaderboard', '/leaderboard'],
  ['39 · Invite Friends', '/invite'],
  ['40 · Team Challenge', '/team'],
  ['41 · Profile', '/profile'],
  ['42 · Edit Profile', '/profile/edit'],
  ['43 · Achievements', '/achievements'],
  ['44 · Return History', '/history'],
  ['45 · Support', '/support'],
  ['46 · Settings', '/settings'],
  ['47 · Demo Console', '/demo'],
]

const rgba = (value) => {
  if (!value || value === 'transparent') return null
  const match = value.match(/rgba?\(([^)]+)\)/)
  if (!match) return null
  const parts = match[1].split(/[ ,/]+/).filter(Boolean).map(Number)
  if (parts.length < 3) return null
  const [r, g, b, a = 1] = parts
  if (!Number.isFinite(r + g + b + a) || a <= 0.005) return null
  return { r: r / 255, g: g / 255, b: b / 255, a }
}

async function capture(page, name, route) {
  await page.goto(`${BASE}#${route}`)
  await page.waitForTimeout(500)
  await page.evaluate(() => document.fonts.ready)

  return page.evaluate(({ name, route }) => {
    const phone = document.getElementById('phone')
    if (!phone) throw new Error(`Missing #phone for ${route}`)
    const base = phone.getBoundingClientRect()
    let order = 0
    let contentBottom = base.height

    const round = (n) => Math.round(n * 100) / 100
    const parseNumber = (value, fallback = 0) => {
      const number = Number.parseFloat(value)
      return Number.isFinite(number) ? number : fallback
    }
    const parseColor = (value) => {
      if (!value || value === 'transparent') return null
      const match = value.match(/rgba?\(([^)]+)\)/)
      if (!match) return null
      const parts = match[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      if (parts.length < 3) return null
      const [r, g, b, a = 1] = parts
      if (a <= 0.005) return null
      return { r: r / 255, g: g / 255, b: b / 255, a }
    }
    const safeRect = (rect) => ({
      x: round(rect.left - base.left),
      y: round(rect.top - base.top),
      width: round(rect.width),
      height: round(rect.height),
    })
    const visible = (style, rect) =>
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      Number(style.opacity || 1) > 0.005 &&
      rect.width > 0.2 &&
      rect.height > 0.2 &&
      rect.right > base.left - 240 &&
      rect.left < base.right + 240 &&
      rect.bottom > base.top - 240 &&
      rect.top < base.top + 5000

    const cleanSvg = (element, style) => {
      const clone = element.cloneNode(true)
      clone.querySelectorAll('*').forEach((node) => {
        for (const attr of ['stroke', 'fill', 'color']) {
          if (node.getAttribute(attr) === 'currentColor') node.setAttribute(attr, style.color)
        }
      })
      for (const attr of ['stroke', 'fill', 'color']) {
        if (clone.getAttribute(attr) === 'currentColor') clone.setAttribute(attr, style.color)
      }
      clone.removeAttribute('class')
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      return clone.outerHTML
    }

    const relativeBox = (rect, parentRect) => ({
      x: round(rect.left - parentRect.left),
      y: round(rect.top - parentRect.top),
      width: round(rect.width),
      height: round(rect.height),
    })
    const shortText = (element) => (element.innerText || element.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 28)
    const frameName = (element) => {
      const explicit = element.getAttribute('data-figma-name')
      if (explicit) return explicit
      const tag = element.tagName.toLowerCase()
      const copy = shortText(element)
      if (tag === 'header') return 'Header'
      if (tag === 'nav') return 'Bottom Navigation'
      if (tag === 'main') return 'Main Content'
      if (tag === 'section') return copy ? `Section · ${copy}` : 'Section'
      if (tag === 'article') return copy ? `Card · ${copy}` : 'Card'
      if (tag === 'button') return copy ? `Button · ${copy}` : `Button · ${element.getAttribute('aria-label') || 'Action'}`
      if (tag === 'a') return copy ? `Link · ${copy}` : `Link · ${element.getAttribute('aria-label') || element.getAttribute('href') || 'Action'}`
      if (element.classList.contains('rounded-card')) return copy ? `Card · ${copy}` : 'Card'
      if (element.id === 'phone') return 'Phone'
      const classHint = [...element.classList].find((value) => !value.includes(':') && !value.includes('[') && /^[a-z][a-z0-9-]+$/.test(value))
      return classHint ? `Group · ${classHint}` : `Group · ${tag}`
    }
    const textStyle = (style, opacity) => ({
      color: parseColor(style.color),
      opacity,
      fontSize: parseNumber(style.fontSize, 14),
      fontWeight: Number(style.fontWeight) || 400,
      lineHeight: style.lineHeight === 'normal' ? parseNumber(style.fontSize, 14) * 1.2 : parseNumber(style.lineHeight),
      letterSpacing: style.letterSpacing === 'normal' ? 0 : parseNumber(style.letterSpacing),
      align: style.textAlign,
      family: style.fontFamily,
    })
    const inlineText = (element) => {
      let value = ''
      const collect = (node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          value += (node.textContent || '').replace(/\s+/g, ' ')
          return
        }
        if (!(node instanceof Element)) return
        if (node.tagName.toLowerCase() === 'br') {
          value = value.replace(/\s+$/, '') + '\n'
          return
        }
        for (const child of node.childNodes) collect(child)
      }
      collect(element)
      return value.split('\n').map((line) => line.trim()).join('\n').trim()
    }
    const isInlineTextContainer = (element) => {
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) return false
      if (element.querySelector('svg, img, input, textarea')) return false
      const children = [...element.children]
      if (!children.length) return true
      return children.every((child) => {
        if (child.tagName.toLowerCase() === 'br') return true
        const display = getComputedStyle(child).display
        return display === 'inline' || display === 'inline-block'
      })
    }
    const appendText = (children, text, rect, parentRect, style, opacity, namePrefix = 'Text') => {
      const normalized = String(text || '').trim()
      if (!normalized || !visible(style, rect)) return
      const box = relativeBox(rect, parentRect)
      const blockWidth = ['block', 'flex', 'grid', 'inline-flex'].includes(style.display)
        ? Math.max(box.width, round(rect.width))
        : box.width + 1
      children.push({
        type: 'text',
        name: `${namePrefix} · ${normalized.replace(/\s+/g, ' ').slice(0, 28)}`,
        ...box,
        width: round(blockWidth),
        text: normalized,
        ...textStyle(style, opacity),
        order: order++,
      })
      contentBottom = Math.max(contentBottom, rect.bottom - base.top)
    }
    const appendElement = (element, children, parentRect) => {
      if (!(element instanceof Element)) return
      const style = getComputedStyle(element)
      const rect = element.getBoundingClientRect()
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity || 1) <= 0.005) return

      if (style.display === 'contents' || rect.width <= 0.2 || rect.height <= 0.2) {
        for (const child of element.childNodes) {
          if (child.nodeType === Node.ELEMENT_NODE) appendElement(child, children, parentRect)
        }
        return
      }
      if (!visible(style, rect)) return
      const opacity = Number(style.opacity || 1)
      const box = relativeBox(rect, parentRect)
      contentBottom = Math.max(contentBottom, rect.bottom - base.top)

      if (element instanceof SVGElement && element.tagName.toLowerCase() === 'svg') {
        children.push({ type: 'svg', name: `Icon · ${element.getAttribute('aria-label') || 'Vector'}`, ...box, svg: cleanSvg(element, style), opacity, order: order++ })
        return
      }
      if (element instanceof HTMLImageElement) {
        children.push({ type: 'image', name: `Image · ${(element.getAttribute('src') || element.currentSrc).split('/').pop()}`, ...box, src: element.getAttribute('src') || element.currentSrc, opacity, radius: parseNumber(style.borderTopLeftRadius), order: order++ })
        return
      }

      const fill = parseColor(style.backgroundColor)
      const border = parseColor(style.borderTopColor)
      const borderWidth = parseNumber(style.borderTopWidth)
      const shadow = style.boxShadow && style.boxShadow !== 'none' ? style.boxShadow : null
      const frame = {
        type: 'frame',
        name: frameName(element),
        ...box,
        fill,
        border: border && borderWidth > 0 ? border : null,
        borderWidth,
        radius: parseNumber(style.borderTopLeftRadius),
        opacity,
        shadow,
        clipsContent: ['hidden', 'auto', 'scroll'].includes(style.overflow) || ['hidden', 'auto', 'scroll'].includes(style.overflowY),
        order: order++,
        children: [],
      }
      children.push(frame)

      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        appendText(frame.children, element.value || element.placeholder, rect, rect, style, opacity)
        return
      }

      if (isInlineTextContainer(element)) {
        const value = inlineText(element)
        if (value) {
          const range = document.createRange()
          range.selectNodeContents(element)
          const textRect = range.getBoundingClientRect()
          appendText(frame.children, value, textRect, rect, style, 1)
        }
        return
      }

      for (const child of element.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          const value = (child.textContent || '').replace(/\s+/g, ' ').trim()
          if (!value) continue
          const range = document.createRange()
          range.selectNodeContents(child)
          appendText(frame.children, value, range.getBoundingClientRect(), rect, style, 1)
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          appendElement(child, frame.children, rect)
        }
      }
    }

    const tree = []
    for (const child of phone.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE) appendElement(child, tree, base)
    }
    return {
      name,
      route,
      width: round(base.width),
      height: round(base.height),
      contentHeight: Math.min(5000, Math.ceil(contentBottom)),
      tree,
    }
  }, { name, route })
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))

await page.goto(BASE)
await page.evaluate(() => {
  localStorage.clear()
  // 身份选择页在 /welcome 之前；这里固定为消费者，保持原有的截取顺序
  localStorage.setItem('xutu-identity-v1', JSON.stringify({ state: { identity: 'consumer' }, version: 1 }))
})
await page.reload()
await page.waitForTimeout(300)

const output = []
for (let index = 0; index < screens.length; index += 1) {
  const [name, route] = screens[index]
  if (index === 1) {
    await page.getByText('下一步', { exact: false }).first().click()
    await page.getByText('下一步', { exact: false }).first().click()
    await page.getByText('开始使用', { exact: false }).first().click()
    await page.getByText('进入续途', { exact: false }).first().click()
    await page.waitForTimeout(200)
    await page.evaluate(() => {
      const raw = localStorage.getItem('repack-demo-v2')
      if (!raw) throw new Error('Missing persisted demo store')
      const data = JSON.parse(raw)
      data.state.onboarded = true
      data.state.locationGranted = true
      localStorage.setItem('repack-demo-v2', JSON.stringify(data))
    })
  }
  output.push(await capture(page, name, route))
  process.stdout.write(`${String(index + 1).padStart(2, '0')}/${screens.length} ${name}\n`)
}

const imageFiles = {
  '/images/comvey-pouch.png': new URL('../public/images/comvey-pouch.png', import.meta.url),
  '/images/ecomail-bag-cutout.png': new URL('../public/images/ecomail-bag-cutout.png', import.meta.url),
  '/images/ecomail-bag.png': new URL('../public/images/ecomail-bag.png', import.meta.url),
}
const images = {}
for (const [key, file] of Object.entries(imageFiles)) images[key] = (await readFile(file)).toString('base64')

const header = `/* Generated from ${BASE} on ${new Date().toISOString()}. Do not edit by hand. */\n`
const source = `${header}const REPACK_BLUEPRINTS = ${JSON.stringify({ version: 3, width: 390, height: 844, screens: output, images })};\n`
await writeFile(OUT, source)
await browser.close()

console.log(`Generated ${output.length} editable screen blueprints at ${OUT.pathname}`)
if (errors.length) console.warn(`Browser errors: ${errors.join(' | ')}`)
