// 续途 App 设计稿导入（Figma 插件主体）。数据在文件开头的 XUTU 里，由 scripts/figma/export.mjs 生成。
// 只画 App 的界面本身：每个界面一个画框（一屏是 390×844，长页更高），里面全是可编辑的原生图层（画框、文字、矢量、图片填充）。
// 不删除、不修改文件里已有的任何东西。
;(async function () {
  var GAP = 80
  var ROW_GAP = 200 // 每个模块一排，排与排之间留宽一点
  var CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F]/

  function solid(c) { return { type: 'SOLID', color: { r: c.r, g: c.g, b: c.b }, opacity: c.a } }
  function each(node, fn) { fn(node); if (node.kids) for (var i = 0; i < node.kids.length; i++) each(node.kids[i], fn) }

  try {
    figma.notify('正在生成续途 App 界面…', { timeout: 3000 })

    // ---- 字体：拉丁字母和数字用 Geist（没有就用 Inter），中文用苹方（没有就用思源 / Noto） ----
    var index = {}
    var available = await figma.listAvailableFontsAsync()
    for (var i = 0; i < available.length; i++) {
      var fn = available[i].fontName
      if (!index[fn.family]) index[fn.family] = []
      index[fn.family].push(fn.style)
    }
    function pickFamily(list) { for (var k = 0; k < list.length; k++) if (index[list[k]]) return list[k]; return 'Inter' }
    var LATIN = pickFamily(['Geist', 'Inter'])
    var CJK = pickFamily(['PingFang SC', 'Noto Sans SC', 'Source Han Sans SC', 'Noto Sans CJK SC', 'Inter'])
    var MONO = pickFamily(['SF Mono', 'Menlo', 'Roboto Mono', 'JetBrains Mono', 'Courier New', 'Inter'])
    var CJK_RUN = /[^\u0020-\u024F\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\n]+/g
    var PREFS = {
      300: ['Light', 'Regular'],
      400: ['Regular', 'Normal', 'Book'],
      500: ['Medium', 'Regular'],
      600: ['SemiBold', 'Semibold', 'Semi Bold', 'Demibold', 'Medium', 'Bold'],
      700: ['Bold', 'SemiBold', 'Semibold', 'Medium'],
    }
    function fontFor(family, weight) {
      var w = weight <= 300 ? 300 : weight <= 400 ? 400 : weight <= 500 ? 500 : weight <= 600 ? 600 : 700
      var styles = index[family] || ['Regular']
      var prefs = PREFS[w]
      for (var k = 0; k < prefs.length; k++) if (styles.indexOf(prefs[k]) >= 0) return { family: family, style: prefs[k] }
      return { family: family, style: styles.indexOf('Regular') >= 0 ? 'Regular' : styles[0] }
    }
    var wanted = {}
    function want(f) { wanted[f.family + '|' + f.style] = f }
    want({ family: 'Inter', style: 'Regular' })
    XUTU.screens.forEach(function (s) {
      s.tree.forEach(function (n) {
        each(n, function (k) {
          if (k.t !== 'text') return
          want(fontFor(CJK, k.weight))
          want(fontFor(k.mono ? MONO : LATIN, k.weight))
        })
      })
    })
    var keys = Object.keys(wanted)
    var loaded = {}
    for (var j = 0; j < keys.length; j++) {
      try { await figma.loadFontAsync(wanted[keys[j]]); loaded[keys[j]] = true } catch (e) { /* 少一款字体不影响其余内容 */ }
    }
    // 只用确实加载成功的字体；没加载上的退回 Inter Regular（Figma 里一定有）
    function usable(f) { return loaded[f.family + '|' + f.style] ? f : { family: 'Inter', style: 'Regular' } }

    // ---- 图片（3D 物件是渲染出来的位图，作为图片填充放进去，可以整张替换） ----
    var hashes = {}
    function imageHash(src) {
      if (!hashes[src]) hashes[src] = figma.createImage(figma.base64Decode(XUTU.images[src].png)).hash
      return hashes[src]
    }

    function mkText(n, parent) {
      var t = figma.createText()
      parent.appendChild(t)
      // 整段先用英文字体（等宽编号用等宽字体），再把其中的中文一段段换成中文字体
      var base = n.mono ? MONO : LATIN
      t.fontName = usable(fontFor(base, n.weight))
      t.characters = n.text
      t.fontSize = n.size
      if (base !== CJK) {
        var m
        var cf = usable(fontFor(CJK, n.weight))
        CJK_RUN.lastIndex = 0
        while ((m = CJK_RUN.exec(n.text))) {
          try { t.setRangeFontName(m.index, m.index + m[0].length, cf) } catch (e) { /* 忽略 */ }
        }
      }
      if (n.under) { try { t.textDecoration = 'UNDERLINE' } catch (e) { /* 忽略 */ } }
      t.lineHeight = { value: n.lh, unit: 'PIXELS' }
      if (n.ls) t.letterSpacing = { value: n.ls, unit: 'PIXELS' }
      t.fills = [solid(n.color)]
      t.name = n.name
      var y = n.y + (n.h - n.lines * n.lh) / 2
      if (n.trunc > 0) {
        t.textAutoResize = 'HEIGHT'
        t.resize(Math.max(n.trunc, 1), t.height)
        try { t.textTruncation = 'ENDING'; t.maxLines = 1 } catch (e) { /* 旧版本没有这个属性 */ }
        t.x = n.x
      } else if (n.lines > 1 && n.text.indexOf('\n') >= 0) {
        // 折行已经按 App 里的实际位置写进文字里了：不限宽度，免得字宽略有出入时再多折一行
        t.textAutoResize = 'WIDTH_AND_HEIGHT'
        t.textAlignHorizontal = n.anchor === 'C' ? 'CENTER' : n.anchor === 'R' ? 'RIGHT' : 'LEFT'
        t.x = n.anchor === 'C' ? n.x + (n.w - t.width) / 2 : n.anchor === 'R' ? n.x + n.w - t.width : n.x
      } else if (n.lines > 1) {
        t.textAutoResize = 'HEIGHT'
        t.textAlignHorizontal = n.align === 'center' ? 'CENTER' : n.align === 'right' || n.align === 'end' ? 'RIGHT' : 'LEFT'
        t.resize(n.w + 1, t.height)
        t.x = n.x
      } else {
        t.textAutoResize = 'WIDTH_AND_HEIGHT'
        t.textAlignHorizontal = n.anchor === 'C' ? 'CENTER' : n.anchor === 'R' ? 'RIGHT' : 'LEFT'
        t.x = n.anchor === 'C' ? n.x + (n.w - t.width) / 2 : n.anchor === 'R' ? n.x + n.w - t.width : n.x
      }
      t.y = y
      return t
    }

    function mkImage(n, parent, src, name) {
      var r = figma.createRectangle()
      parent.appendChild(r)
      r.name = name
      r.x = n.x
      r.y = n.y
      r.resize(Math.max(n.w, 0.01), Math.max(n.h, 0.01))
      r.fills = [{ type: 'IMAGE', imageHash: imageHash(src), scaleMode: 'FIT' }]
      if (n.opacity < 1) r.opacity = n.opacity
      return r
    }

    function mkSvg(n, parent) {
      var node
      try {
        node = figma.createNodeFromSvg(n.svg)
      } catch (e) {
        try { node = figma.createNodeFromSvg(n.svg.replace(/<text[\s\S]*?<\/text>/g, '')) } catch (e2) { node = figma.createFrame(); node.resize(Math.max(n.w, 0.01), Math.max(n.h, 0.01)); node.fills = [] }
      }
      parent.appendChild(node)
      node.name = n.name
      node.x = n.x
      node.y = n.y
      try { node.clipsContent = false } catch (e) { /* 不是画框就算了 */ }
      if (n.rot) {
        // 绕中心旋转：Figma 的旋转是绕左上角的，这里直接写变换矩阵
        var a = (n.rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), cx = n.x + n.w / 2, cy = n.y + n.h / 2
        try { node.relativeTransform = [[co, -si, cx - (co * n.w) / 2 + (si * n.h) / 2], [si, co, cy - (si * n.w) / 2 - (co * n.h) / 2]] } catch (e) { /* 忽略 */ }
      }
      if (n.opacity < 1) node.opacity = n.opacity
      return node
    }

    function mkFrame(n, parent) {
      var f = figma.createFrame()
      parent.appendChild(f)
      f.name = n.name
      f.x = n.x
      f.y = n.y
      f.resize(Math.max(n.w, 0.01), Math.max(n.h, 0.01))
      f.fills = n.fill ? [solid(n.fill)] : []
      f.clipsContent = !!n.clip || !!n.bg
      f.topLeftRadius = n.radius[0]
      f.topRightRadius = n.radius[1]
      f.bottomRightRadius = n.radius[2]
      f.bottomLeftRadius = n.radius[3]
      if (n.border && n.border.color) {
        f.strokes = [solid(n.border.color)]
        f.strokeAlign = 'INSIDE'
        f.strokeTopWeight = n.border.t
        f.strokeRightWeight = n.border.r
        f.strokeBottomWeight = n.border.b
        f.strokeLeftWeight = n.border.l
        if (n.border.dashed) f.dashPattern = [4, 4]
      } else if (n.ring) {
        f.strokes = [solid(n.ring.color)]
        f.strokeWeight = n.ring.width
        f.strokeAlign = 'OUTSIDE'
      }
      if (n.glow) {
        // 模糊的光晕：Figma 里就是图层模糊（半径约为 CSS 模糊值的两倍）
        try { f.effects = [{ type: 'LAYER_BLUR', radius: n.glow * 2, visible: true }] } catch (e) { /* 忽略 */ }
      } else if (n.drops && n.drops.length) {
        f.effects = n.drops.map(function (d) {
          return { type: 'DROP_SHADOW', color: { r: d.color.r, g: d.color.g, b: d.color.b, a: d.color.a }, offset: { x: d.x, y: d.y }, radius: Math.max(0, d.blur + Math.min(0, d.spread)), spread: 0, visible: true, blendMode: 'NORMAL' }
        })
      }
      if (n.opacity < 1) f.opacity = n.opacity
      if (n.bg) mkImage({ x: n.bg.x, y: n.bg.y, w: n.bg.w, h: n.bg.h, opacity: 1 }, f, n.bg.src, '图片 · ' + n.bg.src.split('/').pop().replace(/\.\w+$/, ''))
      for (var k = 0; k < n.kids.length; k++) build(n.kids[k], f)
      return f
    }

    function build(n, parent) {
      if (n.t === 'frame') return mkFrame(n, parent)
      if (n.t === 'text') return mkText(n, parent)
      if (n.t === 'svg') return mkSvg(n, parent)
      if (n.t === 'img') return mkImage(n, parent, n.src, n.name)
    }

    // ---- 放在哪：优先新建一页；文件页数到上限建不了的话，就放在当前页已有内容的右边 ----
    var page = null
    var startX = 0
    var startY = 0
    try {
      page = figma.createPage()
      page.name = '续途 App 设计稿'
      await figma.setCurrentPageAsync(page)
    } catch (e) {
      page = figma.currentPage
      var right = null
      for (var c = 0; c < page.children.length; c++) {
        var ch = page.children[c]
        if (right === null || ch.x + ch.width > right) right = ch.x + ch.width
        if (c === 0 || ch.y < startY) startY = ch.y
      }
      startX = right === null ? 0 : right + 400
    }

    // 每排的高度取这一排里最高的界面（长页比一屏高得多），一排排往下摆
    var rowH = {}
    var rowY = {}
    var maxRow = 0
    XUTU.screens.forEach(function (sc0) { rowH[sc0.row] = Math.max(rowH[sc0.row] || 0, sc0.h); if (sc0.row > maxRow) maxRow = sc0.row })
    var yy = startY
    for (var rr = 0; rr <= maxRow; rr++) { rowY[rr] = yy; yy += (rowH[rr] || 0) + ROW_GAP }

    var made = []
    for (var s = 0; s < XUTU.screens.length; s++) {
      var sc = XUTU.screens[s]
      var frame = figma.createFrame()
      page.appendChild(frame)
      frame.name = sc.name
      frame.resize(sc.w, sc.h)
      frame.x = startX + sc.col * (sc.w + GAP)
      frame.y = rowY[sc.row]
      frame.fills = sc.bg ? [solid(sc.bg)] : []
      frame.clipsContent = true
      for (var q = 0; q < sc.tree.length; q++) build(sc.tree[q], frame)
      made.push(frame)
    }
    figma.currentPage.selection = made
    figma.viewport.scrollAndZoomIntoView(made)
    figma.closePlugin('续途：已生成 ' + made.length + ' 个界面（中文 ' + CJK + '，英文和数字 ' + LATIN + '）')
  } catch (err) {
    console.error(err)
    figma.closePlugin('续途导入失败：' + (err && err.message ? err.message : String(err)))
  }
})()
