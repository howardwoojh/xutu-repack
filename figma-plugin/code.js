// Local development plugin: panel mode and direct phase commands share this file.
const DIRECT_COMMAND = figma.command || '';
if (!DIRECT_COMMAND || DIRECT_COMMAND === 'panel') {
  figma.showUI(__html__, { width: 420, height: 590, themeColors: true });
}

const NS = 'RE:PACK / ';

function rgba(hex) {
  const value = hex.replace('#', '');
  return {
    r: parseInt(value.slice(0, 2), 16) / 255,
    g: parseInt(value.slice(2, 4), 16) / 255,
    b: parseInt(value.slice(4, 6), 16) / 255,
    a: value.length === 8 ? parseInt(value.slice(6, 8), 16) / 255 : 1,
  };
}

async function collection(name, modeName) {
  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  let target = collections.find((item) => item.name === name);
  let created = false;
  if (!target) {
    target = figma.variables.createVariableCollection(name);
    created = true;
  }
  if (target.modes[0].name !== modeName) target.renameMode(target.modes[0].modeId, modeName);
  return { target, modeId: target.modes[0].modeId, created };
}

async function localVariableMap() {
  const variables = await figma.variables.getLocalVariablesAsync();
  return new Map(variables.map((variable) => [`${variable.variableCollectionId}:${variable.name}`, variable]));
}

function setCodeSyntax(variable, syntax) {
  variable.setVariableCodeSyntax('WEB', syntax);
}

async function ensureFontPlan() {
  const available = await figma.listAvailableFontsAsync();
  const families = ['Geist', 'Geist Variable', 'Inter'];
  const family = families.find((candidate) => available.some((font) => font.fontName.family === candidate))
    || available[0].fontName.family;
  const familyFonts = available.filter((font) => font.fontName.family === family).map((font) => font.fontName);

  const findStyle = (wanted) => {
    const aliases = {
      Regular: ['Regular', 'Book', 'Normal'],
      Medium: ['Medium', 'Regular'],
      'Semi Bold': ['Semi Bold', 'SemiBold', 'Demi Bold', 'Medium', 'Bold'],
      Bold: ['Bold', 'Semi Bold', 'SemiBold', 'Medium'],
    };
    for (const candidate of aliases[wanted]) {
      const exact = familyFonts.find((font) => font.style === candidate);
      if (exact) return exact;
    }
    return familyFonts[0];
  };

  const plan = {
    regular: findStyle('Regular'),
    medium: findStyle('Medium'),
    semibold: findStyle('Semi Bold'),
    bold: findStyle('Bold'),
  };
  const unique = [...new Map(Object.values(plan).map((font) => [JSON.stringify(font), font])).values()];
  await Promise.all(unique.map((font) => figma.loadFontAsync(font)));
  return plan;
}

async function ensureCjkFontPlan() {
  const available = await figma.listAvailableFontsAsync();
  const families = ['PingFang SC', 'Noto Sans CJK SC', 'Noto Sans SC', 'Microsoft YaHei', 'Arial Unicode MS'];
  const family = families.find((candidate) => available.some((font) => font.fontName.family === candidate));
  if (!family) return ensureFontPlan();
  const familyFonts = available.filter((font) => font.fontName.family === family).map((font) => font.fontName);
  const pick = (wanted) => {
    const aliases = {
      Regular: ['Regular', 'Normal', 'Book'],
      Medium: ['Medium', 'Regular'],
      'Semi Bold': ['Semibold', 'Semi Bold', 'DemiBold', 'Medium', 'Bold'],
      Bold: ['Bold', 'Semibold', 'Semi Bold', 'Medium'],
    };
    for (const style of aliases[wanted]) {
      const match = familyFonts.find((font) => font.style === style);
      if (match) return match;
    }
    return familyFonts[0];
  };
  const plan = {
    regular: pick('Regular'),
    medium: pick('Medium'),
    semibold: pick('Semi Bold'),
    bold: pick('Bold'),
  };
  const unique = [...new Map(Object.values(plan).map((font) => [JSON.stringify(font), font])).values()];
  await Promise.all(unique.map((font) => figma.loadFontAsync(font)));
  return plan;
}

async function runPhase1() {
  const primitivesResult = await collection(`${NS}Primitives`, 'Value');
  const colorResult = await collection(`${NS}Color`, 'Light');
  const spacingResult = await collection(`${NS}Spacing`, 'Value');
  const radiusResult = await collection(`${NS}Radius`, 'Value');
  const variables = await localVariableMap();

  const primitiveTokens = [
    ['neutral/paper', '#f2f7fb', '--color-paper'],
    ['neutral/card', '#ffffff', '--color-card'],
    ['blue/mist', '#e7eff7', '--color-mist'],
    ['blue/line', '#dbe5ef', '--color-line'],
    ['navy/ink', '#112b4a', '--color-ink'],
    ['navy/ink-2', '#5b6f87', '--color-ink-2'],
    ['navy/ink-3', '#7e8fa3', '--color-ink-3'],
    ['navy/forest', '#122f52', '--color-forest'],
    ['navy/forest-2', '#1d426b', '--color-forest-2'],
    ['navy/forest-3', '#355a80', '--color-forest-3'],
    ['blue/leaf', '#2f74bd', '--color-leaf'],
    ['blue/leaf-soft', '#dcecf9', '--color-leaf-soft'],
    ['blue/sprout', '#91caf4', '--color-sprout'],
    ['neutral/on-forest', '#f7fbff', '--color-on-forest'],
    ['blue/on-forest-2', '#b9cce0', '--color-on-forest-2'],
    ['amber/base', '#a86a12', '--color-amber'],
    ['amber/soft', '#f5e9cf', '--color-amber-soft'],
    ['clay/base', '#b3432e', '--color-clay'],
    ['clay/soft', '#f4ded7', '--color-clay-soft'],
  ];

  const primitiveByCss = new Map();
  let primitiveCreated = 0;
  for (const [name, hex, cssVar] of primitiveTokens) {
    const key = `${primitivesResult.target.id}:${name}`;
    let variable = variables.get(key);
    if (!variable) {
      variable = figma.variables.createVariable(name, primitivesResult.target, 'COLOR');
      variables.set(key, variable);
      primitiveCreated += 1;
    }
    variable.setValueForMode(primitivesResult.modeId, rgba(hex));
    variable.scopes = [];
    setCodeSyntax(variable, `var(${cssVar})`);
    primitiveByCss.set(cssVar, variable);
  }

  const semanticTokens = [
    ['color/bg/paper', '--color-paper', ['FRAME_FILL', 'SHAPE_FILL']],
    ['color/bg/card', '--color-card', ['FRAME_FILL', 'SHAPE_FILL']],
    ['color/bg/mist', '--color-mist', ['FRAME_FILL', 'SHAPE_FILL']],
    ['color/border/default', '--color-line', ['STROKE_COLOR']],
    ['color/text/primary', '--color-ink', ['TEXT_FILL']],
    ['color/text/secondary', '--color-ink-2', ['TEXT_FILL']],
    ['color/text/tertiary', '--color-ink-3', ['TEXT_FILL']],
    ['color/bg/navy', '--color-forest', ['FRAME_FILL', 'SHAPE_FILL']],
    ['color/bg/navy-raised', '--color-forest-2', ['FRAME_FILL', 'SHAPE_FILL']],
    ['color/border/on-navy', '--color-forest-3', ['STROKE_COLOR']],
    ['color/accent/primary', '--color-leaf', ['FRAME_FILL', 'SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR']],
    ['color/accent/soft', '--color-leaf-soft', ['FRAME_FILL', 'SHAPE_FILL']],
    ['color/accent/on-navy', '--color-sprout', ['SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR']],
    ['color/text/on-navy', '--color-on-forest', ['TEXT_FILL']],
    ['color/text/on-navy-secondary', '--color-on-forest-2', ['TEXT_FILL']],
    ['color/status/warning', '--color-amber', ['SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR']],
    ['color/status/warning-soft', '--color-amber-soft', ['FRAME_FILL', 'SHAPE_FILL']],
    ['color/status/error', '--color-clay', ['SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR']],
    ['color/status/error-soft', '--color-clay-soft', ['FRAME_FILL', 'SHAPE_FILL']],
  ];

  let semanticCreated = 0;
  for (const [name, cssVar, scopes] of semanticTokens) {
    const key = `${colorResult.target.id}:${name}`;
    let variable = variables.get(key);
    if (!variable) {
      variable = figma.variables.createVariable(name, colorResult.target, 'COLOR');
      variables.set(key, variable);
      semanticCreated += 1;
    }
    variable.setValueForMode(colorResult.modeId, figma.variables.createVariableAlias(primitiveByCss.get(cssVar)));
    variable.scopes = scopes;
    setCodeSyntax(variable, `var(${cssVar})`);
  }

  const spacingTokens = [
    ['spacing/4', 4, '0.25rem'], ['spacing/8', 8, '0.5rem'], ['spacing/12', 12, '0.75rem'],
    ['spacing/16', 16, '1rem'], ['spacing/20', 20, '1.25rem'], ['spacing/24', 24, '1.5rem'],
    ['spacing/32', 32, '2rem'],
  ];
  let spacingCreated = 0;
  for (const [name, value, syntax] of spacingTokens) {
    const key = `${spacingResult.target.id}:${name}`;
    let variable = variables.get(key);
    if (!variable) {
      variable = figma.variables.createVariable(name, spacingResult.target, 'FLOAT');
      variables.set(key, variable);
      spacingCreated += 1;
    }
    variable.setValueForMode(spacingResult.modeId, value);
    variable.scopes = ['GAP'];
    setCodeSyntax(variable, syntax);
  }

  const radiusTokens = [
    ['radius/inner', 16, 'var(--radius-inner)'],
    ['radius/card', 24, 'var(--radius-card)'],
    ['radius/full', 9999, '9999px'],
  ];
  let radiusCreated = 0;
  for (const [name, value, syntax] of radiusTokens) {
    const key = `${radiusResult.target.id}:${name}`;
    let variable = variables.get(key);
    if (!variable) {
      variable = figma.variables.createVariable(name, radiusResult.target, 'FLOAT');
      variables.set(key, variable);
      radiusCreated += 1;
    }
    variable.setValueForMode(radiusResult.modeId, value);
    variable.scopes = ['CORNER_RADIUS'];
    setCodeSyntax(variable, syntax);
  }

  const font = await ensureFontPlan();
  const textStyles = [
    ['Display/XL', font.bold, 32, 38, -0.6],
    ['Heading/L', font.bold, 24, 30, -0.35],
    ['Heading/M', font.semibold, 20, 26, -0.2],
    ['Title', font.semibold, 17, 22, -0.1],
    ['Body/L', font.regular, 15, 22, -0.05],
    ['Body/M', font.regular, 13, 18, 0],
    ['Label', font.medium, 12, 16, 0.1],
    ['Caption', font.medium, 11, 14, 0.1],
  ];
  const existingTextStyles = await figma.getLocalTextStylesAsync();
  let textCreated = 0;
  for (const [name, fontName, size, lineHeight, letterSpacing] of textStyles) {
    const fullName = `${NS}${name}`;
    let style = existingTextStyles.find((item) => item.name === fullName);
    if (!style) {
      style = figma.createTextStyle();
      style.name = fullName;
      textCreated += 1;
    }
    style.fontName = fontName;
    style.fontSize = size;
    style.lineHeight = { value: lineHeight, unit: 'PIXELS' };
    style.letterSpacing = { value: letterSpacing, unit: 'PIXELS' };
  }

  const shadows = [
    [`${NS}Shadow/Card`, [
      { type: 'DROP_SHADOW', color: { r: 17 / 255, g: 43 / 255, b: 74 / 255, a: 0.04 }, offset: { x: 0, y: 1 }, radius: 2, spread: 0, visible: true, blendMode: 'NORMAL' },
      { type: 'DROP_SHADOW', color: { r: 17 / 255, g: 43 / 255, b: 74 / 255, a: 0.14 }, offset: { x: 0, y: 10 }, radius: 26, spread: -14, visible: true, blendMode: 'NORMAL' },
    ]],
    [`${NS}Shadow/Float`, [
      { type: 'DROP_SHADOW', color: { r: 17 / 255, g: 43 / 255, b: 74 / 255, a: 0.3 }, offset: { x: 0, y: 14 }, radius: 34, spread: -10, visible: true, blendMode: 'NORMAL' },
    ]],
  ];
  const existingEffectStyles = await figma.getLocalEffectStylesAsync();
  let effectCreated = 0;
  for (const [name, effects] of shadows) {
    let style = existingEffectStyles.find((item) => item.name === name);
    if (!style) {
      style = figma.createEffectStyle();
      style.name = name;
      effectCreated += 1;
    }
    style.effects = effects;
  }

  return {
    collections: { created: [primitivesResult, colorResult, spacingResult, radiusResult].filter((item) => item.created).length, total: 4 },
    variables: {
      primitives: { created: primitiveCreated, total: primitiveTokens.length },
      semanticColors: { created: semanticCreated, total: semanticTokens.length },
      spacing: { created: spacingCreated, total: spacingTokens.length },
      radius: { created: radiusCreated, total: radiusTokens.length },
    },
    styles: { text: { created: textCreated, total: textStyles.length }, effects: { created: effectCreated, total: shadows.length } },
    fontFamily: font.regular.family,
  };
}

function solid(hex, opacity = 1) {
  const color = rgba(hex);
  return { type: 'SOLID', color: { r: color.r, g: color.g, b: color.b }, opacity };
}

function boundPaint(variable, fallback = '#808080') {
  return figma.variables.setBoundVariableForPaint(solid(fallback), 'color', variable);
}

function setupAutoFrame(frame, direction, width, gap = 0) {
  frame.layoutMode = direction;
  frame.resize(width, 100);
  frame.counterAxisSizingMode = 'FIXED';
  frame.primaryAxisSizingMode = 'AUTO';
  frame.itemSpacing = gap;
  frame.counterAxisAlignItems = 'MIN';
  frame.primaryAxisAlignItems = 'MIN';
  return frame;
}

async function makeText(text, fontName, size, color, width = null, lineHeight = null) {
  const node = figma.createText();
  node.fontName = fontName;
  node.fontSize = size;
  if (lineHeight) node.lineHeight = { value: lineHeight, unit: 'PIXELS' };
  node.fills = [solid(color)];
  if (width) {
    node.textAutoResize = 'HEIGHT';
    node.resize(width, Math.max(lineHeight || size * 1.4, 20));
  }
  node.characters = text;
  return node;
}

async function ensurePage(name) {
  let page = figma.root.children.find((item) => item.name === name);
  let created = false;
  if (!page) {
    page = figma.createPage();
    page.name = name;
    created = true;
  }
  return { page, created };
}

