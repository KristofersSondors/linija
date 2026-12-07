(() => {
  if (window.__linijaInitialized) {
    window.__linijaToggle();
    return;
  }
  window.__linijaInitialized = true;

  let active = false;
  let hoveredEl = null;
  let pinnedEl = null;
  let paletteOpen = false;
  let hostEl = null;
  let shadow = null;
  let toastTimer = null;

  // Color helpers
  function parseRgb(str) {
    if (!str || str === 'transparent' || str === 'rgba(0, 0, 0, 0)') return null;
    const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
    if (!m) return null;
    const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
    if (a === 0) return null;
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a };
  }

  function rgbToHex(rgb) {
    if (!rgb) return null;
    const toHex = (n) => n.toString(16).padStart(2, '0');
    const base = `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase();
    if (rgb.a < 1) {
      return `${base}${toHex(Math.round(rgb.a * 255)).toUpperCase()}`;
    }
    return base;
  }

  function getSelectorLabel(el) {
    if (!el || !el.tagName) return '';
    let label = el.tagName.toLowerCase();
    if (el.id) label += `#${el.id}`;
    else if (el.className && typeof el.className === 'string') {
      const cls = el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2);
      if (cls.length) label += `.${cls.join('.')}`;
    }
    return label.length > 36 ? label.slice(0, 35) + '…' : label;
  }

  function px(val) {
    const n = parseFloat(val);
    return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
  }

  function formatBox(t, r, b, l) {
    if (t === r && r === b && b === l) return `${t}px`;
    if (t === b && r === l) return `${t}px ${r}px`;
    return `${t}px ${r}px ${b}px ${l}px`;
  }

  function copyText(text, label) {
    navigator.clipboard.writeText(text).then(() => {
      showToast(`Copied ${label || text}`);
    }).catch(() => {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(`Copied ${label || text}`);
    });
  }

  function buildShadowUI() {
    hostEl = document.createElement('div');
    hostEl.id = 'linija-shadow-host';
    hostEl.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    shadow = hostEl.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }

        .overlay-layer { position: fixed; inset: 0; pointer-events: none; }

        .margin-box { position: fixed; background: rgba(245, 158, 11, 0.16); border: 1px dashed rgba(245, 158, 11, 0.7); display: none; }
        .hover-box { position: fixed; border: 1.5px solid #2563eb; background: rgba(37, 99, 235, 0.08); display: none; }
        .padding-box { position: fixed; border: 1px dashed rgba(34, 197, 94, 0.75); background: rgba(34, 197, 94, 0.08); display: none; }
        .pinned-box { position: fixed; border: 2px solid #7c3aed; background: rgba(124, 58, 237, 0.06); display: none; }

        .dim-pill {
          position: fixed;
          background: #09090b;
          color: #ffffff;
          font-size: 11px;
          font-weight: 600;
          padding: 3px 8px;
          border-radius: 5px;
          white-space: nowrap;
          box-shadow: 0 4px 12px rgba(0,0,0,0.35);
          display: none;
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        }

        .ruler-svg { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; }

        /* Top-right status toolbar */
        .toolbar {
          position: fixed;
          top: 14px;
          right: 14px;
          pointer-events: auto;
          display: flex;
          align-items: center;
          gap: 6px;
          background: #09090b;
          color: #ffffff;
          border: 1px solid #27272f;
          border-radius: 10px;
          padding: 6px 8px;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
          font-size: 12px;
        }
        .tb-brand { display: flex; align-items: center; gap: 6px; font-weight: 700; padding: 0 6px; letter-spacing: -0.01em; }
        .tb-dot { width: 7px; height: 7px; border-radius: 50%; background: #2563eb; }
        .tb-btn {
          background: #1c1c22; color: #e4e4e7; border: 1px solid #2e2e38;
          border-radius: 6px; padding: 4px 9px; font-size: 11.5px; font-weight: 600;
          cursor: pointer; transition: background 0.12s;
        }
        .tb-btn:hover { background: #2a2a34; color: #ffffff; }
        .tb-btn.active { background: #2563eb; border-color: #2563eb; color: #ffffff; }
        .tb-btn.danger:hover { background: #dc2626; border-color: #dc2626; color: #ffffff; }

        /* Floating Inspector Card */
        .inspector-card {
          position: fixed;
          bottom: 16px;
          right: 16px;
          width: 312px;
          pointer-events: auto;
          background: #0d0d11;
          color: #f4f4f5;
          border: 1px solid #27272f;
          border-radius: 12px;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
          overflow: hidden;
          font-size: 12px;
        }

        .card-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 10px 12px; background: #14141a; border-bottom: 1px solid #27272f;
          cursor: grab; user-select: none;
        }
        .card-header:active { cursor: grabbing; }
        .el-selector {
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          font-size: 12px; font-weight: 700; color: #60a5fa;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 190px;
        }
        .el-size {
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          font-size: 11px; color: #a1a1aa;
        }

        .card-body { padding: 12px; display: flex; flex-direction: column; gap: 11px; max-height: 62vh; overflow-y: auto; }
        .sec-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #71717a; margin-bottom: 5px; }

        .kv-grid { display: grid; grid-template-columns: 78px 1fr; gap: 4px 8px; font-size: 11.5px; }
        .kv-k { color: #8b8b98; }
        .kv-v { color: #f4f4f5; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        .swatch-row { display: flex; flex-wrap: wrap; gap: 6px; }
        .swatch-btn {
          display: inline-flex; align-items: center; gap: 6px;
          background: #18181f; border: 1px solid #2e2e38; border-radius: 6px;
          padding: 4px 8px; color: #e4e4e7; font-size: 11px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          cursor: pointer;
        }
        .swatch-btn:hover { border-color: #60a5fa; color: #ffffff; }
        .swatch-dot { width: 12px; height: 12px; border-radius: 3px; border: 1px solid rgba(255,255,255,0.2); flex-shrink: 0; }

        .card-footer {
          display: flex; gap: 6px; padding: 10px 12px;
          border-top: 1px solid #27272f; background: #14141a;
        }
        .card-footer .tb-btn { flex: 1; text-align: center; padding: 6px 8px; }

        .hint-bar {
          font-size: 11px; color: #71717a; padding: 8px 12px;
          border-top: 1px solid #1f1f27; background: #0b0b0e;
        }

        /* Palette Panel */
        .palette-panel {
          position: fixed; top: 62px; right: 14px; width: 312px; max-height: 70vh;
          pointer-events: auto; background: #0d0d11; color: #f4f4f5;
          border: 1px solid #27272f; border-radius: 12px;
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55); overflow: hidden; display: none;
          flex-direction: column;
        }
        .palette-panel.open { display: flex; }
        .palette-body { padding: 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; }
        .font-pill {
          padding: 5px 8px; background: #18181f; border: 1px solid #2e2e38;
          border-radius: 6px; font-size: 11.5px; color: #e4e4e7;
          cursor: pointer; display: flex; justify-content: space-between;
        }
        .font-pill:hover { border-color: #60a5fa; }

        .toast {
          position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
          background: #ffffff; color: #09090b; font-size: 12px; font-weight: 700;
          padding: 7px 14px; border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,0.45);
          display: none; pointer-events: none;
        }
      </style>

      <div class="overlay-layer">
        <div class="margin-box" id="marginBox"></div>
        <div class="hover-box" id="hoverBox"></div>
        <div class="padding-box" id="paddingBox"></div>
        <div class="pinned-box" id="pinnedBox"></div>
        <div class="dim-pill" id="dimPill"></div>
        <svg class="ruler-svg" id="rulerSvg"></svg>
      </div>

      <div class="toolbar">
        <div class="tb-brand"><span class="tb-dot"></span>Līnija</div>
        <button class="tb-btn" id="unpinBtn" style="display:none;">Unpin</button>
        <button class="tb-btn" id="paletteBtn">Palette</button>
        <button class="tb-btn danger" id="exitBtn" title="Exit (Esc)">✕</button>
      </div>

      <div class="palette-panel" id="palettePanel">
        <div class="card-header" style="cursor:default;">
          <span style="font-weight:700;font-size:12.5px;">Page Palette &amp; Fonts</span>
          <button class="tb-btn" id="closePaletteBtn" style="padding:2px 7px;">✕</button>
        </div>
        <div class="palette-body" id="paletteBody"></div>
      </div>

      <div class="inspector-card" id="inspectorCard">
        <div class="card-header" id="cardDragHandle">
          <span class="el-selector" id="elSelector">Hover any element…</span>
          <span class="el-size" id="elSize"></span>
        </div>
        <div class="card-body" id="cardBody">
          <div style="color:#71717a;font-size:12px;">Move your cursor over the page to inspect spacing, typography, and colors. Click an element to pin &amp; measure distances.</div>
        </div>
        <div class="card-footer">
          <button class="tb-btn" id="copyCssBtn">Copy CSS</button>
          <button class="tb-btn" id="copyFontBtn">Copy Font</button>
        </div>
        <div class="hint-bar" id="hintBar">Click element to pin &amp; measure · Esc to exit</div>
      </div>

      <div class="toast" id="toast"></div>
    `;

    document.documentElement.appendChild(hostEl);
    wireUI();
  }

  function showToast(msg) {
    const t = shadow.getElementById('toast');
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.style.display = 'none'; }, 1800);
  }

  function wireUI() {
    shadow.getElementById('exitBtn').addEventListener('click', deactivate);
    shadow.getElementById('unpinBtn').addEventListener('click', () => {
      pinnedEl = null;
      shadow.getElementById('pinnedBox').style.display = 'none';
      shadow.getElementById('unpinBtn').style.display = 'none';
      shadow.getElementById('rulerSvg').innerHTML = '';
      shadow.getElementById('hintBar').textContent = 'Click element to pin & measure · Esc to exit';
    });

    shadow.getElementById('paletteBtn').addEventListener('click', () => {
      paletteOpen = !paletteOpen;
      const panel = shadow.getElementById('palettePanel');
      panel.classList.toggle('open', paletteOpen);
      shadow.getElementById('paletteBtn').classList.toggle('active', paletteOpen);
      if (paletteOpen) renderPagePalette();
    });

    shadow.getElementById('closePaletteBtn').addEventListener('click', () => {
      paletteOpen = false;
      shadow.getElementById('palettePanel').classList.remove('open');
      shadow.getElementById('paletteBtn').classList.remove('active');
    });

    shadow.getElementById('copyCssBtn').addEventListener('click', () => {
      const target = pinnedEl || hoveredEl;
      if (!target) return;
      copyText(buildCssSnippet(target), 'CSS snippet');
    });

    shadow.getElementById('copyFontBtn').addEventListener('click', () => {
      const target = pinnedEl || hoveredEl;
      if (!target) return;
      const cs = getComputedStyle(target);
      const snippet = `font-family: ${cs.fontFamily};\nfont-size: ${cs.fontSize};\nfont-weight: ${cs.fontWeight};\nline-height: ${cs.lineHeight};`;
      copyText(snippet, 'font CSS');
    });

    // Make inspector card draggable
    const card = shadow.getElementById('inspectorCard');
    const handle = shadow.getElementById('cardDragHandle');
    let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;

    handle.addEventListener('pointerdown', (e) => {
      dragging = true;
      const rect = card.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      card.style.right = 'auto';
      card.style.bottom = 'auto';
      card.style.left = `${origLeft}px`;
      card.style.top = `${origTop}px`;
      handle.setPointerCapture(e.pointerId);
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const nx = Math.max(8, Math.min(window.innerWidth - card.offsetWidth - 8, origLeft + (e.clientX - startX)));
      const ny = Math.max(8, Math.min(window.innerHeight - card.offsetHeight - 8, origTop + (e.clientY - startY)));
      card.style.left = `${nx}px`;
      card.style.top = `${ny}px`;
    });

    handle.addEventListener('pointerup', () => { dragging = false; });
  }

  function buildCssSnippet(el) {
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const lines = [
      `width: ${Math.round(rect.width)}px;`,
      `height: ${Math.round(rect.height)}px;`,
      `font-family: ${cs.fontFamily};`,
      `font-size: ${cs.fontSize};`,
      `font-weight: ${cs.fontWeight};`,
      `line-height: ${cs.lineHeight};`,
    ];
    const color = rgbToHex(parseRgb(cs.color));
    const bg = rgbToHex(parseRgb(cs.backgroundColor));
    if (color) lines.push(`color: ${color};`);
    if (bg) lines.push(`background-color: ${bg};`);
    if (cs.padding !== '0px') lines.push(`padding: ${cs.padding};`);
    if (cs.margin !== '0px') lines.push(`margin: ${cs.margin};`);
    if (cs.borderRadius !== '0px') lines.push(`border-radius: ${cs.borderRadius};`);
    return lines.join('\n');
  }

  function renderPagePalette() {
    const body = shadow.getElementById('paletteBody');
    const colorCounts = new Map();
    const fontCounts = new Map();
    const els = document.querySelectorAll('body *');
    const limit = Math.min(els.length, 600);

    for (let i = 0; i < limit; i++) {
      const el = els[i];
      if (el === hostEl) continue;
      const cs = getComputedStyle(el);
      const fg = rgbToHex(parseRgb(cs.color));
      const bg = rgbToHex(parseRgb(cs.backgroundColor));
      if (fg) colorCounts.set(fg, (colorCounts.get(fg) || 0) + 1);
      if (bg) colorCounts.set(bg, (colorCounts.get(bg) || 0) + 1);

      const primaryFont = (cs.fontFamily || '').split(',')[0].replace(/["']/g, '').trim();
      if (primaryFont) fontCounts.set(primaryFont, (fontCounts.get(primaryFont) || 0) + 1);
    }

    const topColors = [...colorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18);
    const topFonts = [...fontCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

    body.innerHTML = '';

    const cTitle = document.createElement('div');
    cTitle.className = 'sec-title';
    cTitle.textContent = `Colors (${topColors.length}) — click to copy`;
    body.appendChild(cTitle);

    const swatchRow = document.createElement('div');
    swatchRow.className = 'swatch-row';
    topColors.forEach(([hex]) => {
      const btn = document.createElement('button');
      btn.className = 'swatch-btn';
      btn.innerHTML = `<span class="swatch-dot" style="background:${hex};"></span>${hex}`;
      btn.addEventListener('click', () => copyText(hex));
      swatchRow.appendChild(btn);
    });
    body.appendChild(swatchRow);

    const fTitle = document.createElement('div');
    fTitle.className = 'sec-title';
    fTitle.style.marginTop = '4px';
    fTitle.textContent = 'Font Families';
    body.appendChild(fTitle);

    topFonts.forEach(([font, count]) => {
      const fp = document.createElement('div');
      fp.className = 'font-pill';
      fp.innerHTML = `<span>${font}</span><span style="color:#71717a;">${count}×</span>`;
      fp.addEventListener('click', () => copyText(font));
      body.appendChild(fp);
    });
  }

  function updateInspectorCard(el) {
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cs = getComputedStyle(el);

    shadow.getElementById('elSelector').textContent = getSelectorLabel(el);
    shadow.getElementById('elSize').textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)} px`;

    const fgHex = rgbToHex(parseRgb(cs.color));
    const bgHex = rgbToHex(parseRgb(cs.backgroundColor));
    const bdHex = px(cs.borderTopWidth) > 0 ? rgbToHex(parseRgb(cs.borderTopColor)) : null;

    const padStr = formatBox(px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft));
    const marStr = formatBox(px(cs.marginTop), px(cs.marginRight), px(cs.marginBottom), px(cs.marginLeft));
    const primaryFont = (cs.fontFamily || '').split(',')[0].replace(/["']/g, '').trim();

    const body = shadow.getElementById('cardBody');
    body.innerHTML = `
      <div>
        <div class="sec-title">Typography</div>
        <div class="kv-grid">
          <span class="kv-k">Font</span><span class="kv-v" title="${cs.fontFamily}">${primaryFont}</span>
          <span class="kv-k">Size / LH</span><span class="kv-v">${cs.fontSize} / ${cs.lineHeight}</span>
          <span class="kv-k">Weight</span><span class="kv-v">${cs.fontWeight}</span>
        </div>
      </div>
      <div>
        <div class="sec-title">Box Model</div>
        <div class="kv-grid">
          <span class="kv-k">Padding</span><span class="kv-v">${padStr}</span>
          <span class="kv-k">Margin</span><span class="kv-v">${marStr}</span>
          <span class="kv-k">Radius</span><span class="kv-v">${cs.borderRadius}</span>
        </div>
      </div>
      <div>
        <div class="sec-title">Colors (click to copy)</div>
        <div class="swatch-row" id="activeSwatches"></div>
      </div>
    `;

    const swRow = body.querySelector('#activeSwatches');
    const swatches = [
      fgHex && { label: 'Text', hex: fgHex },
      bgHex && { label: 'BG', hex: bgHex },
      bdHex && { label: 'Border', hex: bdHex },
    ].filter(Boolean);

    if (swatches.length === 0) {
      swRow.innerHTML = '<span style="color:#71717a;font-size:11px;">Transparent</span>';
    } else {
      swatches.forEach(({ label, hex }) => {
        const b = document.createElement('button');
        b.className = 'swatch-btn';
        b.innerHTML = `<span class="swatch-dot" style="background:${hex};"></span>${label} ${hex}`;
        b.addEventListener('click', () => copyText(hex));
        swRow.appendChild(b);
      });
    }
  }

  function positionBox(el, boxEl) {
    const r = el.getBoundingClientRect();
    boxEl.style.left = `${r.left}px`;
    boxEl.style.top = `${r.top}px`;
    boxEl.style.width = `${r.width}px`;
    boxEl.style.height = `${r.height}px`;
    boxEl.style.display = 'block';
  }

  function drawRedlines(aEl, bEl) {
    const svg = shadow.getElementById('rulerSvg');
    svg.innerHTML = '';
    if (!aEl || !bEl || aEl === bEl) return;

    const a = aEl.getBoundingClientRect();
    const b = bEl.getBoundingClientRect();
    const pieces = [];

    function addLine(x1, y1, x2, y2, dist) {
      if (dist <= 0) return;
      const d = Math.round(dist);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const label = `${d}px`;
      const lw = label.length * 7 + 10;
      pieces.push(
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ef4444" stroke-width="1.5" stroke-dasharray="3,2"/>`,
        `<circle cx="${x1}" cy="${y1}" r="2.5" fill="#ef4444"/>`,
        `<circle cx="${x2}" cy="${y2}" r="2.5" fill="#ef4444"/>`,
        `<rect x="${mx - lw / 2}" y="${my - 9}" width="${lw}" height="18" rx="4" fill="#ef4444"/>`,
        `<text x="${mx}" y="${my + 3.5}" text-anchor="middle" fill="#ffffff" font-size="10.5" font-weight="700" font-family="ui-monospace, monospace">${label}</text>`
      );
    }

    // Horizontal gap
    const midY = Math.max(Math.min(a.bottom, b.bottom) - 10, Math.min(Math.max(a.top, b.top) + 10, (a.top + a.bottom) / 2));
    if (b.left >= a.right) {
      addLine(a.right, midY, b.left, midY, b.left - a.right);
    } else if (a.left >= b.right) {
      addLine(b.right, midY, a.left, midY, a.left - b.right);
    }

    // Vertical gap
    const midX = Math.max(Math.min(a.right, b.right) - 10, Math.min(Math.max(a.left, b.left) + 10, (a.left + a.right) / 2));
    if (b.top >= a.bottom) {
      addLine(midX, a.bottom, midX, b.top, b.top - a.bottom);
    } else if (a.top >= b.bottom) {
      addLine(midX, b.bottom, midX, a.top, a.top - b.bottom);
    }

    svg.innerHTML = pieces.join('');
  }

  function updateHoverOverlays(el) {
    const hoverBox = shadow.getElementById('hoverBox');
    const marginBox = shadow.getElementById('marginBox');
    const paddingBox = shadow.getElementById('paddingBox');
    const dimPill = shadow.getElementById('dimPill');

    if (!el || el === hostEl || el === document.documentElement || el === document.body) {
      hoverBox.style.display = 'none';
      marginBox.style.display = 'none';
      paddingBox.style.display = 'none';
      dimPill.style.display = 'none';
      return;
    }

    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);

    positionBox(el, hoverBox);

    // Margin guide
    const mt = px(cs.marginTop), mr = px(cs.marginRight), mb = px(cs.marginBottom), ml = px(cs.marginLeft);
    if (mt || mr || mb || ml) {
      marginBox.style.left = `${r.left - ml}px`;
      marginBox.style.top = `${r.top - mt}px`;
      marginBox.style.width = `${r.width + ml + mr}px`;
      marginBox.style.height = `${r.height + mt + mb}px`;
      marginBox.style.display = 'block';
    } else {
      marginBox.style.display = 'none';
    }

    // Padding inner content box
    const pt = px(cs.paddingTop), pr = px(cs.paddingRight), pb = px(cs.paddingBottom), pl = px(cs.paddingLeft);
    if (pt || pr || pb || pl) {
      paddingBox.style.left = `${r.left + pl}px`;
      paddingBox.style.top = `${r.top + pt}px`;
      paddingBox.style.width = `${Math.max(0, r.width - pl - pr)}px`;
      paddingBox.style.height = `${Math.max(0, r.height - pt - pb)}px`;
      paddingBox.style.display = 'block';
    } else {
      paddingBox.style.display = 'none';
    }

    // Dimension pill
    dimPill.textContent = `${getSelectorLabel(el)} · ${Math.round(r.width)} × ${Math.round(r.height)}`;
    dimPill.style.display = 'block';
    const topPos = r.top > 28 ? r.top - 26 : r.bottom + 6;
    dimPill.style.left = `${Math.max(6, Math.min(window.innerWidth - 220, r.left))}px`;
    dimPill.style.top = `${Math.max(6, Math.min(window.innerHeight - 28, topPos))}px`;

    if (pinnedEl) {
      positionBox(pinnedEl, shadow.getElementById('pinnedBox'));
      drawRedlines(pinnedEl, el);
    }
  }

  function onMouseMove(e) {
    if (!active) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!target || target === hostEl || hostEl.contains(target)) return;
    hoveredEl = target;
    updateHoverOverlays(target);
    if (!pinnedEl) {
      updateInspectorCard(target);
    }
  }

  function onClick(e) {
    if (!active) return;
    if (e.target === hostEl || (e.composedPath && e.composedPath().includes(hostEl))) return;
    e.preventDefault();
    e.stopPropagation();

    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!target || target === hostEl) return;

    pinnedEl = target;
    positionBox(pinnedEl, shadow.getElementById('pinnedBox'));
    shadow.getElementById('unpinBtn').style.display = 'inline-block';
    shadow.getElementById('hintBar').textContent = 'Pinned! Hover another element to measure distance';
    updateInspectorCard(pinnedEl);
    showToast(`Pinned ${getSelectorLabel(pinnedEl)}`);
  }

  function onKeyDown(e) {
    if (!active) return;
    if (e.key === 'Escape') {
      if (pinnedEl) {
        pinnedEl = null;
        shadow.getElementById('pinnedBox').style.display = 'none';
        shadow.getElementById('unpinBtn').style.display = 'none';
        shadow.getElementById('rulerSvg').innerHTML = '';
        shadow.getElementById('hintBar').textContent = 'Click element to pin & measure · Esc to exit';
      } else {
        deactivate();
      }
    }
  }

  function onScrollOrResize() {
    if (!active) return;
    if (pinnedEl) positionBox(pinnedEl, shadow.getElementById('pinnedBox'));
    if (hoveredEl) updateHoverOverlays(hoveredEl);
  }

  function activate() {
    if (active) return;
    active = true;
    if (!hostEl) buildShadowUI();
    hostEl.style.display = 'block';
    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize, true);
  }

  function deactivate() {
    if (!active) return;
    active = false;
    pinnedEl = null;
    hoveredEl = null;
    if (hostEl) hostEl.style.display = 'none';
    document.removeEventListener('mousemove', onMouseMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('scroll', onScrollOrResize, true);
    window.removeEventListener('resize', onScrollOrResize, true);
  }

  window.__linijaToggle = () => {
    if (active) deactivate();
    else activate();
  };

  activate();
})();