async function runPhase2() {
  const font = await ensureFontPlan();
  const pageDefs = [
    ['cover', 'RE:PACK · Cover'],
    ['foundations', 'RE:PACK · Foundations'],
    ['components', 'RE:PACK · Components'],
    ['screens', 'RE:PACK · Screens'],
  ];
  const pages = {};
  let createdPages = 0;
  for (const [key, name] of pageDefs) {
    const result = await ensurePage(name);
    pages[key] = result.page;
    if (result.created) createdPages += 1;
  }

  const [collections, variables, textStyles, effectStyles] = await Promise.all([
    figma.variables.getLocalVariableCollectionsAsync(),
    figma.variables.getLocalVariablesAsync(),
    figma.getLocalTextStylesAsync(),
    figma.getLocalEffectStylesAsync(),
  ]);
  const collectionByName = new Map(collections.map((item) => [item.name, item]));
  const variableByName = new Map(variables.map((item) => [`${item.variableCollectionId}:${item.name}`, item]));
  const semanticCollection = collectionByName.get(`${NS}Color`);
  const primitiveCollection = collectionByName.get(`${NS}Primitives`);
  const spacingCollection = collectionByName.get(`${NS}Spacing`);
  const radiusCollection = collectionByName.get(`${NS}Radius`);
  if (!semanticCollection || !primitiveCollection || !spacingCollection || !radiusCollection) {
    throw new Error('请先运行 Phase 1，再创建 Foundations。');
  }
  const sem = (name) => variableByName.get(`${semanticCollection.id}:${name}`);

  await figma.setCurrentPageAsync(pages.cover);
  let cover = pages.cover.findOne((node) => node.name === '_REPACK_COVER');
  if (!cover) {
    cover = setupAutoFrame(figma.createFrame(), 'VERTICAL', 1440, 20);
    cover.name = '_REPACK_COVER';
    cover.resize(1440, 900);
    cover.counterAxisSizingMode = 'FIXED';
    cover.primaryAxisSizingMode = 'FIXED';
    cover.primaryAxisAlignItems = 'CENTER';
    cover.counterAxisAlignItems = 'CENTER';
    cover.fills = [boundPaint(sem('color/bg/navy'), '#122f52')];
    pages.cover.appendChild(cover);

    const logo = figma.createNodeFromSvg('<svg width="96" height="96" viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M24 20h31c12 0 21 9 21 20s-9 20-21 20H37" stroke="#91CAF4" stroke-width="12" stroke-linecap="round"/><path d="M72 76H41c-12 0-21-9-21-20s9-20 21-20h18" stroke="#F7FBFF" stroke-width="12" stroke-linecap="round"/><path d="M58 27l9 9-9 9M38 69l-9-9 9-9" stroke="#F7FBFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    logo.name = 'Logo / Loop mark / Vector';
    cover.appendChild(logo);
    const title = await makeText('RE:PACK', font.bold, 72, '#f7fbff');
    title.letterSpacing = { value: -1.5, unit: 'PIXELS' };
    cover.appendChild(title);
    const tagline = await makeText('Give Packaging a Second Life.', font.regular, 24, '#b9cce0');
    cover.appendChild(tagline);
    const version = await makeText('Consumer App Design System · v1.0', font.medium, 13, '#91caf4');
    cover.appendChild(version);
  }

  await figma.setCurrentPageAsync(pages.foundations);
  let root = pages.foundations.findOne((node) => node.name === '_REPACK_FOUNDATIONS');
  let createdRoot = false;
  if (!root) {
    createdRoot = true;
    root = setupAutoFrame(figma.createFrame(), 'VERTICAL', 1440, 72);
    root.name = '_REPACK_FOUNDATIONS';
    root.paddingTop = 80;
    root.paddingRight = 80;
    root.paddingBottom = 120;
    root.paddingLeft = 80;
    root.fills = [boundPaint(sem('color/bg/paper'), '#f2f7fb')];
    pages.foundations.appendChild(root);

    const header = setupAutoFrame(figma.createFrame(), 'VERTICAL', 1280, 12);
    header.name = 'Header';
    header.fills = [];
    root.appendChild(header);
    const eyebrow = await makeText('RE:PACK DESIGN SYSTEM', font.medium, 12, '#2f74bd');
    header.appendChild(eyebrow);
    const heading = await makeText('Foundations', font.bold, 52, '#112b4a');
    header.appendChild(heading);
    const intro = await makeText('可编辑的品牌颜色、字体、间距、圆角与阴影。组件优先使用语义变量，不直接使用原始色值。', font.regular, 16, '#5b6f87', 920, 24);
    header.appendChild(intro);

    const colorSection = setupAutoFrame(figma.createFrame(), 'VERTICAL', 1280, 24);
    colorSection.name = 'Section / Colors';
    colorSection.fills = [];
    root.appendChild(colorSection);
    colorSection.appendChild(await makeText('Colors', font.bold, 28, '#112b4a'));

    const addSwatches = async (title, collection) => {
      colorSection.appendChild(await makeText(title, font.semibold, 14, '#5b6f87'));
      const wrap = setupAutoFrame(figma.createFrame(), 'HORIZONTAL', 1280, 12);
      wrap.name = `Swatches / ${title}`;
      wrap.layoutWrap = 'WRAP';
      wrap.counterAxisSpacing = 12;
      wrap.paddingBottom = 8;
      wrap.fills = [];
      colorSection.appendChild(wrap);
      const list = variables.filter((variable) => variable.variableCollectionId === collection.id);
      for (const variable of list) {
        const card = setupAutoFrame(figma.createFrame(), 'VERTICAL', 152, 8);
        card.name = `Swatch / ${variable.name}`;
        card.paddingTop = 8;
        card.paddingRight = 8;
        card.paddingBottom = 10;
        card.paddingLeft = 8;
        card.cornerRadius = 16;
        card.fills = [solid('#ffffff')];
        card.strokes = [boundPaint(sem('color/border/default'), '#dbe5ef')];
        card.strokeWeight = 1;
        wrap.appendChild(card);
        const block = figma.createRectangle();
        block.name = 'Variable fill';
        block.resize(136, 72);
        block.cornerRadius = 12;
        block.fills = [boundPaint(variable)];
        card.appendChild(block);
        card.appendChild(await makeText(variable.name, font.medium, 10, '#112b4a', 136, 14));
        const syntax = variable.codeSyntax.WEB || '—';
        card.appendChild(await makeText(syntax, font.regular, 9, '#7e8fa3', 136, 12));
      }
    };
    await addSwatches('Semantic', semanticCollection);
    await addSwatches('Primitives', primitiveCollection);

    const typeSection = setupAutoFrame(figma.createFrame(), 'VERTICAL', 1280, 0);
    typeSection.name = 'Section / Typography';
    typeSection.fills = [];
    root.appendChild(typeSection);
    typeSection.appendChild(await makeText('Typography', font.bold, 28, '#112b4a'));
    for (const style of textStyles.filter((item) => item.name.startsWith(NS))) {
      const row = setupAutoFrame(figma.createFrame(), 'HORIZONTAL', 1280, 32);
      row.name = `Type / ${style.name}`;
      row.paddingTop = 16;
      row.paddingBottom = 16;
      row.counterAxisAlignItems = 'CENTER';
      row.fills = [];
      row.strokes = [boundPaint(sem('color/border/default'), '#dbe5ef')];
      row.strokeTopWeight = 1;
      typeSection.appendChild(row);
      row.appendChild(await makeText(style.name.replace(NS, ''), font.medium, 11, '#7e8fa3', 220, 16));
      const specimen = figma.createText();
      specimen.fontName = style.fontName;
      specimen.fontSize = style.fontSize;
      specimen.lineHeight = style.lineHeight;
      specimen.letterSpacing = style.letterSpacing;
      specimen.fills = [boundPaint(sem('color/text/primary'), '#112b4a')];
      specimen.textAutoResize = 'HEIGHT';
      specimen.resize(850, 40);
      specimen.characters = style.fontSize >= 24 ? '循环包装，让每次归还都有价值' : 'RE:PACK 让循环包装更容易归还、追踪和再次使用。';
      row.appendChild(specimen);
    }

    const measures = setupAutoFrame(figma.createFrame(), 'HORIZONTAL', 1280, 40);
    measures.name = 'Section / Measures';
    measures.fills = [];
    root.appendChild(measures);

    const spacingColumn = setupAutoFrame(figma.createFrame(), 'VERTICAL', 600, 12);
    spacingColumn.name = 'Spacing';
    spacingColumn.fills = [];
    measures.appendChild(spacingColumn);
    spacingColumn.appendChild(await makeText('Spacing', font.bold, 28, '#112b4a'));
    for (const variable of variables.filter((item) => item.variableCollectionId === spacingCollection.id)) {
      const value = variable.valuesByMode[spacingCollection.modes[0].modeId];
      const row = setupAutoFrame(figma.createFrame(), 'HORIZONTAL', 600, 16);
      row.name = `Spacing / ${variable.name}`;
      row.counterAxisAlignItems = 'CENTER';
      row.fills = [];
      spacingColumn.appendChild(row);
      const bar = figma.createRectangle();
      bar.resize(Math.max(value, 4), 14);
      bar.cornerRadius = 7;
      bar.fills = [boundPaint(sem('color/accent/primary'), '#2f74bd')];
      bar.setBoundVariable('width', variable);
      row.appendChild(bar);
      row.appendChild(await makeText(`${variable.name} · ${value}px`, font.regular, 12, '#5b6f87'));
    }

    const radiusColumn = setupAutoFrame(figma.createFrame(), 'VERTICAL', 600, 16);
    radiusColumn.name = 'Radius';
    radiusColumn.fills = [];
    measures.appendChild(radiusColumn);
    radiusColumn.appendChild(await makeText('Radius & elevation', font.bold, 28, '#112b4a'));
    const radiusRow = setupAutoFrame(figma.createFrame(), 'HORIZONTAL', 600, 20);
    radiusRow.fills = [];
    radiusColumn.appendChild(radiusRow);
    for (const variable of variables.filter((item) => item.variableCollectionId === radiusCollection.id)) {
      const value = variable.valuesByMode[radiusCollection.modes[0].modeId];
      const item = setupAutoFrame(figma.createFrame(), 'VERTICAL', 120, 8);
      item.counterAxisAlignItems = 'CENTER';
      item.fills = [];
      radiusRow.appendChild(item);
      const shape = figma.createRectangle();
      shape.resize(76, 76);
      shape.cornerRadius = Math.min(value, 38);
      shape.setBoundVariable('cornerRadius', variable);
      shape.fills = [boundPaint(sem('color/accent/soft'), '#dcecf9')];
      shape.strokes = [boundPaint(sem('color/accent/primary'), '#2f74bd')];
      item.appendChild(shape);
      item.appendChild(await makeText(`${variable.name.split('/').pop()} · ${value >= 9999 ? 'full' : `${value}px`}`, font.medium, 11, '#5b6f87'));
    }
    const shadowRow = setupAutoFrame(figma.createFrame(), 'HORIZONTAL', 600, 28);
    shadowRow.paddingTop = 32;
    shadowRow.paddingBottom = 32;
    shadowRow.fills = [];
    radiusColumn.appendChild(shadowRow);
    for (const style of effectStyles.filter((item) => item.name.startsWith(NS))) {
      const card = setupAutoFrame(figma.createFrame(), 'VERTICAL', 180, 8);
      card.resize(180, 112);
      card.counterAxisSizingMode = 'FIXED';
      card.primaryAxisSizingMode = 'FIXED';
      card.primaryAxisAlignItems = 'CENTER';
      card.counterAxisAlignItems = 'CENTER';
      card.cornerRadius = 16;
      card.fills = [boundPaint(sem('color/bg/card'), '#ffffff')];
      card.effects = style.effects;
      shadowRow.appendChild(card);
      card.appendChild(await makeText(style.name.replace(NS, ''), font.medium, 11, '#112b4a'));
    }
  }

  figma.viewport.scrollAndZoomIntoView([root]);
  figma.currentPage.selection = [root];
  return {
    pages: pageDefs.map(([key, name]) => ({ name, id: pages[key].id })),
    createdPages,
    foundations: { created: createdRoot, id: root.id, sections: root.children.length },
    cover: { id: cover.id, editableVectorLogo: true },
  };
}

async function getDesignResources() {
  const [font, cjkFont] = await Promise.all([ensureFontPlan(), ensureCjkFontPlan()]);
  const [collections, variables, effects] = await Promise.all([
    figma.variables.getLocalVariableCollectionsAsync(),
    figma.variables.getLocalVariablesAsync(),
    figma.getLocalEffectStylesAsync(),
  ]);
  const collectionsByName = new Map(collections.map((item) => [item.name, item]));
  const variablesByKey = new Map(variables.map((item) => [`${item.variableCollectionId}:${item.name}`, item]));
  const get = (collectionName, variableName) => {
    const owner = collectionsByName.get(`${NS}${collectionName}`);
    if (!owner) throw new Error(`Missing collection: ${collectionName}`);
    const variable = variablesByKey.get(`${owner.id}:${variableName}`);
    if (!variable) throw new Error(`Missing variable: ${variableName}`);
    return variable;
  };
  return {
    font,
    cjkFont,
    color: (name) => get('Color', name),
    spacing: (name) => get('Spacing', `spacing/${name}`),
    radius: (name) => get('Radius', `radius/${name}`),
    cardShadow: effects.find((item) => item.name === `${NS}Shadow/Card`),
  };
}

function bindBox(node, resource, { padding = '16', gap = '8', radius = 'inner' } = {}) {
  const paddingVariable = resource.spacing(padding);
  node.setBoundVariable('paddingTop', paddingVariable);
  node.setBoundVariable('paddingRight', paddingVariable);
  node.setBoundVariable('paddingBottom', paddingVariable);
  node.setBoundVariable('paddingLeft', paddingVariable);
  node.setBoundVariable('itemSpacing', resource.spacing(gap));
  const radiusVariable = resource.radius(radius);
  node.setBoundVariable('topLeftRadius', radiusVariable);
  node.setBoundVariable('topRightRadius', radiusVariable);
  node.setBoundVariable('bottomLeftRadius', radiusVariable);
  node.setBoundVariable('bottomRightRadius', radiusVariable);
}

function fixedAuto(node, direction, width, height, gap = 0) {
  node.layoutMode = direction;
  node.resize(width, height);
  node.primaryAxisSizingMode = 'FIXED';
  node.counterAxisSizingMode = 'FIXED';
  node.primaryAxisAlignItems = 'CENTER';
  node.counterAxisAlignItems = 'CENTER';
  node.itemSpacing = gap;
  node.clipsContent = false;
  return node;
}

async function variableText(text, fontName, size, variable, width = null, lineHeight = null) {
  const node = await makeText(text, fontName, size, '#112b4a', width, lineHeight);
  node.fills = [boundPaint(variable, '#112b4a')];
  return node;
}

async function makeComponentSection(root, resource, title, description) {
  const section = setupAutoFrame(figma.createFrame(), 'VERTICAL', 1280, 18);
  section.name = `Component / ${title}`;
  section.paddingTop = 32;
  section.paddingRight = 32;
  section.paddingBottom = 32;
  section.paddingLeft = 32;
  section.cornerRadius = 24;
  section.fills = [boundPaint(resource.color('color/bg/card'), '#ffffff')];
  section.strokes = [boundPaint(resource.color('color/border/default'), '#dbe5ef')];
  section.strokeWeight = 1;
  root.appendChild(section);
  section.appendChild(await variableText(title, resource.font.bold, 24, resource.color('color/text/primary')));
  section.appendChild(await variableText(description, resource.font.regular, 13, resource.color('color/text/secondary'), 1040, 19));
  return section;
}

function layoutVariantSet(components, parent, name, columns, resource) {
  const set = figma.combineAsVariants(components, parent);
  set.name = name;
  const gap = 20;
  const padding = 24;
  const maxWidth = Math.max(...set.children.map((child) => child.width));
  const maxHeight = Math.max(...set.children.map((child) => child.height));
  set.children.forEach((child, index) => {
    child.x = padding + (index % columns) * (maxWidth + gap);
    child.y = padding + Math.floor(index / columns) * (maxHeight + gap);
  });
  const rows = Math.ceil(set.children.length / columns);
  set.resizeWithoutConstraints(
    padding * 2 + columns * maxWidth + (columns - 1) * gap,
    padding * 2 + rows * maxHeight + (rows - 1) * gap,
  );
  set.cornerRadius = 16;
  set.fills = [boundPaint(resource.color('color/bg/mist'), '#e7eff7')];
  set.strokes = [boundPaint(resource.color('color/border/default'), '#dbe5ef')];
  return set;
}

async function createIconComponent(parent, resource, name, svg) {
  const component = figma.createComponent();
  component.name = `Icon/${name}`;
  component.resize(24, 24);
  component.clipsContent = false;
  component.fills = [];
  parent.appendChild(component);
  const holder = figma.createNodeFromSvg(svg);
  for (const child of [...holder.children]) component.appendChild(child);
  holder.remove();
  component.findAllWithCriteria({ types: ['VECTOR'] }).forEach((vector) => {
    if (vector.strokes && vector.strokes.length) {
      vector.strokes = [boundPaint(resource.color('color/text/primary'), '#112b4a')];
    }
    if (vector.fills && vector.fills.length) {
      vector.fills = [boundPaint(resource.color('color/text/primary'), '#112b4a')];
    }
  });
  return component;
}

async function runPhase3() {
  const resource = await getDesignResources();
  const pageResult = await ensurePage('RE:PACK · Components');
  const page = pageResult.page;
  await figma.setCurrentPageAsync(page);
  const previous = page.findOne((node) => node.name === '_REPACK_COMPONENT_LIBRARY');
  if (previous) previous.remove();

  const root = setupAutoFrame(figma.createFrame(), 'VERTICAL', 1440, 32);
  root.name = '_REPACK_COMPONENT_LIBRARY';
  root.paddingTop = 80;
  root.paddingRight = 80;
  root.paddingBottom = 120;
  root.paddingLeft = 80;
  root.fills = [boundPaint(resource.color('color/bg/paper'), '#f2f7fb')];
  page.appendChild(root);
  root.appendChild(await variableText('RE:PACK Components', resource.font.bold, 52, resource.color('color/text/primary')));
  root.appendChild(await variableText('消费者端 App 的可复用主组件。所有视觉颜色、间距与圆角均连接到 RE:PACK 变量。', resource.font.regular, 16, resource.color('color/text/secondary'), 980, 24));

  const iconSection = await makeComponentSection(root, resource, 'Icons & Brand', '矢量图标可直接编辑路径，并作为其他组件的嵌套实例使用。');
  const iconRow = setupAutoFrame(figma.createFrame(), 'HORIZONTAL', 1120, 24);
  iconRow.fills = [];
  iconSection.appendChild(iconRow);
  const iconDefs = {
    Home: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3V10.5Z" stroke="#112B4A" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    Map: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" stroke="#112B4A" stroke-width="1.8"/><circle cx="12" cy="9" r="2.4" stroke="#112B4A" stroke-width="1.8"/></svg>',
    Scan: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 8h8v8H8z" stroke="#112B4A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    Gift: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4 10h16v10H4V10Zm-1-4h18v4H3V6Zm9 0v14M12 6H8.8C5.5 6 5.5 2 8 2c2 0 4 4 4 4Zm0 0h3.2c3.3 0 3.3-4 .8-4-2 0-4 4-4 4Z" stroke="#112B4A" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    Profile: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="4" stroke="#112B4A" stroke-width="1.8"/><path d="M4.5 21c.7-4 3.2-6 7.5-6s6.8 2 7.5 6" stroke="#112B4A" stroke-width="1.8" stroke-linecap="round"/></svg>',
    Search: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><circle cx="10.5" cy="10.5" r="6.5" stroke="#112B4A" stroke-width="1.8"/><path d="m15.5 15.5 5 5" stroke="#112B4A" stroke-width="1.8" stroke-linecap="round"/></svg>',
    Chevron: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="m9 5 7 7-7 7" stroke="#112B4A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  const icons = {};
  for (const [name, svg] of Object.entries(iconDefs)) icons[name] = await createIconComponent(iconRow, resource, name, svg);
  const logo = figma.createComponent();
  logo.name = 'Brand/LoopMark';
  logo.resize(48, 48);
  logo.fills = [];
  iconRow.appendChild(logo);
  const logoSvg = figma.createNodeFromSvg('<svg width="48" height="48" viewBox="0 0 48 48" fill="none"><path d="M12 10h15c6 0 10 4 10 10s-4 10-10 10h-9" stroke="#2F74BD" stroke-width="6" stroke-linecap="round"/><path d="M36 38H21c-6 0-10-4-10-10s4-10 10-10h9" stroke="#112B4A" stroke-width="6" stroke-linecap="round"/><path d="m29 14 5 5-5 5M19 34l-5-5 5-5" stroke="#112B4A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  for (const child of [...logoSvg.children]) logo.appendChild(child);
  logoSvg.remove();

  const buttonSection = await makeComponentSection(root, resource, 'Button', 'Primary 用于核心操作，Secondary 用于辅助操作，Dark 用于深色品牌区域。');
  const buttonVariants = [];
  for (const style of ['Primary', 'Secondary', 'Dark']) {
    for (const state of ['Default', 'Disabled']) {
      const component = fixedAuto(figma.createComponent(), 'HORIZONTAL', 164, 48, 8);
      component.name = `Style=${style}, State=${state}`;
      component.description = '单次点击操作。标签可在实例中编辑。';
      bindBox(component, resource, { padding: '12', gap: '8', radius: 'full' });
      const disabled = state === 'Disabled';
      const fillName = disabled ? 'color/bg/mist' : style === 'Primary' ? 'color/accent/primary' : style === 'Dark' ? 'color/bg/navy' : 'color/bg/card';
      const textName = disabled ? 'color/text/tertiary' : style === 'Secondary' ? 'color/text/primary' : 'color/text/on-navy';
      component.fills = [boundPaint(resource.color(fillName))];
      component.strokes = style === 'Secondary' ? [boundPaint(resource.color('color/border/default'))] : [];
      component.opacity = disabled ? 0.68 : 1;
      const label = await variableText('操作按钮', resource.font.semibold, 14, resource.color(textName));
      label.name = 'label';
      component.appendChild(label);
      buttonSection.appendChild(component);
      buttonVariants.push(component);
    }
  }
  const buttonSet = layoutVariantSet(buttonVariants, buttonSection, 'Button', 2, resource);
  buttonSet.description = 'RE:PACK action button. Use one primary action per view.';
  const buttonLabelKey = buttonSet.addComponentProperty('Label', 'TEXT', '操作按钮');
  for (const variant of buttonSet.children) {
    const label = variant.findOne((node) => node.name === 'label');
    if (label) label.componentPropertyReferences = { characters: buttonLabelKey };
  }

  const pillSection = await makeComponentSection(root, resource, 'Status Pill', '用于网点容量、包装状态与归还结果，颜色不作为唯一状态线索。');
  const pillVariants = [];
  const pillData = [
    ['Available', '可回收', 'color/accent/soft', 'color/accent/primary'],
    ['Limited', '容量有限', 'color/status/warning-soft', 'color/status/warning'],
    ['Full', '已满', 'color/status/error-soft', 'color/status/error'],
    ['Closed', '已关闭', 'color/bg/mist', 'color/text/secondary'],
  ];
  for (const [tone, labelText, fillName, textName] of pillData) {
    const component = fixedAuto(figma.createComponent(), 'HORIZONTAL', 104, 32, 8);
    component.name = `Tone=${tone}`;
    bindBox(component, resource, { padding: '8', gap: '8', radius: 'full' });
    component.fills = [boundPaint(resource.color(fillName))];
    const dot = figma.createEllipse();
    dot.name = 'status-dot';
    dot.resize(7, 7);
    dot.fills = [boundPaint(resource.color(textName))];
    component.appendChild(dot);
    const label = await variableText(labelText, resource.font.medium, 11, resource.color(textName));
    label.name = 'label';
    component.appendChild(label);
    pillSection.appendChild(component);
    pillVariants.push(component);
  }
  const pillSet = layoutVariantSet(pillVariants, pillSection, 'Status Pill', 4, resource);
  pillSet.description = 'Status badge with text and color cue.';

  const searchSection = await makeComponentSection(root, resource, 'Search Field', '地图页和列表页的搜索入口；Focused 状态提供清晰的蓝色描边。');
  const searchVariants = [];
  for (const state of ['Idle', 'Focused']) {
    const component = fixedAuto(figma.createComponent(), 'HORIZONTAL', 352, 52, 12);
    component.name = `State=${state}`;
    component.primaryAxisAlignItems = 'MIN';
    bindBox(component, resource, { padding: '16', gap: '12', radius: 'full' });
    component.fills = [boundPaint(resource.color('color/bg/card'))];
    component.strokes = [boundPaint(resource.color(state === 'Focused' ? 'color/accent/primary' : 'color/border/default'))];
    component.strokeWeight = state === 'Focused' ? 2 : 1;
    component.appendChild(icons.Search.createInstance());
    const placeholder = await variableText('搜索城市、小区或网点', resource.font.regular, 13, resource.color('color/text/tertiary'));
    placeholder.name = 'placeholder';
    component.appendChild(placeholder);
    searchSection.appendChild(component);
    searchVariants.push(component);
  }
  const searchSet = layoutVariantSet(searchVariants, searchSection, 'Search Field', 2, resource);
  const placeholderKey = searchSet.addComponentProperty('Placeholder', 'TEXT', '搜索城市、小区或网点');
  for (const variant of searchSet.children) {
    const placeholder = variant.findOne((node) => node.name === 'placeholder');
    if (placeholder) placeholder.componentPropertyReferences = { characters: placeholderKey };
  }

  const cardSection = await makeComponentSection(root, resource, 'Stat Card', '首页和个人中心的数据卡片，强调少量关键数字而非长段说明。');
  const cardVariants = [];
  for (const tone of ['Light', 'Navy']) {
    const component = fixedAuto(figma.createComponent(), 'VERTICAL', 168, 122, 8);
    component.name = `Tone=${tone}`;
    component.counterAxisAlignItems = 'MIN';
    component.primaryAxisAlignItems = 'CENTER';
    bindBox(component, resource, { padding: '16', gap: '8', radius: 'card' });
    component.fills = [boundPaint(resource.color(tone === 'Navy' ? 'color/bg/navy' : 'color/bg/card'))];
    component.strokes = tone === 'Light' ? [boundPaint(resource.color('color/border/default'))] : [];
    const labelColor = resource.color(tone === 'Navy' ? 'color/text/on-navy-secondary' : 'color/text/secondary');
    const valueColor = resource.color(tone === 'Navy' ? 'color/text/on-navy' : 'color/text/primary');
    const label = await variableText('累计归还', resource.font.medium, 12, labelColor);
    label.name = 'label';
    component.appendChild(label);
    const value = await variableText('28 件', resource.font.bold, 28, valueColor);
    value.name = 'value';
    component.appendChild(value);
    const note = await variableText('比上月 +4', resource.font.regular, 11, labelColor);
    note.name = 'note';
    component.appendChild(note);
    cardSection.appendChild(component);
    cardVariants.push(component);
  }
  const cardSet = layoutVariantSet(cardVariants, cardSection, 'Stat Card', 2, resource);
  const statLabelKey = cardSet.addComponentProperty('Label', 'TEXT', '累计归还');
  const statValueKey = cardSet.addComponentProperty('Value', 'TEXT', '28 件');
  const statNoteKey = cardSet.addComponentProperty('Note', 'TEXT', '比上月 +4');
  for (const variant of cardSet.children) {
    const label = variant.findOne((node) => node.name === 'label');
    const value = variant.findOne((node) => node.name === 'value');
    const note = variant.findOne((node) => node.name === 'note');
    if (label) label.componentPropertyReferences = { characters: statLabelKey };
    if (value) value.componentPropertyReferences = { characters: statValueKey };
    if (note) note.componentPropertyReferences = { characters: statNoteKey };
  }

  const stepsSection = await makeComponentSection(root, resource, 'Return Steps', '扫码包装与实际交付分开显示，用户始终知道归还流程进行到哪一步。');
  const stepVariants = [];
  for (let current = 1; current <= 4; current += 1) {
    const component = fixedAuto(figma.createComponent(), 'VERTICAL', 352, 76, 8);
    component.name = `Current=${current}`;
    bindBox(component, resource, { padding: '12', gap: '8', radius: 'inner' });
    component.fills = [boundPaint(resource.color('color/bg/card'))];
    const row = fixedAuto(figma.createFrame(), 'HORIZONTAL', 328, 28, 0);
    row.fills = [];
    component.appendChild(row);
    for (let index = 1; index <= 4; index += 1) {
      const circle = figma.createEllipse();
      circle.name = `step-${index}`;
      circle.resize(24, 24);
      circle.fills = [boundPaint(resource.color(index <= current ? 'color/accent/primary' : 'color/bg/mist'))];
      row.appendChild(circle);
      if (index < 4) {
        const line = figma.createRectangle();
        line.name = `line-${index}`;
        line.resize(77, 2);
        line.fills = [boundPaint(resource.color(index < current ? 'color/accent/primary' : 'color/border/default'))];
        row.appendChild(line);
      }
    }
    const caption = await variableText(['扫描包装', '选择网点', '交付确认', '积分到账'][current - 1], resource.font.medium, 11, resource.color('color/text/secondary'));
    component.appendChild(caption);
    stepsSection.appendChild(component);
    stepVariants.push(component);
  }
  const stepsSet = layoutVariantSet(stepVariants, stepsSection, 'Return Steps', 2, resource);
  stepsSet.description = 'Four-step return progress. Package scan never equals completed return.';

  const navSection = await makeComponentSection(root, resource, 'Bottom Navigation', '五栏消费者端导航：首页、网点、扫码、积分、我的。扫码保持中心主入口。');
  const nav = fixedAuto(figma.createComponent(), 'HORIZONTAL', 358, 76, 12);
  nav.name = 'Bottom Navigation';
  nav.fills = [boundPaint(resource.color('color/bg/navy'))];
  bindBox(nav, resource, { padding: '12', gap: '12', radius: 'card' });
  const navItems = [['首页', icons.Home], ['网点', icons.Map], ['扫码', icons.Scan], ['积分', icons.Gift], ['我的', icons.Profile]];
  for (let index = 0; index < navItems.length; index += 1) {
    const [labelText, icon] = navItems[index];
    const item = fixedAuto(figma.createFrame(), 'VERTICAL', index === 2 ? 62 : 50, 52, 3);
    item.name = `item/${labelText}`;
    item.fills = index === 2 ? [boundPaint(resource.color('color/accent/primary'))] : [];
    item.cornerRadius = index === 2 ? 18 : 0;
    const iconInstance = icon.createInstance();
    iconInstance.resize(20, 20);
    item.appendChild(iconInstance);
    item.appendChild(await variableText(labelText, resource.font.medium, 10, resource.color('color/text/on-navy')));
    nav.appendChild(item);
  }
  navSection.appendChild(nav);

  const packageSection = await makeComponentSection(root, resource, 'Package Row', '展示包装编号、状态和奖励；用于首页待归还区与“我的包装”列表。');
  const packageVariants = [];
  const packageStates = [['Pending', '待归还'], ['Returning', '确认中'], ['Returned', '已归还']];
  for (const [state, statusLabel] of packageStates) {
    const component = fixedAuto(figma.createComponent(), 'HORIZONTAL', 352, 96, 14);
    component.name = `State=${state}`;
    component.primaryAxisAlignItems = 'MIN';
    bindBox(component, resource, { padding: '16', gap: '12', radius: 'card' });
    component.fills = [boundPaint(resource.color('color/bg/card'))];
    component.strokes = [boundPaint(resource.color('color/border/default'))];
    const thumbnail = figma.createFrame();
    thumbnail.name = 'editable packaging artwork';
    thumbnail.resize(64, 64);
    thumbnail.cornerRadius = 16;
    thumbnail.fills = [boundPaint(resource.color('color/accent/soft'))];
    component.appendChild(thumbnail);
    const copy = fixedAuto(figma.createFrame(), 'VERTICAL', 164, 64, 4);
    copy.counterAxisAlignItems = 'MIN';
    copy.primaryAxisAlignItems = 'CENTER';
    copy.fills = [];
    component.appendChild(copy);
    const title = await variableText('RP-CN-0248', resource.font.semibold, 14, resource.color('color/text/primary'));
    title.name = 'package-id';
    copy.appendChild(title);
    copy.appendChild(await variableText('循环快递袋 · M', resource.font.regular, 12, resource.color('color/text/secondary')));
    copy.appendChild(await variableText(state === 'Returned' ? '+20 积分' : '请在 3 天内归还', resource.font.medium, 11, resource.color(state === 'Returned' ? 'color/accent/primary' : 'color/text/tertiary')));
    const status = await variableText(statusLabel, resource.font.medium, 11, resource.color(state === 'Pending' ? 'color/status/warning' : state === 'Returned' ? 'color/accent/primary' : 'color/text/secondary'));
    component.appendChild(status);
    packageSection.appendChild(component);
    packageVariants.push(component);
  }
  const packageSet = layoutVariantSet(packageVariants, packageSection, 'Package Row', 3, resource);
  const packageIdKey = packageSet.addComponentProperty('Package ID', 'TEXT', 'RP-CN-0248');
  for (const variant of packageSet.children) {
    const title = variant.findOne((node) => node.name === 'package-id');
    if (title) title.componentPropertyReferences = { characters: packageIdKey };
  }

  const stationSection = await makeComponentSection(root, resource, 'Station Card', '展示模拟网点数据、距离、营业时间和容量状态；原型内容明确标记为 DEMO。');
  const stationVariants = [];
  for (const [state, label] of [['Available', '可回收'], ['Limited', '容量有限'], ['Full', '已满']]) {
    const component = fixedAuto(figma.createComponent(), 'VERTICAL', 352, 140, 8);
    component.name = `Status=${state}`;
    component.counterAxisAlignItems = 'MIN';
    component.primaryAxisAlignItems = 'MIN';
    bindBox(component, resource, { padding: '16', gap: '8', radius: 'card' });
    component.fills = [boundPaint(resource.color('color/bg/card'))];
    component.strokes = [boundPaint(resource.color('color/border/default'))];
    const title = await variableText('社区循环包装回收点', resource.font.semibold, 15, resource.color('color/text/primary'));
    title.name = 'station-name';
    component.appendChild(title);
    component.appendChild(await variableText('DEMO · 320m · 08:00–22:00', resource.font.regular, 12, resource.color('color/text/secondary')));
    component.appendChild(await variableText(label, resource.font.medium, 11, resource.color(state === 'Available' ? 'color/accent/primary' : state === 'Limited' ? 'color/status/warning' : 'color/status/error')));
    const action = await variableText(state === 'Full' ? '查看其他网点 →' : '查看详情与导航 →', resource.font.semibold, 12, resource.color('color/accent/primary'));
    component.appendChild(action);
    stationSection.appendChild(component);
    stationVariants.push(component);
  }
  const stationSet = layoutVariantSet(stationVariants, stationSection, 'Station Card', 3, resource);
  const stationNameKey = stationSet.addComponentProperty('Station Name', 'TEXT', '社区循环包装回收点');
  for (const variant of stationSet.children) {
    const title = variant.findOne((node) => node.name === 'station-name');
    if (title) title.componentPropertyReferences = { characters: stationNameKey };
  }

  const sets = [buttonSet, pillSet, searchSet, cardSet, stepsSet, packageSet, stationSet];
  const validation = sets.map((set) => ({
    name: set.name,
    id: set.id,
    variants: set.children.length,
    axes: Object.keys(set.variantGroupProperties || {}),
    properties: Object.keys(set.componentPropertyDefinitions || {}),
  }));
  figma.currentPage.selection = [root];
  figma.viewport.scrollAndZoomIntoView([root]);
  return { pageId: page.id, rootId: root.id, masterComponents: iconRow.children.length + 1, componentSets: validation, totalSections: root.children.length };
}

function variantFrom(set, wanted) {
  const match = set.children.find((child) => {
    const values = Object.fromEntries(child.name.split(', ').map((part) => part.split('=')));
    return Object.entries(wanted).every(([key, value]) => values[key] === String(value));
  });
  if (!match) throw new Error(`Missing variant ${set.name}: ${JSON.stringify(wanted)}`);
  return match;
}

function setInstanceProperties(instance, values) {
  const available = instance.componentProperties || {};
  const update = {};
  for (const [plainName, value] of Object.entries(values)) {
    const key = Object.keys(available).find((candidate) => candidate.split('#')[0] === plainName);
    if (key) update[key] = value;
  }
  if (Object.keys(update).length) instance.setProperties(update);
}

function instanceOf(set, wanted = {}, properties = {}) {
  const instance = variantFrom(set, wanted).createInstance();
  setInstanceProperties(instance, properties);
  return instance;
}

async function screenHeading(resource, eyebrow, title, subtitle = null) {
  const frame = setupAutoFrame(figma.createFrame(), 'VERTICAL', 358, 4);
  frame.name = `Header / ${title}`;
  frame.fills = [];
  frame.appendChild(await variableText(eyebrow, resource.font.medium, 11, resource.color('color/accent/primary')));
  frame.appendChild(await variableText(title, resource.font.bold, 28, resource.color('color/text/primary')));
  if (subtitle) frame.appendChild(await variableText(subtitle, resource.font.regular, 12, resource.color('color/text/secondary'), 358, 18));
  return frame;
}

async function sectionLabel(resource, title, action = null) {
  const row = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 24, 8);
  row.primaryAxisAlignItems = 'SPACE_BETWEEN';
  row.fills = [];
  row.appendChild(await variableText(title, resource.font.semibold, 16, resource.color('color/text/primary')));
  if (action) row.appendChild(await variableText(action, resource.font.medium, 11, resource.color('color/accent/primary')));
  return row;
}

function simpleCard(resource, width, height, direction = 'VERTICAL', gap = 8) {
  const card = fixedAuto(figma.createFrame(), direction, width, height, gap);
  card.fills = [boundPaint(resource.color('color/bg/card'))];
  card.strokes = [boundPaint(resource.color('color/border/default'))];
  card.strokeWeight = 1;
  bindBox(card, resource, { padding: '16', gap: gap === 12 ? '12' : '8', radius: 'card' });
  return card;
}

async function merchantChip(resource, name, tone = 'blue') {
  const frame = fixedAuto(figma.createFrame(), 'HORIZONTAL', 104, 46, 8);
  frame.name = `Demo merchant / ${name}`;
  frame.cornerRadius = 16;
  frame.fills = [boundPaint(resource.color(tone === 'navy' ? 'color/bg/navy' : tone === 'amber' ? 'color/status/warning-soft' : 'color/accent/soft'))];
  const dot = figma.createEllipse();
  dot.resize(20, 20);
  dot.fills = [boundPaint(resource.color(tone === 'navy' ? 'color/accent/on-navy' : tone === 'amber' ? 'color/status/warning' : 'color/accent/primary'))];
  frame.appendChild(dot);
  frame.appendChild(await variableText(name, resource.font.semibold, 11, resource.color(tone === 'navy' ? 'color/text/on-navy' : 'color/text/primary')));
  return frame;
}

function mobileScreen(resource, name, x) {
  const screen = fixedAuto(figma.createFrame(), 'VERTICAL', 390, 844, 12);
  screen.name = name;
  screen.x = x;
  screen.y = 120;
  screen.paddingTop = 28;
  screen.paddingRight = 16;
  screen.paddingBottom = 16;
  screen.paddingLeft = 16;
  screen.counterAxisAlignItems = 'CENTER';
  screen.primaryAxisAlignItems = 'MIN';
  screen.cornerRadius = 40;
  screen.clipsContent = true;
  screen.fills = [boundPaint(resource.color('color/bg/paper'))];
  screen.strokes = [boundPaint(resource.color('color/border/default'))];
  screen.strokeWeight = 1;
  return screen;
}

function flexibleSpacer() {
  const spacer = figma.createFrame();
  spacer.name = 'Flexible spacer';
  spacer.resize(1, 1);
  spacer.fills = [];
  spacer.layoutGrow = 1;
  return spacer;
}

async function secondaryHeader(resource, title, eyebrow = 'RE:PACK') {
  const wrap = setupAutoFrame(figma.createFrame(), 'VERTICAL', 358, 8);
  wrap.name = `Secondary Header / ${title}`;
  wrap.fills = [];
  const top = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 44, 10);
  top.primaryAxisAlignItems = 'SPACE_BETWEEN';
  top.fills = [];
  const back = fixedAuto(figma.createFrame(), 'HORIZONTAL', 44, 44, 0);
  back.name = 'Back';
  back.cornerRadius = 22;
  back.fills = [boundPaint(resource.color('color/bg/card'))];
  back.strokes = [boundPaint(resource.color('color/border/default'))];
  back.appendChild(await variableText('←', resource.font.semibold, 20, resource.color('color/text/primary')));
  top.appendChild(back);
  top.appendChild(await variableText(eyebrow, resource.font.medium, 11, resource.color('color/accent/primary')));
  const more = fixedAuto(figma.createFrame(), 'HORIZONTAL', 44, 44, 0);
  more.name = 'More';
  more.cornerRadius = 22;
  more.fills = [boundPaint(resource.color('color/bg/card'))];
  more.strokes = [boundPaint(resource.color('color/border/default'))];
  more.appendChild(await variableText('•••', resource.font.semibold, 12, resource.color('color/text/secondary')));
  top.appendChild(more);
  wrap.appendChild(top);
  wrap.appendChild(await variableText(title, resource.font.bold, 28, resource.color('color/text/primary')));
  return wrap;
}

async function infoRow(resource, label, value, width = 326) {
  const row = fixedAuto(figma.createFrame(), 'HORIZONTAL', width, 28, 8);
  row.primaryAxisAlignItems = 'SPACE_BETWEEN';
  row.fills = [];
  row.appendChild(await variableText(label, resource.font.regular, 12, resource.color('color/text/secondary')));
  row.appendChild(await variableText(value, resource.font.semibold, 12, resource.color('color/text/primary')));
  return row;
}

async function progressHero(resource, title, subtitle, symbol = '✓', tone = 'green') {
  const card = fixedAuto(figma.createFrame(), 'VERTICAL', 358, 188, 12);
  card.counterAxisAlignItems = 'CENTER';
  card.primaryAxisAlignItems = 'CENTER';
  card.cornerRadius = 28;
  card.fills = [boundPaint(resource.color(tone === 'navy' ? 'color/bg/navy' : 'color/accent/soft'))];
  const mark = fixedAuto(figma.createFrame(), 'HORIZONTAL', 64, 64, 0);
  mark.cornerRadius = 32;
  mark.fills = [boundPaint(resource.color(tone === 'navy' ? 'color/accent/on-navy' : 'color/accent/primary'))];
  mark.appendChild(await variableText(symbol, resource.font.bold, 28, resource.color(tone === 'navy' ? 'color/bg/navy' : 'color/text/on-navy')));
  card.appendChild(mark);
  card.appendChild(await variableText(title, resource.font.bold, 22, resource.color(tone === 'navy' ? 'color/text/on-navy' : 'color/text/primary')));
  card.appendChild(await variableText(subtitle, resource.font.regular, 12, resource.color(tone === 'navy' ? 'color/text/on-navy-secondary' : 'color/text/secondary'), 300, 36));
  return card;
}

async function demoMapCard(resource, height = 220) {
  const map = figma.createFrame();
  map.name = 'Editable map placeholder · DEMO';
  map.resize(358, height);
  map.cornerRadius = 28;
  map.clipsContent = true;
  map.fills = [boundPaint(resource.color('color/accent/soft'))];
  for (let i = 0; i < 8; i += 1) {
    const road = figma.createRectangle();
    road.resize(i % 2 ? 330 : 3, i % 2 ? 3 : height - 20);
    road.rotation = i % 2 ? -10 + i * 3 : 12 + i * 2;
    road.x = 12 + i * 43;
    road.y = 10 + i * 22;
    road.fills = [boundPaint(resource.color('color/bg/card'))];
    map.appendChild(road);
  }
  const route = figma.createRectangle();
  route.name = 'Route';
  route.resize(250, 6);
  route.x = 54;
  route.y = Math.max(70, height / 2);
  route.rotation = -12;
  route.cornerRadius = 3;
  route.fills = [boundPaint(resource.color('color/accent/primary'))];
  map.appendChild(route);
  for (const [x, y, color] of [[58, 64, 'color/bg/navy'], [276, Math.max(110, height - 66), 'color/accent/primary']]) {
    const pin = figma.createEllipse();
    pin.resize(30, 30);
    pin.x = x; pin.y = y;
    pin.fills = [boundPaint(resource.color(color))];
    map.appendChild(pin);
  }
  return map;
}

async function noteCard(resource, title, body, tone = 'light', height = 82) {
  const card = simpleCard(resource, 358, height, 'VERTICAL', 8);
  card.counterAxisAlignItems = 'MIN';
  card.fills = [boundPaint(resource.color(tone === 'navy' ? 'color/bg/navy' : tone === 'green' ? 'color/accent/soft' : 'color/bg/card'))];
  card.appendChild(await variableText(title, resource.font.semibold, 14, resource.color(tone === 'navy' ? 'color/text/on-navy' : 'color/text/primary')));
  card.appendChild(await variableText(body, resource.font.regular, 11, resource.color(tone === 'navy' ? 'color/text/on-navy-secondary' : 'color/text/secondary'), 326, Math.max(18, height - 42)));
  return card;
}

async function runPhase4() {
  const resource = await getDesignResources();
  await figma.loadAllPagesAsync();
  const componentsPage = figma.root.children.find((item) => item.name === 'RE:PACK · Components');
  if (!componentsPage) throw new Error('请先创建 Phase 3 组件。');
  const findSet = (name) => {
    const node = componentsPage.findOne((item) => item.type === 'COMPONENT_SET' && item.name === name);
    if (!node) throw new Error(`Missing component set: ${name}`);
    return node;
  };
  const findComponent = (name) => {
    const node = componentsPage.findOne((item) => item.type === 'COMPONENT' && item.name === name);
    if (!node) throw new Error(`Missing component: ${name}`);
    return node;
  };
  const sets = {
    button: findSet('Button'),
    search: findSet('Search Field'),
    stat: findSet('Stat Card'),
    steps: findSet('Return Steps'),
    package: findSet('Package Row'),
    station: findSet('Station Card'),
  };
  const bottomNav = findComponent('Bottom Navigation');
  const logo = findComponent('Brand/LoopMark');

  const pageResult = await ensurePage('RE:PACK · Screens');
  const page = pageResult.page;
  await figma.setCurrentPageAsync(page);
  const previous = page.findOne((node) => node.name === '_REPACK_APP_SCREENS');
  if (previous) previous.remove();
  const root = figma.createFrame();
  root.name = '_REPACK_APP_SCREENS';
  root.resize(2250, 5750);
  root.fills = [boundPaint(resource.color('color/bg/mist'))];
  page.appendChild(root);
  const title = await variableText('RE:PACK · Consumer App', resource.font.bold, 40, resource.color('color/text/primary'));
  title.x = 40; title.y = 36;
  root.appendChild(title);
  const note = await variableText('390 × 844 · Editable components · DEMO DATA', resource.font.medium, 12, resource.color('color/text/secondary'));
  note.x = 42; note.y = 86;
  root.appendChild(note);

  const home = mobileScreen(resource, '01 · Home', 40);
  root.appendChild(home);
  const homeTop = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 48, 12);
  homeTop.primaryAxisAlignItems = 'SPACE_BETWEEN';
  homeTop.fills = [];
  const brandRow = fixedAuto(figma.createFrame(), 'HORIZONTAL', 150, 48, 8);
  brandRow.primaryAxisAlignItems = 'MIN'; brandRow.fills = [];
  const logoInstance = logo.createInstance(); logoInstance.resize(40, 40); brandRow.appendChild(logoInstance);
  brandRow.appendChild(await variableText('RE:PACK', resource.font.bold, 18, resource.color('color/text/primary')));
  homeTop.appendChild(brandRow);
  const points = fixedAuto(figma.createFrame(), 'HORIZONTAL', 112, 38, 6);
  points.cornerRadius = 19;
  points.fills = [boundPaint(resource.color('color/accent/soft'))];
  points.appendChild(await variableText('1,280 积分', resource.font.semibold, 12, resource.color('color/accent/primary')));
  homeTop.appendChild(points);
  home.appendChild(homeTop);

  const hero = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 154, 14);
  hero.primaryAxisAlignItems = 'SPACE_BETWEEN';
  hero.cornerRadius = 28;
  hero.paddingTop = 20; hero.paddingRight = 20; hero.paddingBottom = 20; hero.paddingLeft = 20;
  hero.fills = [boundPaint(resource.color('color/bg/navy'))];
  const heroCopy = fixedAuto(figma.createFrame(), 'VERTICAL', 206, 114, 7);
  heroCopy.counterAxisAlignItems = 'MIN'; heroCopy.fills = [];
  heroCopy.appendChild(await variableText('给包装第二次生命', resource.font.bold, 23, resource.color('color/text/on-navy'), 204, 28));
  heroCopy.appendChild(await variableText('扫码识别包装，交付到网点后获得积分。', resource.font.regular, 12, resource.color('color/text/on-navy-secondary'), 204, 18));
  hero.appendChild(heroCopy);
  const packageArt = figma.createFrame();
  packageArt.name = 'Editable reusable package art';
  packageArt.resize(96, 104); packageArt.cornerRadius = 18;
  packageArt.rotation = -5;
  packageArt.fills = [boundPaint(resource.color('color/accent/on-navy'))];
  const artLabel = await variableText('RE:PACK', resource.font.bold, 12, resource.color('color/bg/navy'));
  artLabel.x = 18; artLabel.y = 42; packageArt.appendChild(artLabel);
  hero.appendChild(packageArt);
  home.appendChild(hero);

  const ctaRow = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 48, 12); ctaRow.fills = [];
  const scanButton = instanceOf(sets.button, { Style: 'Primary', State: 'Default' }, { Label: '扫码归还' });
  const findButton = instanceOf(sets.button, { Style: 'Secondary', State: 'Default' }, { Label: '附近网点' });
  ctaRow.appendChild(scanButton); ctaRow.appendChild(findButton); home.appendChild(ctaRow);
  home.appendChild(await sectionLabel(resource, '待归还包装', '查看全部'));
  const homePackage = instanceOf(sets.package, { State: 'Pending' }, { 'Package ID': 'RP-B-240102' });
  homePackage.resize(358, homePackage.height); home.appendChild(homePackage);
  const statRow = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 110, 12); statRow.fills = [];
  const stat1 = instanceOf(sets.stat, { Tone: 'Light' }, { Label: '累计归还', Value: '28 件', Note: '循环 42 次' });
  const stat2 = instanceOf(sets.stat, { Tone: 'Navy' }, { Label: '估算减排', Value: '6.4 kg', Note: 'DEMO 口径' });
  stat1.resize(173, 110); stat2.resize(173, 110); statRow.appendChild(stat1); statRow.appendChild(stat2); home.appendChild(statRow);
  home.appendChild(await sectionLabel(resource, '示例合作商家', 'DEMO'));
  const merchantRow = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 46, 10); merchantRow.fills = [];
  merchantRow.appendChild(await merchantChip(resource, '咖啡券'));
  merchantRow.appendChild(await merchantChip(resource, '生活购', 'amber'));
  merchantRow.appendChild(await merchantChip(resource, '公益', 'navy'));
  home.appendChild(merchantRow);
  home.appendChild(flexibleSpacer());
  home.appendChild(bottomNav.createInstance());

  const map = mobileScreen(resource, '02 · Map', 480);
  root.appendChild(map);
  map.appendChild(await screenHeading(resource, 'DEMO MAP', '附近回收点', '搜索城市、小区或商圈；地图标记为模拟数据。'));
  const search = instanceOf(sets.search, { State: 'Idle' }, { Placeholder: '搜索位置或回收点' }); search.resize(358, search.height); map.appendChild(search);
  const filters = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 34, 8); filters.fills = [];
  for (const textValue of ['全部', '驿站', '回收柜', '便利店']) {
    const chip = fixedAuto(figma.createFrame(), 'HORIZONTAL', textValue === '回收柜' ? 72 : 58, 30, 0);
    chip.cornerRadius = 15; chip.fills = [boundPaint(resource.color(textValue === '全部' ? 'color/bg/navy' : 'color/bg/card'))];
    chip.appendChild(await variableText(textValue, resource.font.medium, 10, resource.color(textValue === '全部' ? 'color/text/on-navy' : 'color/text/secondary')));
    filters.appendChild(chip);
  }
  map.appendChild(filters);
  const mapCanvas = figma.createFrame();
  mapCanvas.name = 'Editable map placeholder · DEMO'; mapCanvas.resize(358, 262); mapCanvas.cornerRadius = 28; mapCanvas.clipsContent = true;
  mapCanvas.fills = [boundPaint(resource.color('color/accent/soft'))];
  for (let i = 0; i < 7; i += 1) {
    const road = figma.createRectangle(); road.resize(i % 2 ? 330 : 3, i % 2 ? 3 : 240); road.rotation = i % 2 ? -8 + i * 2 : 8 + i * 3;
    road.x = 18 + i * 44; road.y = 14 + i * 24; road.fills = [boundPaint(resource.color('color/bg/card'))]; mapCanvas.appendChild(road);
  }
  for (const [x, y, state] of [[66, 64, 'Available'], [250, 82, 'Limited'], [176, 168, 'Available'], [302, 208, 'Full']]) {
    const pin = figma.createEllipse(); pin.resize(28, 28); pin.x = x; pin.y = y;
    pin.fills = [boundPaint(resource.color(state === 'Available' ? 'color/accent/primary' : state === 'Limited' ? 'color/status/warning' : 'color/status/error'))]; mapCanvas.appendChild(pin);
  }
  map.appendChild(mapCanvas);
  map.appendChild(await sectionLabel(resource, '距离最近', '列表 3 个'));
  const station = instanceOf(sets.station, { Status: 'Available' }, { 'Station Name': '社区驿站 · 示例点 A' }); station.resize(358, 140); map.appendChild(station);
  map.appendChild(flexibleSpacer()); map.appendChild(bottomNav.createInstance());

  const scan = mobileScreen(resource, '03 · Scan', 920);
  root.appendChild(scan);
  scan.appendChild(await screenHeading(resource, 'SCAN & RETURN', '扫描包装二维码', '扫描仅识别包装；实际交付需要第二次确认。'));
  const camera = figma.createFrame(); camera.name = 'Camera preview placeholder'; camera.resize(358, 350); camera.cornerRadius = 30; camera.clipsContent = true;
  camera.fills = [boundPaint(resource.color('color/bg/navy'))];
  const scanFrame = figma.createRectangle(); scanFrame.name = 'Scan target'; scanFrame.resize(220, 220); scanFrame.x = 69; scanFrame.y = 54; scanFrame.cornerRadius = 28; scanFrame.fills = [];
  scanFrame.strokes = [boundPaint(resource.color('color/accent/on-navy'))]; scanFrame.strokeWeight = 3; camera.appendChild(scanFrame);
  const qr = figma.createFrame(); qr.name = 'Editable QR demo'; qr.resize(126, 126); qr.x = 116; qr.y = 100; qr.fills = [boundPaint(resource.color('color/text/on-navy'))];
  for (let i = 0; i < 18; i += 1) { const cell = figma.createRectangle(); cell.resize(10 + (i % 3) * 4, 10 + ((i + 1) % 3) * 4); cell.x = 8 + (i % 5) * 22; cell.y = 8 + Math.floor(i / 5) * 28; cell.fills = [boundPaint(resource.color('color/bg/navy'))]; qr.appendChild(cell); }
  camera.appendChild(qr);
  const cameraTip = await variableText('将包装二维码放入框内', resource.font.medium, 12, resource.color('color/text/on-navy-secondary')); cameraTip.x = 93; cameraTip.y = 300; camera.appendChild(cameraTip);
  scan.appendChild(camera);
  const steps = instanceOf(sets.steps, { Current: '1' }); steps.resize(358, steps.height); scan.appendChild(steps);
  const demoButton = instanceOf(sets.button, { Style: 'Primary', State: 'Default' }, { Label: '模拟识别包装' }); demoButton.resize(358, 48); scan.appendChild(demoButton);
  scan.appendChild(flexibleSpacer()); scan.appendChild(bottomNav.createInstance());

  const rewards = mobileScreen(resource, '04 · Rewards', 1360);
  root.appendChild(rewards);
  rewards.appendChild(await screenHeading(resource, 'GREEN EXPLORER', '积分与奖励', '积分在网点确认归还后到账。以下兑换商品为 DEMO。'));
  const balance = simpleCard(resource, 358, 132, 'HORIZONTAL', 12); balance.primaryAxisAlignItems = 'SPACE_BETWEEN';
  const balanceCopy = fixedAuto(figma.createFrame(), 'VERTICAL', 200, 100, 4); balanceCopy.counterAxisAlignItems = 'MIN'; balanceCopy.fills = [];
  balanceCopy.appendChild(await variableText('可用积分', resource.font.medium, 12, resource.color('color/text/secondary')));
  balanceCopy.appendChild(await variableText('1,280', resource.font.bold, 36, resource.color('color/text/primary')));
  balanceCopy.appendChild(await variableText('距离 Green Champion 还差 720', resource.font.regular, 10, resource.color('color/text/tertiary')));
  balance.appendChild(balanceCopy);
  const ring = figma.createEllipse(); ring.resize(72, 72); ring.fills = []; ring.strokes = [boundPaint(resource.color('color/accent/primary'))]; ring.strokeWeight = 9; balance.appendChild(ring); rewards.appendChild(balance);
  rewards.appendChild(await sectionLabel(resource, '精选兑换', '我的券包'));
  for (const [merchant, offer, cost, tone] of [['示例咖啡', '饮品抵扣券', '300 积分', 'blue'], ['示例生活购', '满 50 减 8', '480 积分', 'amber'], ['环保公益', '捐赠一棵树', '200 积分', 'navy']]) {
    const reward = simpleCard(resource, 358, 86, 'HORIZONTAL', 12); reward.primaryAxisAlignItems = 'SPACE_BETWEEN';
    reward.appendChild(await merchantChip(resource, merchant, tone));
    const rewardCopy = fixedAuto(figma.createFrame(), 'VERTICAL', 132, 58, 3); rewardCopy.counterAxisAlignItems = 'MIN'; rewardCopy.fills = [];
    rewardCopy.appendChild(await variableText(offer, resource.font.semibold, 13, resource.color('color/text/primary')));
    rewardCopy.appendChild(await variableText(cost, resource.font.medium, 11, resource.color('color/accent/primary')));
    reward.appendChild(rewardCopy); rewards.appendChild(reward);
  }
  rewards.appendChild(await sectionLabel(resource, '积分记录', '查看全部'));
  const ledger = simpleCard(resource, 358, 76, 'HORIZONTAL', 12); ledger.primaryAxisAlignItems = 'SPACE_BETWEEN';
  ledger.appendChild(await variableText('归还 RP-B-240102', resource.font.medium, 12, resource.color('color/text/primary')));
  ledger.appendChild(await variableText('+20', resource.font.bold, 16, resource.color('color/accent/primary'))); rewards.appendChild(ledger);
  rewards.appendChild(flexibleSpacer()); rewards.appendChild(bottomNav.createInstance());

  const profile = mobileScreen(resource, '05 · Profile', 1800);
  root.appendChild(profile);
  const profileHead = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 78, 14); profileHead.primaryAxisAlignItems = 'MIN'; profileHead.fills = [];
  const avatar = figma.createEllipse(); avatar.resize(64, 64); avatar.fills = [boundPaint(resource.color('color/accent/soft'))]; profileHead.appendChild(avatar);
  const profileCopy = fixedAuto(figma.createFrame(), 'VERTICAL', 250, 64, 3); profileCopy.counterAxisAlignItems = 'MIN'; profileCopy.fills = [];
  profileCopy.appendChild(await variableText('Howard', resource.font.bold, 22, resource.color('color/text/primary')));
  profileCopy.appendChild(await variableText('Green Explorer · 1,280 积分', resource.font.medium, 12, resource.color('color/accent/primary')));
  profileCopy.appendChild(await variableText('消费者端 DEMO 账户', resource.font.regular, 10, resource.color('color/text/tertiary')));
  profileHead.appendChild(profileCopy); profile.appendChild(profileHead);
  const profileStats = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 110, 12); profileStats.fills = [];
  const pStat1 = instanceOf(sets.stat, { Tone: 'Light' }, { Label: '包装归还', Value: '28 件', Note: '连续 6 周' });
  const pStat2 = instanceOf(sets.stat, { Tone: 'Light' }, { Label: '环保徽章', Value: '12 枚', Note: '城市前 18%' });
  pStat1.resize(173, 110); pStat2.resize(173, 110); profileStats.appendChild(pStat1); profileStats.appendChild(pStat2); profile.appendChild(profileStats);
  profile.appendChild(await sectionLabel(resource, '我的服务'));
  const menuCard = simpleCard(resource, 358, 216, 'VERTICAL', 0); menuCard.counterAxisAlignItems = 'MIN'; menuCard.primaryAxisAlignItems = 'MIN';
  for (const [labelText, meta] of [['我的包装', '2 件待归还'], ['归还记录', '最近 28 次'], ['我的优惠券', '3 张可用'], ['环保成就', 'DEMO 计算口径'], ['客服与设置', '隐私 · 反馈']]) {
    const row = fixedAuto(figma.createFrame(), 'HORIZONTAL', 326, 36, 8); row.primaryAxisAlignItems = 'SPACE_BETWEEN'; row.fills = [];
    row.appendChild(await variableText(labelText, resource.font.medium, 13, resource.color('color/text/primary')));
    row.appendChild(await variableText(meta, resource.font.regular, 10, resource.color('color/text/tertiary'))); menuCard.appendChild(row);
  }
  profile.appendChild(menuCard);
  profile.appendChild(await sectionLabel(resource, '示例合作商家', '合作说明'));
  const partnerRow = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 46, 10); partnerRow.fills = [];
  partnerRow.appendChild(await merchantChip(resource, '咖啡券'));
  partnerRow.appendChild(await merchantChip(resource, '生活购', 'amber'));
  partnerRow.appendChild(await merchantChip(resource, '公益', 'navy')); profile.appendChild(partnerRow);
  profile.appendChild(flexibleSpacer()); profile.appendChild(bottomNav.createInstance());

  const extraScreens = [];
  const addFlowScreen = (name) => {
    const screen = mobileScreen(resource, name, 0);
    root.appendChild(screen);
    extraScreens.push(screen);
    return screen;
  };
  const fullButton = (label, style = 'Primary') => {
    const button = instanceOf(sets.button, { Style: style, State: 'Default' }, { Label: label });
    button.resize(358, 48);
    return button;
  };

  const stationDetail = addFlowScreen('06 · Station Detail');
  stationDetail.appendChild(await secondaryHeader(resource, '网点详情', 'DEMO STATION'));
  stationDetail.appendChild(await demoMapCard(resource, 210));
  const stationSummary = simpleCard(resource, 358, 156, 'VERTICAL', 8);
  stationSummary.counterAxisAlignItems = 'MIN';
  stationSummary.appendChild(await variableText('社区驿站 · 示例点 A', resource.font.bold, 19, resource.color('color/text/primary')));
  stationSummary.appendChild(await variableText('正常回收 · 容量充足', resource.font.semibold, 12, resource.color('color/accent/primary')));
  stationSummary.appendChild(await infoRow(resource, '距离', '320 m'));
  stationSummary.appendChild(await infoRow(resource, '营业时间', '08:00–22:00'));
  stationSummary.appendChild(await infoRow(resource, '类型', '快递驿站'));
  stationDetail.appendChild(stationSummary);
  stationDetail.appendChild(await noteCard(resource, '地址', '上海市静安区示例路 88 号 · 模拟地址'));
  stationDetail.appendChild(flexibleSpacer());
  stationDetail.appendChild(fullButton('开始导航'));

  const savedStations = addFlowScreen('07 · Saved Stations');
  savedStations.appendChild(await secondaryHeader(resource, '收藏网点'));
  savedStations.appendChild(await screenHeading(resource, '2 SAVED', '常用回收点', '所有网点与容量数据均为原型模拟。'));
  const savedSearch = instanceOf(sets.search, { State: 'Idle' }, { Placeholder: '搜索收藏网点' });
  savedSearch.resize(358, savedSearch.height); savedStations.appendChild(savedSearch);
  for (const [state, name] of [['Available', '社区驿站 · 示例点 A'], ['Limited', '便利店 · 示例点 B']]) {
    const card = instanceOf(sets.station, { Status: state }, { 'Station Name': name });
    card.resize(358, 140); savedStations.appendChild(card);
  }
  savedStations.appendChild(await noteCard(resource, '收藏提示', '网点状态会变化，出发前请再次确认容量。', 'green'));
  savedStations.appendChild(flexibleSpacer());
  savedStations.appendChild(fullButton('在地图中查看', 'Secondary'));

  const scanResult = addFlowScreen('08 · Scan Result');
  scanResult.appendChild(await secondaryHeader(resource, '识别结果', 'STEP 1 / 7'));
  scanResult.appendChild(await progressHero(resource, '已识别循环包装', '扫码只完成身份识别，不代表已经归还。'));
  const resultPackage = instanceOf(sets.package, { State: 'Pending' }, { 'Package ID': 'RP-B-240102' });
  resultPackage.resize(358, resultPackage.height); scanResult.appendChild(resultPackage);
  const resultInfo = simpleCard(resource, 358, 150, 'VERTICAL', 8);
  resultInfo.counterAxisAlignItems = 'MIN';
  resultInfo.appendChild(await infoRow(resource, '包装类型', '可循环快递箱 B'));
  resultInfo.appendChild(await infoRow(resource, '当前状态', '待归还'));
  resultInfo.appendChild(await infoRow(resource, '建议归还', '48 小时内'));
  resultInfo.appendChild(await infoRow(resource, '预计奖励', '+20 积分'));
  scanResult.appendChild(resultInfo);
  scanResult.appendChild(flexibleSpacer());
  scanResult.appendChild(fullButton('查看包装信息'));

  const packageInfo = addFlowScreen('09 · Package Info');
  packageInfo.appendChild(await secondaryHeader(resource, '包装信息', 'RP-B-240102'));
  const packageVisual = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 190, 16);
  packageVisual.primaryAxisAlignItems = 'SPACE_BETWEEN'; packageVisual.cornerRadius = 28;
  packageVisual.paddingTop = 22; packageVisual.paddingRight = 22; packageVisual.paddingBottom = 22; packageVisual.paddingLeft = 22;
  packageVisual.fills = [boundPaint(resource.color('color/bg/navy'))];
  const pvCopy = fixedAuto(figma.createFrame(), 'VERTICAL', 190, 140, 7); pvCopy.counterAxisAlignItems = 'MIN'; pvCopy.fills = [];
  pvCopy.appendChild(await variableText('循环快递箱 B', resource.font.bold, 22, resource.color('color/text/on-navy')));
  pvCopy.appendChild(await variableText('已循环 5 次', resource.font.medium, 12, resource.color('color/accent/on-navy')));
  pvCopy.appendChild(await variableText('状态良好 · 待归还', resource.font.regular, 11, resource.color('color/text/on-navy-secondary')));
  packageVisual.appendChild(pvCopy);
  const pvArt = figma.createRectangle(); pvArt.resize(106, 128); pvArt.cornerRadius = 18; pvArt.rotation = -4;
  pvArt.fills = [boundPaint(resource.color('color/accent/on-navy'))]; packageVisual.appendChild(pvArt);
  packageInfo.appendChild(packageVisual);
  const packageMeta = simpleCard(resource, 358, 190, 'VERTICAL', 8); packageMeta.counterAxisAlignItems = 'MIN';
  packageMeta.appendChild(await infoRow(resource, '包装编号', 'RP-B-240102'));
  packageMeta.appendChild(await infoRow(resource, '上次发出', '2026-12-26'));
  packageMeta.appendChild(await infoRow(resource, '签收时间', '2026-12-28'));
  packageMeta.appendChild(await infoRow(resource, '押金', '无需押金'));
  packageMeta.appendChild(await infoRow(resource, '预计积分', '20'));
  packageInfo.appendChild(packageMeta);
  packageInfo.appendChild(await noteCard(resource, '归还前检查', '请清空箱内物品并保持二维码完整。', 'green'));
  packageInfo.appendChild(flexibleSpacer()); packageInfo.appendChild(fullButton('查看归还指引'));

  const returnGuide = addFlowScreen('10 · Return Guide');
  returnGuide.appendChild(await secondaryHeader(resource, '归还指引', 'STEP 2 / 7'));
  returnGuide.appendChild(await screenHeading(resource, '3 STEPS', '快速完成归还', '选择网点后，仍需在现场完成交付确认。'));
  for (const [num, titleText, body] of [['01', '整理包装', '清空内容并折叠或扣好包装。'], ['02', '前往回收点', '导航至可用网点，确认营业与容量。'], ['03', '现场确认交付', '扫描网点码或由工作人员确认收件。']]) {
    const guide = simpleCard(resource, 358, 106, 'HORIZONTAL', 12); guide.primaryAxisAlignItems = 'MIN';
    const numBox = fixedAuto(figma.createFrame(), 'HORIZONTAL', 48, 48, 0); numBox.cornerRadius = 24; numBox.fills = [boundPaint(resource.color('color/bg/navy'))];
    numBox.appendChild(await variableText(num, resource.font.bold, 13, resource.color('color/text/on-navy'))); guide.appendChild(numBox);
    const guideCopy = fixedAuto(figma.createFrame(), 'VERTICAL', 246, 64, 5); guideCopy.counterAxisAlignItems = 'MIN'; guideCopy.fills = [];
    guideCopy.appendChild(await variableText(titleText, resource.font.semibold, 15, resource.color('color/text/primary')));
    guideCopy.appendChild(await variableText(body, resource.font.regular, 11, resource.color('color/text/secondary'), 246, 34)); guide.appendChild(guideCopy);
    returnGuide.appendChild(guide);
  }
  returnGuide.appendChild(await noteCard(resource, '重要', '仅扫描包装二维码不会发放积分。', 'green'));
  returnGuide.appendChild(flexibleSpacer()); returnGuide.appendChild(fullButton('选择回收网点'));

  const selectStation = addFlowScreen('11 · Select Station');
  selectStation.appendChild(await secondaryHeader(resource, '选择回收点', 'STEP 3 / 7'));
  const selectSearch = instanceOf(sets.search, { State: 'Idle' }, { Placeholder: '搜索小区、商圈或网点' }); selectSearch.resize(358, selectSearch.height); selectStation.appendChild(selectSearch);
  selectStation.appendChild(await demoMapCard(resource, 180));
  selectStation.appendChild(await sectionLabel(resource, '推荐网点', 'DEMO'));
  for (const [state, name] of [['Available', '社区驿站 · 示例点 A'], ['Limited', '智能柜 · 示例点 C']]) {
    const card = instanceOf(sets.station, { Status: state }, { 'Station Name': name }); card.resize(358, 140); selectStation.appendChild(card);
  }
  selectStation.appendChild(flexibleSpacer()); selectStation.appendChild(fullButton('选择示例点 A'));

  const handoff = addFlowScreen('12 · Handoff Verification');
  handoff.appendChild(await secondaryHeader(resource, '现场交付确认', 'STEP 4 / 7'));
  handoff.appendChild(await progressHero(resource, '已到达回收点', '请选择一种方式确认包装已经实际交给网点。', '↗', 'navy'));
  handoff.appendChild(await noteCard(resource, '扫描网点二维码', '打开相机扫描回收点专属二维码。', 'light', 96));
  handoff.appendChild(await noteCard(resource, '工作人员确认', '由网点工作人员输入确认码完成收件。', 'light', 96));
  handoff.appendChild(await noteCard(resource, '为什么需要第二次确认？', '避免只扫包装码但未实际归还，确保积分和包装状态准确。', 'green', 106));
  handoff.appendChild(flexibleSpacer()); handoff.appendChild(fullButton('扫描网点二维码'));

  const returnProcessing = addFlowScreen('13 · Return Processing');
  returnProcessing.appendChild(await secondaryHeader(resource, '正在确认', 'STEP 5 / 7'));
  returnProcessing.appendChild(await progressHero(resource, '网点正在核验', '预计 10–30 秒。请勿重复提交或离开本页。', '•••', 'navy'));
  const processingSteps = instanceOf(sets.steps, { Current: '3' }); processingSteps.resize(358, processingSteps.height); returnProcessing.appendChild(processingSteps);
  const processingCard = simpleCard(resource, 358, 178, 'VERTICAL', 8); processingCard.counterAxisAlignItems = 'MIN';
  processingCard.appendChild(await infoRow(resource, '包装', 'RP-B-240102'));
  processingCard.appendChild(await infoRow(resource, '网点', '示例点 A'));
  processingCard.appendChild(await infoRow(resource, '提交时间', '10:41'));
  processingCard.appendChild(await infoRow(resource, '状态', '归还确认中'));
  processingCard.appendChild(await infoRow(resource, '积分', '确认后发放'));
  returnProcessing.appendChild(processingCard);
  returnProcessing.appendChild(await noteCard(resource, '遇到问题？', '保留交付凭证，可在帮助中心发起申诉。'));
  returnProcessing.appendChild(flexibleSpacer()); returnProcessing.appendChild(fullButton('刷新状态', 'Secondary'));

  const returnSuccess = addFlowScreen('14 · Return Success');
  returnSuccess.appendChild(await secondaryHeader(resource, '归还成功', 'STEP 6 / 7'));
  returnSuccess.appendChild(await progressHero(resource, '包装已成功归还', '包装状态已更新为 Returned，积分即将到账。'));
  const successStats = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 110, 12); successStats.fills = [];
  const successA = instanceOf(sets.stat, { Tone: 'Light' }, { Label: '本次积分', Value: '+20', Note: '基础奖励' });
  const successB = instanceOf(sets.stat, { Tone: 'Light' }, { Label: '累计归还', Value: '29 件', Note: '连续 7 周' });
  successA.resize(173, 110); successB.resize(173, 110); successStats.appendChild(successA); successStats.appendChild(successB); returnSuccess.appendChild(successStats);
  returnSuccess.appendChild(await noteCard(resource, '包装下一步', '进入清洁与检修，合格后等待下一次使用。', 'green'));
  returnSuccess.appendChild(await noteCard(resource, '环保贡献', '估算减少 0.23 kg 包装废弃物 · DEMO 口径'));
  returnSuccess.appendChild(flexibleSpacer()); returnSuccess.appendChild(fullButton('查看积分到账'));

  const pointsCredited = addFlowScreen('15 · Points Credited');
  pointsCredited.appendChild(await secondaryHeader(resource, '积分到账', 'STEP 7 / 7'));
  pointsCredited.appendChild(await progressHero(resource, '+20 积分', '奖励已记入账户，可用于兑换商家优惠与公益项目。', '★', 'navy'));
  const pointsBalance = simpleCard(resource, 358, 136, 'VERTICAL', 8); pointsBalance.counterAxisAlignItems = 'MIN';
  pointsBalance.appendChild(await variableText('当前可用积分', resource.font.medium, 12, resource.color('color/text/secondary')));
  pointsBalance.appendChild(await variableText('1,300', resource.font.bold, 38, resource.color('color/text/primary')));
  pointsBalance.appendChild(await variableText('Green Explorer · 距离下一等级 700', resource.font.regular, 11, resource.color('color/text/tertiary'))); pointsCredited.appendChild(pointsBalance);
  pointsCredited.appendChild(await noteCard(resource, '积分明细', '归还 RP-B-240102  +20 · 2026-12-29 10:42'));
  pointsCredited.appendChild(await sectionLabel(resource, '推荐兑换', '查看商城'));
  const pcRow = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 46, 10); pcRow.fills = [];
  pcRow.appendChild(await merchantChip(resource, '咖啡券')); pcRow.appendChild(await merchantChip(resource, '生活购', 'amber')); pcRow.appendChild(await merchantChip(resource, '公益', 'navy')); pointsCredited.appendChild(pcRow);
  pointsCredited.appendChild(flexibleSpacer()); pointsCredited.appendChild(fullButton('完成'));

  const rewardDetail = addFlowScreen('16 · Reward Detail');
  rewardDetail.appendChild(await secondaryHeader(resource, '奖励详情', 'DEMO REWARD'));
  const rewardHero = fixedAuto(figma.createFrame(), 'VERTICAL', 358, 230, 10); rewardHero.counterAxisAlignItems = 'CENTER'; rewardHero.primaryAxisAlignItems = 'CENTER';
  rewardHero.cornerRadius = 28; rewardHero.fills = [boundPaint(resource.color('color/status/warning-soft'))];
  const rewardLogo = figma.createEllipse(); rewardLogo.resize(82, 82); rewardLogo.fills = [boundPaint(resource.color('color/status/warning'))]; rewardHero.appendChild(rewardLogo);
  rewardHero.appendChild(await variableText('示例咖啡', resource.font.bold, 22, resource.color('color/text/primary')));
  rewardHero.appendChild(await variableText('任意中杯饮品抵扣券', resource.font.medium, 13, resource.color('color/text/secondary'))); rewardDetail.appendChild(rewardHero);
  const rewardMeta = simpleCard(resource, 358, 156, 'VERTICAL', 8); rewardMeta.counterAxisAlignItems = 'MIN';
  rewardMeta.appendChild(await infoRow(resource, '所需积分', '300'));
  rewardMeta.appendChild(await infoRow(resource, '有效期', '兑换后 30 天'));
  rewardMeta.appendChild(await infoRow(resource, '使用门店', '示例合作门店'));
  rewardMeta.appendChild(await infoRow(resource, '每人限兑', '每月 2 次')); rewardDetail.appendChild(rewardMeta);
  rewardDetail.appendChild(await noteCard(resource, '使用说明', '此商品与商家信息仅用于原型演示，不代表真实权益。', 'green', 96));
  rewardDetail.appendChild(flexibleSpacer()); rewardDetail.appendChild(fullButton('使用 300 积分兑换'));

  const redeemConfirm = addFlowScreen('17 · Redeem Confirm');
  redeemConfirm.appendChild(await secondaryHeader(resource, '确认兑换'));
  redeemConfirm.appendChild(await screenHeading(resource, 'REDEEM', '核对兑换信息', '确认后将立即扣除积分。'));
  const redeemItem = simpleCard(resource, 358, 132, 'HORIZONTAL', 12); redeemItem.primaryAxisAlignItems = 'SPACE_BETWEEN';
  redeemItem.appendChild(await merchantChip(resource, '示例咖啡', 'amber'));
  const redeemCopy = fixedAuto(figma.createFrame(), 'VERTICAL', 170, 88, 5); redeemCopy.counterAxisAlignItems = 'MIN'; redeemCopy.fills = [];
  redeemCopy.appendChild(await variableText('中杯饮品抵扣券', resource.font.semibold, 14, resource.color('color/text/primary')));
  redeemCopy.appendChild(await variableText('300 积分', resource.font.bold, 18, resource.color('color/accent/primary')));
  redeemCopy.appendChild(await variableText('兑换后 30 天有效', resource.font.regular, 10, resource.color('color/text/tertiary'))); redeemItem.appendChild(redeemCopy); redeemConfirm.appendChild(redeemItem);
  const redeemBalance = simpleCard(resource, 358, 148, 'VERTICAL', 8); redeemBalance.counterAxisAlignItems = 'MIN';
  redeemBalance.appendChild(await infoRow(resource, '当前积分', '1,300'));
  redeemBalance.appendChild(await infoRow(resource, '本次扣除', '−300'));
  redeemBalance.appendChild(await infoRow(resource, '兑换后余额', '1,000'));
  redeemBalance.appendChild(await infoRow(resource, '数量', '1 张')); redeemConfirm.appendChild(redeemBalance);
  redeemConfirm.appendChild(await noteCard(resource, '兑换提示', '原型仅模拟本地状态，不会产生真实交易。', 'green'));
  redeemConfirm.appendChild(flexibleSpacer()); redeemConfirm.appendChild(fullButton('确认兑换'));

  const redeemSuccess = addFlowScreen('18 · Redeem Success');
  redeemSuccess.appendChild(await secondaryHeader(resource, '兑换成功'));
  redeemSuccess.appendChild(await progressHero(resource, '优惠券已加入券包', '积分已扣除 300，当前余额 1,000。'));
  const coupon = simpleCard(resource, 358, 190, 'VERTICAL', 10); coupon.counterAxisAlignItems = 'MIN';
  coupon.fills = [boundPaint(resource.color('color/bg/navy'))];
  coupon.appendChild(await variableText('示例咖啡', resource.font.semibold, 13, resource.color('color/accent/on-navy')));
  coupon.appendChild(await variableText('中杯饮品抵扣券', resource.font.bold, 24, resource.color('color/text/on-navy')));
  coupon.appendChild(await variableText('CODE  REPACK-300-DEMO', resource.font.medium, 12, resource.color('color/text/on-navy-secondary')));
  coupon.appendChild(await variableText('有效期至 2027-01-28', resource.font.regular, 11, resource.color('color/text/on-navy-secondary'))); redeemSuccess.appendChild(coupon);
  redeemSuccess.appendChild(await noteCard(resource, 'DEMO 优惠券', '请勿在真实商家门店使用，本页仅展示交互与状态变化。', 'green'));
  redeemSuccess.appendChild(flexibleSpacer()); redeemSuccess.appendChild(fullButton('查看我的优惠券'));

  const coupons = addFlowScreen('19 · My Coupons');
  coupons.appendChild(await secondaryHeader(resource, '我的优惠券'));
  coupons.appendChild(await screenHeading(resource, '3 AVAILABLE', '可用权益', '券码、商家与有效期均为 DEMO 数据。'));
  const couponTabs = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 42, 8); couponTabs.fills = [];
  for (const [labelText, active] of [['可使用', true], ['已使用', false], ['已过期', false]]) {
    const tab = fixedAuto(figma.createFrame(), 'HORIZONTAL', 112, 38, 0); tab.cornerRadius = 19; tab.fills = [boundPaint(resource.color(active ? 'color/bg/navy' : 'color/bg/card'))];
    tab.appendChild(await variableText(labelText, resource.font.medium, 11, resource.color(active ? 'color/text/on-navy' : 'color/text/secondary'))); couponTabs.appendChild(tab);
  }
  coupons.appendChild(couponTabs);
  for (const [merchant, titleText, date, tone] of [['示例咖啡', '饮品抵扣券', '2027-01-28', 'amber'], ['生活购', '满 50 减 8', '2027-02-15', 'blue'], ['环保公益', '电子感谢证书', '长期有效', 'navy']]) {
    const item = simpleCard(resource, 358, 116, 'HORIZONTAL', 12); item.primaryAxisAlignItems = 'SPACE_BETWEEN';
    item.appendChild(await merchantChip(resource, merchant, tone));
    const copy = fixedAuto(figma.createFrame(), 'VERTICAL', 176, 84, 4); copy.counterAxisAlignItems = 'MIN'; copy.fills = [];
    copy.appendChild(await variableText(titleText, resource.font.semibold, 14, resource.color('color/text/primary')));
    copy.appendChild(await variableText(`有效期 ${date}`, resource.font.regular, 10, resource.color('color/text/tertiary')));
    copy.appendChild(await variableText('查看券码 →', resource.font.medium, 11, resource.color('color/accent/primary'))); item.appendChild(copy); coupons.appendChild(item);
  }
  coupons.appendChild(flexibleSpacer()); coupons.appendChild(fullButton('返回积分商城', 'Secondary'));

  const pointsHistory = addFlowScreen('20 · Points History');
  pointsHistory.appendChild(await secondaryHeader(resource, '积分记录'));
  pointsHistory.appendChild(await screenHeading(resource, 'BALANCE 1,000', '积分明细', '积分不会重复发放，也不能透支为负数。'));
  const historyTabs = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 42, 8); historyTabs.fills = [];
  for (const [labelText, active] of [['全部', true], ['收入', false], ['支出', false]]) {
    const tab = fixedAuto(figma.createFrame(), 'HORIZONTAL', 112, 38, 0); tab.cornerRadius = 19; tab.fills = [boundPaint(resource.color(active ? 'color/bg/navy' : 'color/bg/card'))];
    tab.appendChild(await variableText(labelText, resource.font.medium, 11, resource.color(active ? 'color/text/on-navy' : 'color/text/secondary'))); historyTabs.appendChild(tab);
  }
  pointsHistory.appendChild(historyTabs);
  for (const [titleText, meta, amount, positive] of [['归还循环包装', 'RP-B-240102 · 今天 10:42', '+20', true], ['兑换咖啡券', 'DEMO · 今天 10:48', '−300', false], ['每周环保挑战', '连续归还 3 次', '+40', true], ['邀请好友', '好友完成首次归还', '+60', true], ['兑换公益项目', '示例植树计划', '−200', false]]) {
    const row = simpleCard(resource, 358, 78, 'HORIZONTAL', 8); row.primaryAxisAlignItems = 'SPACE_BETWEEN';
    const left = fixedAuto(figma.createFrame(), 'VERTICAL', 246, 50, 3); left.counterAxisAlignItems = 'MIN'; left.fills = [];
    left.appendChild(await variableText(titleText, resource.font.semibold, 13, resource.color('color/text/primary')));
    left.appendChild(await variableText(meta, resource.font.regular, 10, resource.color('color/text/tertiary'))); row.appendChild(left);
    row.appendChild(await variableText(amount, resource.font.bold, 16, resource.color(positive ? 'color/accent/primary' : 'color/text/primary'))); pointsHistory.appendChild(row);
  }
  pointsHistory.appendChild(flexibleSpacer());

  const packages = addFlowScreen('21 · My Packages');
  packages.appendChild(await secondaryHeader(resource, '我的包装'));
  packages.appendChild(await screenHeading(resource, '7 LIFECYCLE STATES', '包装与循环记录', '跟踪每个循环包装从发货到再次使用。'));
  const packageFilters = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 38, 8); packageFilters.fills = [];
  for (const [labelText, active] of [['全部', true], ['待归还', false], ['归还中', false], ['已完成', false]]) {
    const chip = fixedAuto(figma.createFrame(), 'HORIZONTAL', labelText === '归还中' ? 80 : 72, 34, 0); chip.cornerRadius = 17; chip.fills = [boundPaint(resource.color(active ? 'color/bg/navy' : 'color/bg/card'))];
    chip.appendChild(await variableText(labelText, resource.font.medium, 10, resource.color(active ? 'color/text/on-navy' : 'color/text/secondary'))); packageFilters.appendChild(chip);
  }
  packages.appendChild(packageFilters);
  for (const [state, id] of [['Pending', 'RP-B-240102'], ['Returning', 'RP-C-240091'], ['Returned', 'RP-A-239882'], ['Returned', 'RP-B-239761']]) {
    const row = instanceOf(sets.package, { State: state }, { 'Package ID': id }); row.resize(358, row.height); packages.appendChild(row);
  }
  packages.appendChild(await noteCard(resource, '需要帮助？', '归还失败或状态异常时，可从包装详情发起申诉。', 'green'));
  packages.appendChild(flexibleSpacer()); packages.appendChild(bottomNav.createInstance());

  const packageDetail = addFlowScreen('22 · Package Detail');
  packageDetail.appendChild(await secondaryHeader(resource, '包装详情', 'RP-B-240102'));
  const detailPackage = instanceOf(sets.package, { State: 'Pending' }, { 'Package ID': 'RP-B-240102' }); detailPackage.resize(358, detailPackage.height); packageDetail.appendChild(detailPackage);
  const lifecycle = simpleCard(resource, 358, 260, 'VERTICAL', 10); lifecycle.counterAxisAlignItems = 'MIN';
  lifecycle.appendChild(await variableText('生命周期', resource.font.semibold, 16, resource.color('color/text/primary')));
  for (const [state, meta, done] of [['已发货', '12 月 26 日 09:18', true], ['已签收', '12 月 28 日 16:32', true], ['待归还', '建议 12 月 30 日前', true], ['归还确认中', '尚未开始', false], ['归还成功', '尚未开始', false]]) {
    const row = fixedAuto(figma.createFrame(), 'HORIZONTAL', 326, 34, 8); row.primaryAxisAlignItems = 'SPACE_BETWEEN'; row.fills = [];
    row.appendChild(await variableText(`${done ? '●' : '○'} ${state}`, resource.font.medium, 12, resource.color(done ? 'color/accent/primary' : 'color/text/tertiary')));
    row.appendChild(await variableText(meta, resource.font.regular, 10, resource.color('color/text/tertiary'))); lifecycle.appendChild(row);
  }
  packageDetail.appendChild(lifecycle);
  packageDetail.appendChild(await noteCard(resource, '包装二维码', '唯一编号 RP-B-240102 · 点击可放大查看。'));
  packageDetail.appendChild(flexibleSpacer()); packageDetail.appendChild(fullButton('开始归还'));

  const packageTracking = addFlowScreen('23 · Package Tracking');
  packageTracking.appendChild(await secondaryHeader(resource, '运输进度', 'RP-B-240102'));
  packageTracking.appendChild(await demoMapCard(resource, 220));
  const trackCard = simpleCard(resource, 358, 240, 'VERTICAL', 8); trackCard.counterAxisAlignItems = 'MIN';
  trackCard.appendChild(await variableText('当前状态 · 已签收', resource.font.bold, 20, resource.color('color/text/primary')));
  const trackSteps = instanceOf(sets.steps, { Current: '2' }); trackSteps.resize(326, trackSteps.height); trackCard.appendChild(trackSteps);
  trackCard.appendChild(await infoRow(resource, '发出时间', '12 月 26 日 09:18'));
  trackCard.appendChild(await infoRow(resource, '签收时间', '12 月 28 日 16:32'));
  trackCard.appendChild(await infoRow(resource, '待归还截止', '12 月 30 日'));
  trackCard.appendChild(await infoRow(resource, '下一步', '扫描包装码')); packageTracking.appendChild(trackCard);
  packageTracking.appendChild(await noteCard(resource, '物流说明', '运输轨迹为 DEMO，不代表真实物流服务。', 'green'));
  packageTracking.appendChild(flexibleSpacer()); packageTracking.appendChild(fullButton('扫码归还'));

  const impact = addFlowScreen('24 · Environmental Impact');
  impact.appendChild(await secondaryHeader(resource, '环保贡献', 'DEMO DATA'));
  impact.appendChild(await screenHeading(resource, 'PERSONAL IMPACT', '你的循环成果', '首版为估算值，并明确展示计算口径。'));
  const impactStats = fixedAuto(figma.createFrame(), 'HORIZONTAL', 358, 110, 12); impactStats.fills = [];
  const impactA = instanceOf(sets.stat, { Tone: 'Navy' }, { Label: '累计归还', Value: '29 件', Note: '循环 43 次' });
  const impactB = instanceOf(sets.stat, { Tone: 'Light' }, { Label: '估算减排', Value: '6.6 kg', Note: 'CO₂e · DEMO' });
  impactA.resize(173, 110); impactB.resize(173, 110); impactStats.appendChild(impactA); impactStats.appendChild(impactB); impact.appendChild(impactStats);
  const chart = simpleCard(resource, 358, 210, 'VERTICAL', 10); chart.counterAxisAlignItems = 'MIN';
  chart.appendChild(await variableText('近 6 个月归还趋势', resource.font.semibold, 14, resource.color('color/text/primary')));
  const bars = fixedAuto(figma.createFrame(), 'HORIZONTAL', 326, 128, 12); bars.counterAxisAlignItems = 'MAX'; bars.fills = [];
  for (const height of [42, 66, 58, 92, 74, 112]) { const bar = figma.createRectangle(); bar.resize(42, height); bar.cornerRadius = 10; bar.fills = [boundPaint(resource.color('color/accent/primary'))]; bars.appendChild(bar); }
  chart.appendChild(bars); impact.appendChild(chart);
  impact.appendChild(await noteCard(resource, '计算口径', '废弃物减少量 = 包装参考重量 × 有效归还次数；CO₂e 为示例系数估算。', 'green', 104));
  impact.appendChild(flexibleSpacer()); impact.appendChild(fullButton('查看成长记录', 'Secondary'));

  const community = addFlowScreen('25 · Community');
  community.appendChild(await secondaryHeader(resource, '社区活动'));
  community.appendChild(await screenHeading(resource, 'WEEKLY CHALLENGE', '一起完成循环目标', '参与挑战、邀请好友并查看社区排行榜。'));
  const challenge = simpleCard(resource, 358, 176, 'VERTICAL', 10); challenge.counterAxisAlignItems = 'MIN'; challenge.fills = [boundPaint(resource.color('color/bg/navy'))];
  challenge.appendChild(await variableText('本周挑战', resource.font.medium, 11, resource.color('color/accent/on-navy')));
  challenge.appendChild(await variableText('完成 3 次包装归还', resource.font.bold, 22, resource.color('color/text/on-navy')));
  challenge.appendChild(await variableText('2 / 3 · 完成后奖励 40 积分', resource.font.regular, 12, resource.color('color/text/on-navy-secondary')));
  const challengeBar = figma.createRectangle(); challengeBar.resize(212, 8); challengeBar.cornerRadius = 4; challengeBar.fills = [boundPaint(resource.color('color/accent/on-navy'))]; challenge.appendChild(challengeBar); community.appendChild(challenge);
  community.appendChild(await sectionLabel(resource, '社区排行榜', '查看城市榜'));
  const rank = simpleCard(resource, 358, 210, 'VERTICAL', 8); rank.counterAxisAlignItems = 'MIN';
  for (const [pos, name, score] of [['01', '林晓', '48 次'], ['02', '王晨', '41 次'], ['03', '你', '29 次'], ['04', '陈宇', '27 次']]) {
    const row = fixedAuto(figma.createFrame(), 'HORIZONTAL', 326, 38, 8); row.primaryAxisAlignItems = 'SPACE_BETWEEN'; row.fills = [];
    row.appendChild(await variableText(`${pos}  ${name}`, resource.font.semibold, 12, resource.color(name === '你' ? 'color/accent/primary' : 'color/text/primary')));
    row.appendChild(await variableText(score, resource.font.medium, 11, resource.color('color/text/secondary'))); rank.appendChild(row);
  }
  community.appendChild(rank);
  community.appendChild(await noteCard(resource, '邀请好友', '好友完成首次归还后，双方各得 60 积分。', 'green'));
  community.appendChild(flexibleSpacer()); community.appendChild(fullButton('邀请好友'));

  const notifications = addFlowScreen('26 · Notifications');
  notifications.appendChild(await secondaryHeader(resource, '消息通知'));
  notifications.appendChild(await screenHeading(resource, '3 UNREAD', '最新动态', '归还、积分、包装状态与活动提醒。'));
  for (const [titleText, body, time, unread] of [['归还成功', 'RP-B-240102 已由示例点 A 确认收件。', '2 分钟前', true], ['积分到账', '+20 积分已加入账户。', '1 分钟前', true], ['包装状态更新', 'RP-C-240091 已完成清洁与检修。', '昨天', true], ['每周挑战', '你还差 1 次归还即可获得 40 积分。', '2 天前', false], ['优惠券提醒', '示例咖啡券将在 7 天后到期。', '3 天前', false]]) {
    const item = simpleCard(resource, 358, 94, 'VERTICAL', 5); item.counterAxisAlignItems = 'MIN';
    item.appendChild(await variableText(`${unread ? '● ' : ''}${titleText}`, resource.font.semibold, 13, resource.color(unread ? 'color/accent/primary' : 'color/text/primary')));
    item.appendChild(await variableText(body, resource.font.regular, 11, resource.color('color/text/secondary'), 326, 28));
    item.appendChild(await variableText(time, resource.font.regular, 9, resource.color('color/text/tertiary'))); notifications.appendChild(item);
  }
  notifications.appendChild(flexibleSpacer()); notifications.appendChild(fullButton('全部标为已读', 'Secondary'));

  const settings = addFlowScreen('27 · Settings');
  settings.appendChild(await secondaryHeader(resource, '设置与隐私'));
  settings.appendChild(await screenHeading(resource, 'ACCOUNT', '账户与偏好', '管理通知、隐私、语言和本地演示数据。'));
  for (const [group, items] of [['账户', ['个人资料', '手机号与登录', '会员等级']], ['偏好', ['消息通知', '定位权限', '语言与地区']], ['隐私与安全', ['隐私说明', '数据授权', '账户注销']]]) {
    settings.appendChild(await sectionLabel(resource, group));
    const card = simpleCard(resource, 358, items.length * 44 + 24, 'VERTICAL', 4); card.counterAxisAlignItems = 'MIN';
    for (const item of items) { const row = fixedAuto(figma.createFrame(), 'HORIZONTAL', 326, 38, 8); row.primaryAxisAlignItems = 'SPACE_BETWEEN'; row.fills = [];
      row.appendChild(await variableText(item, resource.font.medium, 13, resource.color('color/text/primary'))); row.appendChild(await variableText('›', resource.font.semibold, 18, resource.color('color/text/tertiary'))); card.appendChild(row); }
    settings.appendChild(card);
  }
  settings.appendChild(flexibleSpacer()); settings.appendChild(fullButton('退出 DEMO 账户', 'Secondary'));

  const support = addFlowScreen('28 · Help & Appeal');
  support.appendChild(await secondaryHeader(resource, '帮助与申诉'));
  support.appendChild(await screenHeading(resource, 'SUPPORT', '需要帮助？', '处理归还失败、积分异常与包装状态问题。'));
  const supportSearch = instanceOf(sets.search, { State: 'Idle' }, { Placeholder: '搜索问题' }); supportSearch.resize(358, supportSearch.height); support.appendChild(supportSearch);
  support.appendChild(await sectionLabel(resource, '常见问题'));
  for (const [titleText, body] of [['为什么扫码后没有积分？', '积分仅在网点确认实际交付后发放。'], ['网点显示已满怎么办？', '返回地图选择 Available 或 Limited 网点。'], ['归还状态一直确认中', '保留凭证，超过 10 分钟可发起申诉。']]) support.appendChild(await noteCard(resource, titleText, body, 'light', 86));
  support.appendChild(await sectionLabel(resource, '提交申诉'));
  support.appendChild(await noteCard(resource, '关联包装 RP-B-240102', '上传交付凭证并描述问题，客服将在 24 小时内处理。', 'green', 96));
  support.appendChild(flexibleSpacer()); support.appendChild(fullButton('发起归还申诉'));

  const screens = [home, map, scan, rewards, profile, ...extraScreens];
  screens.forEach((screen, index) => {
    screen.x = 40 + (index % 5) * 440;
    screen.y = 120 + Math.floor(index / 5) * 930;
  });
  figma.currentPage.selection = screens;
  figma.viewport.scrollAndZoomIntoView(screens);
  return {
    pageId: page.id,
    rootId: root.id,
    screens: screens.map((screen) => ({ name: screen.name, id: screen.id, width: screen.width, height: screen.height })),
    instances: root.findAllWithCriteria({ types: ['INSTANCE'] }).length,
    demoLabels: root.findAllWithCriteria({ types: ['TEXT'] }).filter((node) => node.characters.includes('DEMO')).length,
  };
}

/* ---------- Phase 5: DOM-accurate editable screen masters ---------- */

const BLUEPRINT_TOKEN_MAP = {
  '242,247,251': 'color/bg/paper',
  '255,255,255': 'color/bg/card',
  '231,239,247': 'color/bg/mist',
  '219,229,239': 'color/border/default',
  '17,43,74': 'color/text/primary',
  '91,111,135': 'color/text/secondary',
  '126,143,163': 'color/text/tertiary',
  '18,47,82': 'color/bg/navy',
  '29,66,107': 'color/bg/navy-raised',
  '53,90,128': 'color/border/on-navy',
  '47,116,189': 'color/accent/primary',
  '220,236,249': 'color/accent/soft',
  '145,202,244': 'color/accent/on-navy',
  '247,251,255': 'color/text/on-navy',
  '185,204,224': 'color/text/on-navy-secondary',
  '168,106,18': 'color/status/warning',
  '245,233,207': 'color/status/warning-soft',
  '179,67,46': 'color/status/error',
  '244,222,215': 'color/status/error-soft',
};

function blueprintPaint(resource, color, opacity = 1) {
  if (!color) return null;
  const key = `${Math.round(color.r * 255)},${Math.round(color.g * 255)},${Math.round(color.b * 255)}`;
  const token = BLUEPRINT_TOKEN_MAP[key];
  const alpha = Math.max(0, Math.min(1, (color.a == null ? 1 : color.a) * opacity));
  if (token && alpha >= 0.999) return boundPaint(resource.color(token));
  return { type: 'SOLID', color: { r: color.r, g: color.g, b: color.b }, opacity: alpha };
}

function blueprintFont(font, weight) {
  if (weight >= 700) return font.bold;
  if (weight >= 600) return font.semibold;
  if (weight >= 500) return font.medium;
  return font.regular;
}

function blueprintShadow(value) {
  if (!value) return [];
  const colorMatch = value.match(/rgba?\(([^)]+)\)/);
  const numbers = value.slice(0, colorMatch ? colorMatch.index : value.length).match(/-?\d*\.?\d+/g)?.map(Number) || [];
  if (!colorMatch || numbers.length < 3) return [];
  const parts = colorMatch[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  if (parts.length < 3) return [];
  return [{
    type: 'DROP_SHADOW',
    color: { r: parts[0] / 255, g: parts[1] / 255, b: parts[2] / 255, a: parts[3] == null ? 0.12 : parts[3] },
    offset: { x: numbers[0] || 0, y: numbers[1] || 0 },
    radius: Math.max(0, numbers[2] || 0),
    spread: numbers[3] || 0,
    visible: true,
    blendMode: 'NORMAL',
  }];
}

async function renderBlueprintLayer(parent, layer, resource, imageHashes) {
  const width = Math.max(0.5, layer.width || 0.5);
  const height = Math.max(0.5, layer.height || 0.5);
  let node;

  if (layer.type === 'rect') {
    node = figma.createRectangle();
    node.name = 'Surface';
    const fill = blueprintPaint(resource, layer.fill, layer.opacity == null ? 1 : layer.opacity);
    node.fills = fill ? [fill] : [];
    const stroke = blueprintPaint(resource, layer.border, layer.opacity == null ? 1 : layer.opacity);
    node.strokes = stroke ? [stroke] : [];
    if (stroke) node.strokeWeight = Math.max(0.5, layer.borderWidth || 1);
    node.cornerRadius = Math.max(0, Math.min(layer.radius || 0, Math.min(width, height) / 2));
    const effects = blueprintShadow(layer.shadow);
    if (effects.length) node.effects = effects;
  } else if (layer.type === 'text') {
    node = figma.createText();
    node.name = `Text · ${String(layer.text).slice(0, 28)}`;
    node.fontName = blueprintFont(resource.font, layer.fontWeight || 400);
    node.fontSize = Math.max(1, layer.fontSize || 14);
    node.characters = String(layer.text || '');
    node.textAutoResize = 'NONE';
    node.lineHeight = { unit: 'PIXELS', value: Math.max(layer.fontSize || 14, layer.lineHeight || (layer.fontSize || 14) * 1.2) };
    node.letterSpacing = { unit: 'PIXELS', value: layer.letterSpacing || 0 };
    node.textAlignHorizontal = layer.align === 'center' ? 'CENTER' : layer.align === 'right' || layer.align === 'end' ? 'RIGHT' : 'LEFT';
    const fill = blueprintPaint(resource, layer.color, layer.opacity == null ? 1 : layer.opacity);
    node.fills = [fill || boundPaint(resource.color('color/text/primary'))];
  } else if (layer.type === 'svg') {
    try {
      node = figma.createNodeFromSvg(layer.svg);
      node.name = 'Vector icon / artwork';
      node.opacity = layer.opacity == null ? 1 : layer.opacity;
    } catch (_error) {
      node = figma.createRectangle();
      node.name = 'Vector fallback';
      node.fills = [boundPaint(resource.color('color/text/secondary'))];
      node.opacity = 0.16;
    }
  } else if (layer.type === 'image') {
    node = figma.createRectangle();
    node.name = `Image · ${String(layer.src).split('/').pop()}`;
    node.cornerRadius = Math.max(0, Math.min(layer.radius || 0, Math.min(width, height) / 2));
    let hash = imageHashes.get(layer.src);
    if (!hash && REPACK_BLUEPRINTS.images[layer.src]) {
      hash = figma.createImage(figma.base64Decode(REPACK_BLUEPRINTS.images[layer.src])).hash;
      imageHashes.set(layer.src, hash);
    }
    node.fills = hash ? [{ type: 'IMAGE', imageHash: hash, scaleMode: 'FILL' }] : [boundPaint(resource.color('color/bg/mist'))];
    node.opacity = layer.opacity == null ? 1 : layer.opacity;
  } else {
    return null;
  }

  parent.appendChild(node);
  node.resize(width, height);
  node.x = layer.x || 0;
  node.y = layer.y || 0;
  return node;
}

async function renderBlueprintTreeNode(parent, layer, resource, imageHashes, mutatedNodeIds) {
  const width = Math.max(0.5, layer.width || 0.5);
  const height = Math.max(0.5, layer.height || 0.5);
  // Screen-reader-only DOM helpers are intentionally invisible in the app.
  // Importing them as auto-width Figma text makes words such as "on" appear
  // on the canvas, so omit the entire accessibility-only subtree.
  if (/\bsr-only\b/.test(layer.name || '')) return null;
  if (layer.type === 'text' && width <= 1.5 && height <= 1.5) return null;
  if (layer.type !== 'frame') {
    const node = await renderBlueprintLayer(parent, layer, resource, imageHashes);
    if (node) {
      if (layer.name) node.name = layer.name;
      if (node.type === 'TEXT') {
        const plan = /[\u3400-\u9fff\uf900-\ufaff]/.test(node.characters) ? resource.cjkFont : resource.font;
        node.fontName = blueprintFont(plan, layer.fontWeight || 400);
        const lineHeight = layer.lineHeight || layer.fontSize || 14;
        const hasExplicitLineBreak = node.characters.includes('\n');
        const isFlowingParagraph = !hasExplicitLineBreak && height > lineHeight * 1.45;
        const safeWidth = width + Math.max(12, width * 0.18);

        // DOM text rectangles are glyph-tight, while fixed Figma text boxes
        // reflow against the selected font's metrics. Keeping short labels in
        // a fixed box caused Chinese labels, dates and RE:PACK to wrap one
        // character at a time. Auto-width preserves browser-like inline text;
        // only true flowing paragraphs keep a constrained width.
        if (isFlowingParagraph) {
          node.textAutoResize = 'NONE';
          node.resize(safeWidth, Math.max(height, lineHeight));
          node.textAutoResize = 'HEIGHT';
        } else {
          node.textAutoResize = 'WIDTH_AND_HEIGHT';
        }
      }
      node.locked = false;
      mutatedNodeIds.push(node.id);
    }
    return node;
  }

  const frame = figma.createFrame();
  frame.name = layer.name || 'Group';
  frame.resize(width, height);
  frame.x = layer.x || 0;
  frame.y = layer.y || 0;
  frame.clipsContent = Boolean(layer.clipsContent);
  frame.opacity = layer.opacity == null ? 1 : layer.opacity;
  frame.locked = false;
  const fill = blueprintPaint(resource, layer.fill, 1);
  frame.fills = fill ? [fill] : [];
  const stroke = blueprintPaint(resource, layer.border, 1);
  frame.strokes = stroke ? [stroke] : [];
  if (stroke) frame.strokeWeight = Math.max(0.5, layer.borderWidth || 1);
  frame.cornerRadius = Math.max(0, Math.min(layer.radius || 0, Math.min(width, height) / 2));
  const effects = blueprintShadow(layer.shadow);
  if (effects.length) frame.effects = effects;
  parent.appendChild(frame);
  mutatedNodeIds.push(frame.id);

  const children = [...(layer.children || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  for (const child of children) {
    await renderBlueprintTreeNode(frame, child, resource, imageHashes, mutatedNodeIds);
  }
  return frame;
}

async function renderBlueprintScreen(screen, blueprint, resource, imageHashes, mutatedNodeIds) {
  if (Array.isArray(blueprint.tree)) {
    const tree = [...blueprint.tree].sort((a, b) => (a.order || 0) - (b.order || 0));
    for (const layer of tree) {
      await renderBlueprintTreeNode(screen, layer, resource, imageHashes, mutatedNodeIds);
    }
    return;
  }
  for (const layer of [...(blueprint.layers || [])].sort((a, b) => a.order - b.order)) {
    const node = await renderBlueprintLayer(screen, layer, resource, imageHashes);
    if (node) mutatedNodeIds.push(node.id);
  }
}

async function runPhase5() {
  if (typeof REPACK_BLUEPRINTS === 'undefined' || !REPACK_BLUEPRINTS.screens?.length) {
    throw new Error('缺少最新页面蓝图，请先运行 npm run figma:build。');
  }
  const resource = await getDesignResources();
  const pageResult = await ensurePage('RE:PACK · 1:1 Screens');
  const page = pageResult.page;
  await figma.setCurrentPageAsync(page);
  const previous = page.findOne((node) => node.name === '_REPACK_1TO1_SCREENS');
  if (previous) previous.remove();

  const columns = 5;
  const cellWidth = 450;
  const cellHeight = 950;
  const rows = Math.ceil(REPACK_BLUEPRINTS.screens.length / columns);
  const root = figma.createFrame();
  root.name = '_REPACK_1TO1_SCREENS';
  root.resize(columns * cellWidth + 100, rows * cellHeight + 180);
  root.fills = [boundPaint(resource.color('color/bg/mist'))];
  root.clipsContent = false;
  page.appendChild(root);

  const heading = await variableText('RE:PACK · Current App 1:1', resource.font.bold, 40, resource.color('color/text/primary'));
  heading.x = 50; heading.y = 42; root.appendChild(heading);
  const subtitle = await variableText('47 route masters · 390 × 844 · native editable layers · synced from localhost:3001', resource.font.medium, 13, resource.color('color/text/secondary'));
  subtitle.x = 52; subtitle.y = 94; root.appendChild(subtitle);

  const imageHashes = new Map();
  const masters = [];
  for (let index = 0; index < REPACK_BLUEPRINTS.screens.length; index += 1) {
    const blueprint = REPACK_BLUEPRINTS.screens[index];
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = 50 + column * cellWidth;
    const y = 160 + row * cellHeight;

    const label = await variableText(blueprint.name, resource.font.semibold, 14, resource.color('color/text/primary'));
    label.x = x; label.y = y; root.appendChild(label);
    const route = await variableText(blueprint.route, resource.font.regular, 10, resource.color('color/text/tertiary'));
    route.x = x; route.y = y + 21; root.appendChild(route);

    const screen = figma.createComponent();
    screen.name = `Screen/${blueprint.name.replace(/^\d+\s*·\s*/, '')}`;
    screen.description = `Current RE:PACK route: ${blueprint.route}. Native editable layers generated from the live app.`;
    screen.resize(blueprint.width || 390, blueprint.height || 844);
    screen.x = x; screen.y = y + 46;
    screen.clipsContent = true;
    screen.fills = [boundPaint(resource.color('color/bg/paper'))];
    try { screen.overflowDirection = blueprint.contentHeight > blueprint.height ? 'VERTICAL' : 'NONE'; } catch (_error) {}
    root.appendChild(screen);

    for (const layer of blueprint.layers.sort((a, b) => a.order - b.order)) {
      await renderBlueprintLayer(screen, layer, resource, imageHashes);
    }
    masters.push(screen);
  }

  figma.currentPage.selection = masters;
  figma.viewport.scrollAndZoomIntoView(masters.slice(0, 5));
  return {
    pageId: page.id,
    rootId: root.id,
    screens: masters.length,
    editableLayers: masters.reduce((sum, screen) => sum + screen.findAll().length, 0),
    componentMasters: masters.map((screen) => ({ name: screen.name, id: screen.id })),
  };
}

async function runPhase6() {
  if (typeof REPACK_BLUEPRINTS === 'undefined' || !REPACK_BLUEPRINTS.screens?.length || !REPACK_BLUEPRINTS.screenshots) {
    throw new Error('缺少精确页面截图，请先运行 npm run figma:sync:prepare。');
  }
  const resource = await getDesignResources();
  await figma.loadAllPagesAsync();
  const oldPage = figma.root.children.find((item) => item.name === 'RE:PACK · 1:1 Screens');
  if (oldPage) oldPage.name = 'RE:PACK · Archive · Layer Export';

  const pageResult = await ensurePage('RE:PACK · Clean 1:1');
  const page = pageResult.page;
  await figma.setCurrentPageAsync(page);
  const existing = page.findOne((node) => node.name === '_REPACK_CLEAN_1TO1');
  if (existing) {
    const home = existing.findOne((node) => node.type === 'COMPONENT' && node.name === 'Screen/Home');
    if (home) {
      figma.currentPage.selection = [home];
      figma.viewport.scrollAndZoomIntoView([home]);
    }
    return { pageId: page.id, rootId: existing.id, reused: true };
  }

  const columns = 5;
  const cellWidth = 450;
  const cellHeight = 950;
  const rows = Math.ceil(REPACK_BLUEPRINTS.screens.length / columns);
  const root = figma.createFrame();
  root.name = '_REPACK_CLEAN_1TO1';
  root.resize(columns * cellWidth + 100, rows * cellHeight + 180);
  root.fills = [boundPaint(resource.color('color/bg/mist'))];
  root.clipsContent = false;
  page.appendChild(root);

  const heading = await variableText('RE:PACK · Clean 1:1 Screens', resource.font.bold, 40, resource.color('color/text/primary'));
  heading.x = 50; heading.y = 42; root.appendChild(heading);
  const subtitle = await variableText('Exact visual reference on top · native editable layers underneath · hide the REFERENCE layer to edit', resource.font.medium, 13, resource.color('color/text/secondary'));
  subtitle.x = 52; subtitle.y = 94; root.appendChild(subtitle);

  const assetHashes = new Map();
  const screenshotHashes = new Map();
  const masters = [];
  for (let index = 0; index < REPACK_BLUEPRINTS.screens.length; index += 1) {
    const blueprint = REPACK_BLUEPRINTS.screens[index];
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = 50 + column * cellWidth;
    const y = 160 + row * cellHeight;

    const label = await variableText(blueprint.name, resource.font.semibold, 14, resource.color('color/text/primary'));
    label.x = x; label.y = y; root.appendChild(label);
    const route = await variableText(blueprint.route, resource.font.regular, 10, resource.color('color/text/tertiary'));
    route.x = x; route.y = y + 21; root.appendChild(route);

    const screen = figma.createComponent();
    screen.name = `Screen/${blueprint.name.replace(/^\d+\s*·\s*/, '')}`;
    screen.description = `Clean exact reference for ${blueprint.route}. Hide the REFERENCE layer to edit native text, vector and surface layers underneath.`;
    screen.resize(blueprint.width || 390, blueprint.height || 844);
    screen.x = x; screen.y = y + 46;
    screen.clipsContent = true;
    screen.fills = [boundPaint(resource.color('color/bg/paper'))];
    root.appendChild(screen);

    const editable = figma.createFrame();
    editable.name = 'EDITABLE · Native text, vectors and surfaces';
    editable.resize(blueprint.width || 390, Math.max(blueprint.height || 844, blueprint.contentHeight || 844));
    editable.x = 0; editable.y = 0; editable.fills = []; editable.clipsContent = false;
    screen.appendChild(editable);
    for (const layer of blueprint.layers.sort((a, b) => a.order - b.order)) {
      await renderBlueprintLayer(editable, layer, resource, assetHashes);
    }

    let screenshotHash = screenshotHashes.get(blueprint.name);
    if (!screenshotHash) {
      screenshotHash = figma.createImage(figma.base64Decode(REPACK_BLUEPRINTS.screenshots[blueprint.name])).hash;
      screenshotHashes.set(blueprint.name, screenshotHash);
    }
    const reference = figma.createRectangle();
    reference.name = 'REFERENCE · Exact screenshot · delete or hide to edit';
    reference.resize(blueprint.width || 390, blueprint.height || 844);
    reference.x = 0; reference.y = 0;
    reference.fills = [{ type: 'IMAGE', imageHash: screenshotHash, scaleMode: 'FILL' }];
    // Keep the reference selectable so designers can delete it directly.
    // The editable native layers remain immediately underneath.
    reference.locked = false;
    screen.appendChild(reference);
    const showReference = screen.addComponentProperty('Show exact reference', 'BOOLEAN', true);
    reference.componentPropertyReferences = { visible: showReference };
    masters.push(screen);
  }

  const home = masters.find((screen) => screen.name === 'Screen/Home') || masters[0];
  figma.currentPage.selection = home ? [home] : [];
  if (home) figma.viewport.scrollAndZoomIntoView([home]);
  return {
    pageId: page.id,
    rootId: root.id,
    screens: masters.length,
    selectedScreenId: home?.id || null,
    editableLayers: masters.reduce((sum, screen) => sum + screen.findAll().length, 0),
  };
}

async function runPhase7() {
  await figma.loadAllPagesAsync();
  const page = figma.root.children.find((item) => item.name === 'RE:PACK · Clean 1:1');
  if (!page) throw new Error('请先生成 Clean 1:1 页面。');
  await figma.setCurrentPageAsync(page);
  const root = page.findOne((node) => node.name === '_REPACK_CLEAN_1TO1');
  if (!root) throw new Error('找不到 Clean 1:1 页面根节点。');

  const references = root.findAll((node) => node.name.startsWith('REFERENCE · Exact screenshot'));
  const editableFrames = root.findAll((node) => node.name === 'EDITABLE · Native text, vectors and surfaces');
  const screens = root.findAll((node) => node.type === 'COMPONENT' && node.name.startsWith('Screen/'));
  references.forEach((node) => {
    node.locked = false;
    node.name = 'REFERENCE · Exact screenshot · delete or hide to edit';
  });
  editableFrames.forEach((node) => { node.locked = false; });
  screens.forEach((node) => { node.locked = false; });
  root.locked = false;

  const home = screens.find((node) => node.name === 'Screen/Home') || screens[0];
  figma.currentPage.selection = home ? [home] : [];
  if (home) figma.viewport.scrollAndZoomIntoView([home]);
  return {
    pageId: page.id,
    rootId: root.id,
    unlockedReferences: references.length,
    editableScreens: screens.length,
    selectedScreenId: home?.id || null,
  };
}

async function runPhase8() {
  await figma.loadAllPagesAsync();
  const page = figma.root.children.find((item) => item.name === 'RE:PACK · Clean 1:1');
  if (!page) throw new Error('请先生成 Clean 1:1 页面。');
  await figma.setCurrentPageAsync(page);
  const root = page.findOne((node) => node.name === '_REPACK_CLEAN_1TO1' || node.name === '_REPACK_EDITABLE_ONLY' || node.name === '_REPACK_FULLY_EDITABLE');
  if (!root) throw new Error('找不到 Clean 1:1 页面根节点。');

  const references = root.findAll((node) => node.name.startsWith('REFERENCE · Exact screenshot'));
  const removedReferenceIds = references.map((node) => node.id);
  references.forEach((node) => node.remove());
  root.name = '_REPACK_EDITABLE_ONLY';

  const screens = root.findAll((node) => node.type === 'COMPONENT' && node.name.startsWith('Screen/'));
  const mutatedNodeIds = [root.id];
  const propertyCleanupErrors = [];
  screens.forEach((screen) => {
    for (const propertyName of Object.keys(screen.componentPropertyDefinitions)) {
      if (propertyName.startsWith('Show exact reference')) {
        try {
          screen.deleteComponentProperty(propertyName);
        } catch (error) {
          propertyCleanupErrors.push({ screen: screen.name, propertyName, error: error instanceof Error ? error.message : String(error) });
        }
      }
    }
    screen.description = `Fully editable native screen for ${screen.name.replace('Screen/', '')}. Text, vectors, surfaces and source image assets can be selected, edited or removed directly.`;
    screen.locked = false;
    mutatedNodeIds.push(screen.id);
  });

  const subtitle = root.findOne((node) => node.type === 'TEXT' && node.characters.startsWith('Exact visual reference on top'));
  if (subtitle) {
    const segments = subtitle.getStyledTextSegments(['fontName']);
    const fonts = [];
    for (const segment of segments) {
      if (!fonts.some((font) => font.family === segment.fontName.family && font.style === segment.fontName.style)) {
        fonts.push(segment.fontName);
      }
    }
    await Promise.all(fonts.map((font) => figma.loadFontAsync(font)));
    subtitle.characters = 'Fully editable native screens · text, vectors, surfaces and source image assets · no screenshot overlays';
    mutatedNodeIds.push(subtitle.id);
  }

  const home = screens.find((node) => node.name === 'Screen/Home') || screens[0];
  figma.currentPage.selection = home ? [home] : [];
  if (home) figma.viewport.scrollAndZoomIntoView([home]);
  return {
    pageId: page.id,
    rootId: root.id,
    removedReferenceIds,
    mutatedNodeIds,
    removedReferences: removedReferenceIds.length,
    editableScreens: screens.length,
    propertyCleanupErrors,
    selectedScreenId: home?.id || null,
  };
}

async function runPhase9() {
  await figma.loadAllPagesAsync();
  const page = figma.root.children.find((item) => item.name === 'RE:PACK · Clean 1:1');
  if (!page) throw new Error('请先生成 Clean 1:1 页面。');
  await figma.setCurrentPageAsync(page);
  const root = page.findOne((node) => node.name === '_REPACK_EDITABLE_ONLY' || node.name === '_REPACK_FULLY_EDITABLE' || node.name === '_REPACK_CLEAN_1TO1');
  if (!root) throw new Error('找不到可编辑页面根节点。');

  const mutatedNodeIds = [root.id];
  const allNodes = [root, ...root.findAll()];
  let unlockedLayers = 0;
  for (const node of allNodes) {
    if ('locked' in node && node.locked) {
      node.locked = false;
      unlockedLayers += 1;
      mutatedNodeIds.push(node.id);
    }
  }

  const instances = root.findAllWithCriteria({ types: ['INSTANCE'] });
  const topLevelInstances = instances.filter((instance) => {
    let parent = instance.parent;
    while (parent && parent !== root) {
      if (parent.type === 'INSTANCE') return false;
      parent = parent.parent;
    }
    return true;
  });
  const detachedFrameIds = [];
  for (const instance of topLevelInstances) {
    const frame = instance.detachInstance();
    frame.name = `${frame.name} · Editable`;
    frame.locked = false;
    detachedFrameIds.push(frame.id);
    mutatedNodeIds.push(frame.id);
  }

  const screens = root.findAll((node) => node.type === 'COMPONENT' && node.name.startsWith('Screen/'));
  let removedEmbeddedReferences = 0;
  let clearedScreenImageFills = 0;
  for (const screen of screens) {
    screen.locked = false;
    screen.description = `Fully editable RE:PACK screen. Native text remains editable; vectors and surfaces can be restyled; raster assets can be replaced, cropped or resized.`;

    // A screenshot must never live on the component master itself. If it does,
    // deleting native children appears to do nothing because the screenshot is
    // still visible as the component fill underneath.
    if (screen.fills !== figma.mixed && screen.fills.some((fill) => fill.type === 'IMAGE')) {
      const nativeFills = screen.fills.filter((fill) => fill.type !== 'IMAGE');
      screen.fills = nativeFills.length ? nativeFills : [solid('#F7FAFC')];
      clearedScreenImageFills += 1;
    }

    // Remove any old full-screen reference layer left by an earlier plugin
    // build, even if that layer was renamed or its component property was lost.
    const staleReferences = screen.findAll((node) => {
      if (!('fills' in node) || node.fills === figma.mixed) return false;
      if (!node.fills.some((fill) => fill.type === 'IMAGE')) return false;
      if (node.name.startsWith('Image ·')) return false;
      const fillsScreen = node.width >= screen.width * 0.9 && node.height >= screen.height * 0.9;
      return node.name.startsWith('REFERENCE · Exact screenshot') || fillsScreen;
    });
    for (const reference of staleReferences) {
      reference.remove();
      removedEmbeddedReferences += 1;
    }
    mutatedNodeIds.push(screen.id);
  }

  const textNodes = root.findAllWithCriteria({ types: ['TEXT'] });
  const imageLayers = root.findAll((node) => 'fills' in node && node.fills !== figma.mixed && node.fills.some((fill) => fill.type === 'IMAGE'));
  const remainingInstances = root.findAllWithCriteria({ types: ['INSTANCE'] });
  const lockedAfter = [root, ...root.findAll()].filter((node) => 'locked' in node && node.locked);
  root.name = '_REPACK_FULLY_EDITABLE';

  const home = screens.find((node) => node.name === 'Screen/Home') || screens[0];
  figma.currentPage.selection = home ? [home] : [];
  if (home) figma.viewport.scrollAndZoomIntoView([home]);
  if (home) {
    figma.notify(`全可编辑完成：${screens.length} 个页面；Home ${Math.round(home.width)}×${Math.round(home.height)}；清除 ${clearedScreenImageFills + removedEmbeddedReferences} 个整页截图层`);
  }
  return {
    pageId: page.id,
    rootId: root.id,
    mutatedNodeIds: [...new Set(mutatedNodeIds)],
    screens: screens.length,
    editableTextNodes: textNodes.length,
    replaceableImageLayers: imageLayers.length,
    detachedInstances: detachedFrameIds.length,
    detachedFrameIds,
    remainingInstances: remainingInstances.length,
    lockedLayersRemaining: lockedAfter.length,
    unlockedLayers,
    clearedScreenImageFills,
    removedEmbeddedReferences,
    selectedScreen: home ? { type: home.type, name: home.name, width: home.width, height: home.height } : null,
    selectedScreenId: home?.id || null,
  };
}

async function runPhase10() {
  if (typeof REPACK_BLUEPRINTS === 'undefined' || REPACK_BLUEPRINTS.version < 3 || !REPACK_BLUEPRINTS.screens?.length) {
    throw new Error('缺少结构化页面蓝图，请先重新运行 npm run figma:sync:prepare 与 npm run figma:build。');
  }
  const resource = await getDesignResources();
  const pageResult = await ensurePage('RE:PACK · Structured 1:1');
  const page = pageResult.page;
  await figma.setCurrentPageAsync(page);

  const previous = page.findOne((node) => node.name === '_REPACK_STRUCTURED_HOME_V3');
  if (previous) {
    previous.visible = false;
    previous.name = `_ARCHIVE_REPACK_STRUCTURED_HOME_V3_${Date.now()}`;
  }

  const root = figma.createFrame();
  root.name = '_REPACK_STRUCTURED_HOME_V3';
  root.resize(620, 1120);
  root.fills = [boundPaint(resource.color('color/bg/mist'))];
  root.clipsContent = false;
  root.locked = false;
  page.appendChild(root);

  const heading = await variableText('RE:PACK · Structured Editable Home', resource.font.bold, 32, resource.color('color/text/primary'));
  heading.x = 50; heading.y = 38; root.appendChild(heading);
  const subtitle = await variableText('Native text + semantic frames · no screenshot layer · 390 × 844', resource.font.medium, 12, resource.color('color/text/secondary'));
  subtitle.x = 52; subtitle.y = 83; root.appendChild(subtitle);

  const blueprint = REPACK_BLUEPRINTS.screens.find((screen) => screen.name === '02 · Home');
  if (!blueprint) throw new Error('找不到首页蓝图。');
  const screen = figma.createComponent();
  screen.name = 'Screen/Home · Structured';
  screen.description = 'RE:PACK 首页结构化组件。文字为原生 Text，页面按 DOM 语义嵌套为可编辑 Frame；不含整页截图覆盖层。';
  screen.resize(blueprint.width || 390, blueprint.height || 844);
  screen.x = 50; screen.y = 130;
  screen.clipsContent = true;
  screen.fills = [boundPaint(resource.color('color/bg/paper'))];
  screen.locked = false;
  root.appendChild(screen);

  const imageHashes = new Map();
  const mutatedNodeIds = [root.id, heading.id, subtitle.id, screen.id];
  await renderBlueprintScreen(screen, blueprint, resource, imageHashes, mutatedNodeIds);

  const textNodes = screen.findAllWithCriteria({ types: ['TEXT'] });
  const frames = screen.findAllWithCriteria({ types: ['FRAME'] });
  const imageLayers = screen.findAll((node) => 'fills' in node && node.fills !== figma.mixed && node.fills.some((fill) => fill.type === 'IMAGE'));
  const screenshotLayers = screen.findAll((node) => node.name.startsWith('REFERENCE ·') || node.name.includes('screenshot'));
  const cjkText = textNodes.filter((node) => /[\u3400-\u9fff\uf900-\ufaff]/.test(node.characters));
  figma.currentPage.selection = [screen];
  figma.viewport.scrollAndZoomIntoView([screen]);
  figma.notify(`结构化首页完成：${textNodes.length} 个文字层，${frames.length} 个语义 Frame，截图覆盖 ${screenshotLayers.length}`);
  return {
    pageId: page.id,
    rootId: root.id,
    screenId: screen.id,
    mutatedNodeIds: [...new Set(mutatedNodeIds)],
    textNodes: textNodes.length,
    cjkTextNodes: cjkText.length,
    semanticFrames: frames.length,
    replaceableImages: imageLayers.length,
    screenshotLayers: screenshotLayers.length,
    size: { width: screen.width, height: screen.height },
  };
}

async function runPhase11() {
  if (typeof REPACK_BLUEPRINTS === 'undefined' || REPACK_BLUEPRINTS.version < 3 || !REPACK_BLUEPRINTS.screens?.length) {
    throw new Error('缺少结构化页面蓝图，请先重新运行 npm run figma:sync:prepare 与 npm run figma:build。');
  }
  const resource = await getDesignResources();
  const pageResult = await ensurePage('RE:PACK · Structured 1:1');
  const page = pageResult.page;
  await figma.setCurrentPageAsync(page);
  // /demo is an internal 2,570px developer console rather than a consumer
  // screen. Keeping it out prevents the handoff file from becoming noisy and
  // avoids one debug route blocking the 46 product screens.
  const productBlueprints = REPACK_BLUEPRINTS.screens.filter((screen) => screen.route !== '/demo' && screen.route !== '/impact/method');
  figma.notify(`开始生成 ${productBlueprints.length} 个结构化可编辑页面…`, { timeout: 3000 });

  // This page is generated output. Remove earlier generated roots so stale
  // screenshots or duplicate masters cannot sit underneath the new set.
  for (const node of [...page.children]) {
    if (node.name.startsWith('_REPACK_STRUCTURED') || node.name.startsWith('_ARCHIVE_REPACK_STRUCTURED')) node.remove();
  }

  const columns = 5;
  const cellWidth = 450;
  const cellHeight = 950;
  const rows = Math.ceil(productBlueprints.length / columns);
  const root = figma.createFrame();
  root.name = '_REPACK_STRUCTURED_ALL_V3';
  root.resize(columns * cellWidth + 100, rows * cellHeight + 180);
  root.fills = [boundPaint(resource.color('color/bg/mist'))];
  root.clipsContent = false;
  root.locked = false;
  page.appendChild(root);

  const heading = await variableText('RE:PACK · Structured Editable App', resource.font.bold, 40, resource.color('color/text/primary'));
  heading.x = 50; heading.y = 42; root.appendChild(heading);
  const subtitle = await variableText(`${productBlueprints.length} consumer route masters · semantic nested frames · native editable text · no screenshot overlays`, resource.font.medium, 13, resource.color('color/text/secondary'));
  subtitle.x = 52; subtitle.y = 94; root.appendChild(subtitle);

  const imageHashes = new Map();
  const masters = [];
  let editableTextNodes = 0;
  let semanticFrames = 0;
  let replaceableImages = 0;
  const skippedScreens = [];
  for (let index = 0; index < productBlueprints.length; index += 1) {
    const blueprint = productBlueprints[index];
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = 50 + column * cellWidth;
    const y = 160 + row * cellHeight;

    const label = await variableText(blueprint.name, resource.font.semibold, 14, resource.color('color/text/primary'));
    label.x = x; label.y = y; root.appendChild(label);
    const route = await variableText(blueprint.route, resource.font.regular, 10, resource.color('color/text/tertiary'));
    route.x = x; route.y = y + 21; root.appendChild(route);

    const screen = figma.createComponent();
    const screenName = blueprint.name.replace(/^\d+\s*·\s*/, '');
    screen.name = `Screen/${screenName} · Structured`;
    screen.description = `RE:PACK ${screenName}。原生可编辑文字、矢量与语义 Frame；不含整页截图覆盖层。`;
    screen.resize(blueprint.width || 390, blueprint.height || 844);
    screen.x = x; screen.y = y + 46;
    screen.clipsContent = true;
    screen.fills = [boundPaint(resource.color('color/bg/paper'))];
    screen.locked = false;
    root.appendChild(screen);

    const mutatedNodeIds = [screen.id];
    try {
      await renderBlueprintScreen(screen, blueprint, resource, imageHashes, mutatedNodeIds);
    } catch (error) {
      skippedScreens.push({ name: blueprint.name, error: error instanceof Error ? error.message : String(error) });
      screen.remove();
      label.remove();
      route.remove();
      continue;
    }
    const textNodes = screen.findAllWithCriteria({ types: ['TEXT'] });
    const frames = screen.findAllWithCriteria({ types: ['FRAME'] });
    const images = screen.findAll((node) => 'fills' in node && node.fills !== figma.mixed && node.fills.some((fill) => fill.type === 'IMAGE'));
    editableTextNodes += textNodes.length;
    semanticFrames += frames.length;
    replaceableImages += images.length;
    masters.push(screen);
  }

  const home = masters.find((screen) => screen.name === 'Screen/Home · Structured') || masters[0];
  figma.currentPage.selection = home ? [home] : [];
  if (home) figma.viewport.scrollAndZoomIntoView([home]);
  figma.notify(`结构化 App 完成：${masters.length} 页，${editableTextNodes} 个可编辑文字层，0 个截图覆盖层`);
  return {
    pageId: page.id,
    rootId: root.id,
    screens: masters.length,
    editableTextNodes,
    semanticFrames,
    replaceableImages,
    screenshotLayers: 0,
    skippedScreens,
    selectedScreenId: home?.id || null,
  };
}

async function runPhase12() {
  if (typeof REPACK_BLUEPRINTS === 'undefined' || REPACK_BLUEPRINTS.version < 3 || !REPACK_BLUEPRINTS.screens?.length) {
    throw new Error('缺少结构化页面蓝图。');
  }
  const resource = await getDesignResources();
  await figma.loadAllPagesAsync();
  const page = figma.root.children.find((item) => item.name === 'RE:PACK · Structured 1:1' || item.name === 'RE:PACK · EDITABLE APP');
  if (!page) throw new Error('找不到结构化 App 页面。');
  await figma.setCurrentPageAsync(page);

  const productBlueprints = REPACK_BLUEPRINTS.screens.filter((screen) => screen.route !== '/demo');
  const columns = 5;
  const cellWidth = 450;
  const cellHeight = 950;
  const rows = Math.ceil(productBlueprints.length / columns);
  const oldRoot = page.findOne((node) => node.name === '_REPACK_STRUCTURED_ALL_V3');
  let root = page.findOne((node) => node.name === '_REPACK_EDITABLE_APP_FRAMES_WIP' || node.name === '_REPACK_EDITABLE_APP_FRAMES');
  if (!root) {
    root = figma.createFrame();
    root.name = '_REPACK_EDITABLE_APP_FRAMES_WIP';
    root.resize(columns * cellWidth + 100, rows * cellHeight + 180);
    root.x = (oldRoot?.x || 0) + columns * cellWidth + 220;
    root.y = oldRoot?.y || 0;
    root.fills = [boundPaint(resource.color('color/bg/mist'))];
    root.clipsContent = false;
    root.locked = false;
    root.setPluginData('nextIndex', '0');
    root.setPluginData('skippedScreens', '[]');
    page.appendChild(root);

    const heading = await variableText('RE:PACK · Free-edit App Frames', resource.font.bold, 40, resource.color('color/text/primary'));
    heading.x = 50; heading.y = 42; root.appendChild(heading);
    const subtitle = await variableText(`${productBlueprints.length} consumer screens · direct-edit Frames · native editable text · no component instances · no screenshot overlays`, resource.font.medium, 13, resource.color('color/text/secondary'));
    subtitle.x = 52; subtitle.y = 94; root.appendChild(subtitle);
  }

  const imageHashes = new Map();
  const editableScreens = [];
  const skippedScreens = JSON.parse(root.getPluginData('skippedScreens') || '[]');
  const startIndex = Math.max(0, Math.min(productBlueprints.length, Number(root.getPluginData('nextIndex') || 0)));
  const endIndex = Math.min(productBlueprints.length, startIndex + 1);
  figma.notify(`生成自由编辑页 ${startIndex + 1}/${productBlueprints.length}：${productBlueprints[startIndex]?.name || '完成'}`, { timeout: 2500 });
  for (let index = startIndex; index < endIndex; index += 1) {
    const blueprint = productBlueprints[index];
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = 50 + column * cellWidth;
    const y = 160 + row * cellHeight;

    const label = await variableText(blueprint.name, resource.font.semibold, 14, resource.color('color/text/primary'));
    label.x = x; label.y = y; root.appendChild(label);
    const route = await variableText(blueprint.route, resource.font.regular, 10, resource.color('color/text/tertiary'));
    route.x = x; route.y = y + 21; root.appendChild(route);

    const screen = figma.createFrame();
    const screenName = blueprint.name.replace(/^\d+\s*·\s*/, '');
    screen.name = `Screen/${screenName} · Editable Frame`;
    screen.resize(blueprint.width || 390, blueprint.height || 844);
    screen.x = x; screen.y = y + 46;
    screen.clipsContent = true;
    screen.fills = [boundPaint(resource.color('color/bg/paper'))];
    screen.locked = false;
    root.appendChild(screen);
    try {
      await renderBlueprintScreen(screen, blueprint, resource, imageHashes, [screen.id]);
      editableScreens.push(screen);
    } catch (error) {
      skippedScreens.push({ name: blueprint.name, error: error instanceof Error ? error.message : String(error) });
      screen.remove();
      label.remove();
      route.remove();
    }
  }
  root.setPluginData('nextIndex', String(endIndex));
  root.setPluginData('skippedScreens', JSON.stringify(skippedScreens));

  const batchSelection = editableScreens[editableScreens.length - 1] || root;
  figma.currentPage.selection = [batchSelection];
  figma.viewport.scrollAndZoomIntoView([batchSelection]);

  if (endIndex < productBlueprints.length) {
    figma.notify(`自由编辑版进度：${endIndex}/${productBlueprints.length} 页。再次运行同一命令继续下一批。`);
    return {
      pageId: page.id,
      rootId: root.id,
      complete: false,
      progress: endIndex,
      total: productBlueprints.length,
      batchScreens: editableScreens.length,
      skippedScreens,
    };
  }

  if (oldRoot && oldRoot !== root) {
    const targetX = oldRoot.x;
    const targetY = oldRoot.y;
    oldRoot.remove();
    root.x = targetX;
    root.y = targetY;
  }
  root.name = '_REPACK_EDITABLE_APP_FRAMES';
  page.name = 'RE:PACK · EDITABLE APP';

  // Older generated outputs remain available for reference, but their names
  // clearly indicate that designers should not edit them.
  const archiveNames = new Set([
    'RE:PACK · Archive · Layer Export',
    'RE:PACK · Clean 1:1',
    'RE:PACK · 1:1 Screens',
  ]);
  for (const candidate of figma.root.children) {
    if (archiveNames.has(candidate.name)) candidate.name = `ARCHIVE · ${candidate.name}`;
  }

  const home = root.findOne((node) => node.type === 'FRAME' && node.name === 'Screen/Home · Editable Frame');
  figma.currentPage.selection = home ? [home] : [root];
  figma.viewport.scrollAndZoomIntoView(home ? [home] : [root]);

  const instances = root.findAllWithCriteria({ types: ['INSTANCE'] });
  const components = root.findAllWithCriteria({ types: ['COMPONENT'] });
  const textNodes = root.findAllWithCriteria({ types: ['TEXT'] });
  const screenshotLayers = root.findAll((node) => node.name.startsWith('REFERENCE ·') || node.name.toLowerCase().includes('screenshot'));
  figma.notify(`自由编辑版完成：${editableScreens.length} 个页面 Frame，${textNodes.length} 个可编辑文字层，组件实例 ${instances.length}，截图覆盖 ${screenshotLayers.length}`);
  return {
    pageId: page.id,
    rootId: root.id,
    complete: true,
    editableScreens: root.findAll((node) => node.type === 'FRAME' && node.name.startsWith('Screen/') && node.name.endsWith(' · Editable Frame')).length,
    textNodes: textNodes.length,
    instancesRemaining: instances.length,
    componentsRemaining: components.length,
    screenshotLayers: screenshotLayers.length,
    skippedScreens,
    selectedScreenId: home?.id || null,
  };
}

async function runSync() {
  const phase1 = await runPhase1();
  const phase2 = await runPhase2();
  const phase3 = await runPhase3();
  const phase5 = await runPhase5();
  return { phase1, phase2, phase3, phase5 };
}

async function focusBlueprintScreen(screenName) {
  await figma.loadAllPagesAsync();
  const preferredPages = ['RE:PACK · Structured 1:1', 'RE:PACK · Clean 1:1', 'RE:PACK · 1:1 Screens'];
  const page = preferredPages.map((name) => figma.root.children.find((item) => item.name === name)).find(Boolean);
  if (!page) throw new Error('请先运行 1:1 页面同步。');
  await figma.setCurrentPageAsync(page);
  const names = [`Screen/${screenName} · Structured`, `Screen/${screenName}`];
  const screen = page.findOne((node) => node.type === 'COMPONENT' && names.includes(node.name));
  if (!screen) throw new Error(`找不到页面组件：${screenName}`);
  figma.currentPage.selection = [screen];
  figma.viewport.scrollAndZoomIntoView([screen]);
  return { pageId: page.id, screenId: screen.id, layers: screen.findAll().length };
}

async function focusStructuredLogo() {
  await figma.loadAllPagesAsync();
  const page = figma.root.children.find((item) => item.name === 'RE:PACK · Structured 1:1');
  if (!page) throw new Error('找不到结构化页面。');
  await figma.setCurrentPageAsync(page);
  const activeRoot = page.findOne((node) => node.name === '_REPACK_STRUCTURED_HOME_V3');
  const screen = activeRoot?.findOne((node) => node.type === 'COMPONENT' && node.name === 'Screen/Home · Structured');
  if (!screen) throw new Error('找不到结构化首页。');
  const logo = screen.findOne((node) => node.type === 'TEXT' && node.characters === 'RE:PACK');
  if (!logo) throw new Error('找不到 RE:PACK 文字层。');
  figma.currentPage.selection = [logo];
  figma.viewport.scrollAndZoomIntoView([logo]);
  figma.notify(`RE:PACK：${Math.round(logo.width)}×${Math.round(logo.height)}；${logo.textAutoResize}；${logo.fontName.family} ${logo.fontName.style}`);
  return { pageId: page.id, screenId: screen.id, logoId: logo.id, width: logo.width, height: logo.height, characters: logo.characters, textAutoResize: logo.textAutoResize, fontName: logo.fontName };
}

async function inspect() {
  const [collections, variables, textStyles, effectStyles] = await Promise.all([
    figma.variables.getLocalVariableCollectionsAsync(),
    figma.variables.getLocalVariablesAsync(),
    figma.getLocalTextStylesAsync(),
    figma.getLocalEffectStylesAsync(),
  ]);
  const ours = collections.filter((item) => item.name.startsWith(NS));
  const ourCollectionIds = new Set(ours.map((item) => item.id));
  const ourVariables = variables.filter((variable) => ourCollectionIds.has(variable.variableCollectionId));
  const variableIds = new Set(variables.map((variable) => variable.id));
  const brokenAliases = [];
  for (const variable of ourVariables) {
    for (const value of Object.values(variable.valuesByMode)) {
      if (value && typeof value === 'object' && value.type === 'VARIABLE_ALIAS' && !variableIds.has(value.id)) {
        brokenAliases.push(variable.name);
      }
    }
  }
  return {
    audit: {
      allScopes: ourVariables.filter((variable) => variable.scopes.includes('ALL_SCOPES')).map((variable) => variable.name),
      missingWebSyntax: ourVariables.filter((variable) => !variable.codeSyntax.WEB).map((variable) => variable.name),
      brokenAliases,
    },
    collections: ours.map((item) => ({
      name: item.name,
      modes: item.modes.map((mode) => mode.name),
      variables: variables.filter((variable) => variable.variableCollectionId === item.id).length,
    })),
    textStyles: textStyles.filter((item) => item.name.startsWith(NS)).map((item) => item.name),
    effectStyles: effectStyles.filter((item) => item.name.startsWith(NS)).map((item) => item.name),
  };
}

figma.ui.onmessage = async (message) => {
  try {
    let data;
    let title;
    if (message.type === 'phase1') {
      data = await runPhase1();
      title = 'Phase 1 完成';
    } else if (message.type === 'phase2') {
      data = await runPhase2();
      title = 'Phase 2 完成';
    } else if (message.type === 'phase3') {
      data = await runPhase3();
      title = 'Phase 3 完成';
      figma.notify('RE:PACK 可编辑组件已生成');
      figma.closePlugin();
      return;
    } else if (message.type === 'phase4') {
      data = await runPhase4();
      title = 'Phase 4 完成';
    } else if (message.type === 'phase5') {
      data = await runPhase5();
      title = '1:1 页面生成完成';
    } else if (message.type === 'phase6') {
      data = await runPhase6();
      title = 'Clean 1:1 页面生成完成';
    } else if (message.type === 'phase7') {
      data = await runPhase7();
      title = '精准参考层已解锁';
    } else if (message.type === 'phase8') {
      data = await runPhase8();
      title = '截图覆盖层已删除';
    } else if (message.type === 'phase9') {
      data = await runPhase9();
      title = '全部原生图层已设为可编辑';
    } else if (message.type === 'phase10') {
      data = await runPhase10();
      title = '结构化可编辑首页已生成';
    } else if (message.type === 'phase11') {
      data = await runPhase11();
      title = '结构化可编辑 App 已生成';
    } else if (message.type === 'phase12') {
      data = await runPhase12();
      title = '自由编辑 Frame 版已生成';
    } else if (message.type === 'sync') {
      data = await runSync();
      title = '完整同步完成';
    } else if (message.type === 'inspect') {
      data = await runPhase3();
      title = 'Phase 3 完成';
    } else {
      data = await inspect();
      title = '检查完成';
    }
    figma.ui.postMessage({ ok: true, title, data });
  } catch (error) {
    figma.ui.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};

if (DIRECT_COMMAND === 'phase1' || DIRECT_COMMAND === 'phase2' || DIRECT_COMMAND === 'phase3' || DIRECT_COMMAND === 'phase4' || DIRECT_COMMAND === 'phase5' || DIRECT_COMMAND === 'phase6' || DIRECT_COMMAND === 'phase7' || DIRECT_COMMAND === 'phase8' || DIRECT_COMMAND === 'phase9' || DIRECT_COMMAND === 'phase10' || DIRECT_COMMAND === 'phase11' || DIRECT_COMMAND === 'phase12' || DIRECT_COMMAND === 'sync' || DIRECT_COMMAND === 'focus-home' || DIRECT_COMMAND === 'focus-logo' || DIRECT_COMMAND === 'focus-map' || DIRECT_COMMAND === 'focus-scan' || DIRECT_COMMAND === 'focus-deposit' || DIRECT_COMMAND === 'focus-profile' || DIRECT_COMMAND === 'audit') {
  (async () => {
    try {
      if (DIRECT_COMMAND === 'phase1') await runPhase1();
      if (DIRECT_COMMAND === 'phase2') await runPhase2();
      if (DIRECT_COMMAND === 'phase3') await runPhase3();
      if (DIRECT_COMMAND === 'phase4') await runPhase4();
      if (DIRECT_COMMAND === 'phase5') await runPhase5();
      if (DIRECT_COMMAND === 'phase6') await runPhase6();
      if (DIRECT_COMMAND === 'phase7') await runPhase7();
      if (DIRECT_COMMAND === 'phase8') await runPhase8();
      if (DIRECT_COMMAND === 'phase9') await runPhase9();
      if (DIRECT_COMMAND === 'phase10') await runPhase10();
      // Existing development-menu entry is kept as the reliable migration
      // trigger for files that have not reloaded the latest manifest yet.
      if (DIRECT_COMMAND === 'phase11') {
        const editablePage = figma.root.children.find((item) => item.name === 'RE:PACK · Structured 1:1' || item.name === 'RE:PACK · EDITABLE APP');
        const generatedRoot = editablePage?.findOne((node) => node.name === '_REPACK_STRUCTURED_ALL_V3' || node.name === '_REPACK_EDITABLE_APP_FRAMES');
        if (generatedRoot) await runPhase12();
        else await runPhase11();
      }
      if (DIRECT_COMMAND === 'phase12') await runPhase12();
      if (DIRECT_COMMAND === 'sync') await runSync();
      if (DIRECT_COMMAND === 'focus-home') await focusBlueprintScreen('Home');
      if (DIRECT_COMMAND === 'focus-logo') await focusStructuredLogo();
      if (DIRECT_COMMAND === 'focus-map') await focusBlueprintScreen('Map');
      if (DIRECT_COMMAND === 'focus-scan') await focusBlueprintScreen('Scan');
      if (DIRECT_COMMAND === 'focus-deposit') await focusBlueprintScreen('Deposit Management');
      if (DIRECT_COMMAND === 'focus-profile') await focusBlueprintScreen('Profile');
      if (DIRECT_COMMAND === 'audit') await inspect();
      figma.closePlugin(`${DIRECT_COMMAND} 完成`);
    } catch (error) {
      figma.closePluginWithFailure(error instanceof Error ? error.message : String(error));
    }
  })();
}
