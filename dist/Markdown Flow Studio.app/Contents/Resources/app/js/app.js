/* ==========================================================================
   Markdown Flow Studio — 应用主逻辑
   纯静态、零构建、离线可用：Marked + DOMPurify + Highlight.js + CodeMirror 5 + Mermaid 11
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     常量与工具
     ------------------------------------------------------------------------ */

  const STORAGE_PREFIX = 'mdflow.v1.';
  const DEFAULT_FILENAME = '未命名.md';

  const STARTER_DOC = [
    '# 未命名文档',
    '',
    '在这里开始编写 Markdown……',
    '',
    '```mermaid',
    'flowchart TD',
    '    A["开始"] --> B{"是否满足条件?"}',
    '    B -->|是| C["执行分支一"]',
    '    B -->|否| D["执行分支二"]',
    '    C --> E["结束"]',
    '    D --> E',
    '```',
    '',
  ].join('\n');

  const FLOWCHART_TEMPLATE = [
    '```mermaid',
    'flowchart TD',
    '    A["开始"] --> B{"是否满足条件?"}',
    '    B -->|是| C["执行分支一<br/>补充说明文字"]',
    '    B -->|否| D["执行分支二<br/>补充说明文字"]',
    '    C --> E["结束"]',
    '    D --> E',
    '',
    '    classDef note fill:#fff4e1,stroke:#f0cf9a,color:#7a4a00',
    '    classDef decision fill:#f3e8ff,stroke:#c9a2ee,color:#5b2d8e',
    '    classDef service fill:#e8f0ff,stroke:#9fb9e8,color:#1f3b70',
    '    class A,D,E service',
    '    class B decision',
    '```',
    '',
  ].join('\n');

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function debounce(fn, ms) {
    let timer = null;
    return function () {
      const args = arguments;
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(null, args), ms);
    };
  }

  function storageGet(key, fallback) {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (e) { /* 隐私模式或空间不足时忽略 */ }
  }

  function formatTime(date) {
    const pad = (n) => (n < 10 ? '0' + n : '' + n);
    return pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
  }

  let toastTimer = null;
  function showToast(message, duration) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), duration || 2200);
  }

  function legacyCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
    }
    legacyCopy(text);
    return Promise.resolve();
  }

  function nativeBridge() {
    return (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mfs) || null;
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function () {
        const result = String(reader.result || '');
        resolve(result.slice(result.indexOf(',') + 1));
      };
      reader.onerror = function () { reject(reader.error || new Error('文件读取失败')); };
      reader.readAsDataURL(blob);
    });
  }

  function downloadBlob(blob, filename) {
    const bridge = nativeBridge();
    if (bridge) {
      // macOS 应用内通过原生保存面板选择保存位置
      blobToBase64(blob).then(function (base64) {
        bridge.postMessage({ action: 'save', filename: filename, mime: blob.type || '', base64: base64 });
      }).catch(function () { showToast('导出失败：无法读取文件内容'); });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function stripExt(name) {
    return String(name || '').replace(/\.(md|markdown|mdown|txt|html?)$/i, '');
  }

  function getSvgNaturalSize(svg) {
    const vbAttr = svg.getAttribute('viewBox');
    if (vbAttr) {
      const p = vbAttr.trim().split(/[\s,]+/).map(Number);
      if (p.length === 4 && p[2] > 0 && p[3] > 0) {
        return { x: p[0], y: p[1], w: p[2], h: p[3] };
      }
    }
    const w = parseFloat(svg.getAttribute('width')) || 800;
    const h = parseFloat(svg.getAttribute('height')) || 600;
    return { x: 0, y: 0, w: w, h: h };
  }

  function svgTextToDataUrl(text) {
    // 必须使用 data: URL：blob: URL 的 SVG 含 foreignObject 时会污染 canvas，导致 PNG 无法导出
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return 'data:image/svg+xml;base64,' + btoa(binary);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('SVG 图像加载失败'));
      img.src = src;
    });
  }

  /* ------------------------------------------------------------------------
     状态
     ------------------------------------------------------------------------ */

  const state = {
    filename: storageGet('filename', ''),
    theme: storageGet('theme', 'light'),
    chartTheme: storageGet('chartTheme', 'auto'),
    layout: storageGet('layout', 'split'),
    fitWidth: storageGet('fitWidth', false),
    splitRatio: storageGet('splitRatio', 0.46),
  };
  if (!['light', 'dark'].includes(state.theme)) state.theme = 'light';
  if (!['split', 'editor', 'preview'].includes(state.layout)) state.layout = 'split';
  if (typeof state.splitRatio !== 'number' || !isFinite(state.splitRatio)) state.splitRatio = 0.46;
  state.splitRatio = Math.max(0.22, Math.min(0.78, state.splitRatio));

  const els = {
    html: document.documentElement,
    editorHost: $('#editor-host'),
    preview: $('#preview'),
    previewPane: $('#preview-pane'),
    editorPane: $('#editor-pane'),
    divider: $('#divider'),
    statusFile: $('#status-file'),
    statusStats: $('#status-stats'),
    statusSave: $('#status-save'),
    fileInput: $('#file-input'),
    selChartTheme: $('#sel-chart-theme'),
    chkFitWidth: $('#chk-fit-width'),
    btnTheme: $('#btn-theme'),
    layoutSwitch: $('#layout-switch'),
    lightbox: $('#lightbox'),
  };

  let editor = null;
  let renderEpoch = 0;
  let blockCounter = 0;
  let activeBlocks = new Map();

  /* ------------------------------------------------------------------------
     Mermaid 配置
     ------------------------------------------------------------------------ */

  function resolvedChartTheme() {
    if (state.chartTheme === 'auto') {
      return state.theme === 'dark' ? 'dark' : 'default';
    }
    return state.chartTheme;
  }

  function configureMermaid() {
    const theme = resolvedChartTheme();
    if (typeof mermaid === 'undefined') return;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: theme,
      themeVariables: {
        fontFamily: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, "Segoe UI", sans-serif',
      },
      flowchart: { useMaxWidth: false, htmlLabels: true, curve: 'basis' },
      sequence: { useMaxWidth: false },
      gantt: { useMaxWidth: false },
      class: { useMaxWidth: false },
      state: { useMaxWidth: false },
      er: { useMaxWidth: false },
      journey: { useMaxWidth: false },
      pie: { useMaxWidth: false },
      gitGraph: { useMaxWidth: false },
      timeline: { useMaxWidth: false },
      mindmap: { useMaxWidth: false },
    });
  }

  function formatMermaidError(err) {
    let msg = (err && (err.message || err.str)) || String(err || '未知错误');
    msg = String(msg).replace(/\u001b\[[0-9;]*m/g, '').trim();
    if (msg.length > 1400) msg = msg.slice(0, 1400) + '…';
    return msg;
  }

  /* ------------------------------------------------------------------------
     Markdown 渲染
     ------------------------------------------------------------------------ */

  function collectMermaidLineRanges(md) {
    const lines = String(md).split('\n');
    const ranges = [];
    let inFence = false;
    let fenceChar = '';
    let fenceLen = 0;
    let isMermaid = false;
    let start = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!inFence) {
        const open = line.match(/^\s*(?:>\s*)*(`{3,}|~{3,})\s*([^\s`~]*)/);
        if (open) {
          inFence = true;
          fenceChar = open[1][0];
          fenceLen = open[1].length;
          isMermaid = (open[2] || '').toLowerCase() === 'mermaid';
          start = i;
        }
      } else {
        const close = line.match(/^\s*(`{3,}|~{3,})\s*$/);
        if (close && close[1][0] === fenceChar && close[1].length >= fenceLen) {
          if (isMermaid) ranges.push({ start: start, end: i });
          inFence = false;
        }
      }
    }
    return ranges;
  }

  const DIAGRAM_TOOLBAR_HTML =
    '<div class="diagram-toolbar">' +
      '<span class="tb-hint">Mermaid 图表</span>' +
      '<button type="button" data-action="zoom" data-id="{id}">放大查看</button>' +
      '<button type="button" data-action="dl-svg" data-id="{id}">SVG</button>' +
      '<button type="button" data-action="dl-png" data-id="{id}">PNG</button>' +
      '<button type="button" data-action="copy" data-id="{id}">复制代码</button>' +
      '<button type="button" data-action="locate" data-id="{id}">定位源码</button>' +
    '</div>' +
    '<div class="diagram-stage" data-stage="{id}">' +
      '<div class="diagram-loading"><span class="spinner"></span>正在绘制图表…</div>' +
    '</div>';

  function buildRenderer(blocks) {
    const renderer = new marked.Renderer();

    renderer.code = function (token) {
      const rawLang = (token.lang || '').trim().split(/\s+/)[0];
      const language = rawLang.toLowerCase().replace(/[^a-z0-9_+#.-]/g, '');

      if (language === 'mermaid') {
        const id = 'mb' + (++blockCounter);
        blocks.push({ id: id, code: token.text || '' });
        const themeClass = resolvedChartTheme() === 'dark' ? ' theme-dark' : '';
        const fitClass = state.fitWidth ? ' fit-width' : '';
        return (
          '<div class="diagram-card' + fitClass + themeClass + '" data-mermaid-id="' + id + '">' +
          DIAGRAM_TOOLBAR_HTML.split('{id}').join(id) +
          '</div>'
        );
      }

      let highlighted = escapeHtml(token.text || '');
      if (language && typeof hljs !== 'undefined' && hljs.getLanguage(language)) {
        try {
          highlighted = hljs.highlight(token.text || '', { language: language, ignoreIllegals: true }).value;
        } catch (e) { /* 保留纯文本转义结果 */ }
      }
      const langLabel = escapeHtml(language || 'text');
      const langClass = language ? ' language-' + language : '';
      return (
        '<div class="code-block">' +
          '<div class="code-head">' +
            '<span class="code-lang">' + langLabel + '</span>' +
            '<button type="button" class="code-copy" data-action="copy-code">复制</button>' +
          '</div>' +
          '<pre><code class="hljs' + langClass + '">' + highlighted + '</code></pre>' +
        '</div>'
      );
    };

    return renderer;
  }

  function updateStats(md, diagramCount) {
    const text = String(md || '');
    const lines = text.length ? text.split('\n').length : 0;
    const chars = text.replace(/\s/g, '').length;
    els.statusStats.textContent = chars + ' 字 · ' + lines + ' 行 · ' + diagramCount + ' 个图表';
  }

  function updateStatusFile() {
    els.statusFile.textContent = state.filename;
    document.title = state.filename + ' · Markdown Flow Studio';
  }

  function renderPreview() {
    const md = editor.getValue();
    const epoch = ++renderEpoch;
    const blocks = [];

    let html;
    try {
      html = marked.parse(md, {
        renderer: buildRenderer(blocks),
        gfm: true,
        breaks: false,
      });
    } catch (err) {
      els.preview.innerHTML = '<div class="diagram-error">Markdown 解析失败：' + escapeHtml(err && err.message ? err.message : String(err)) + '</div>';
      return;
    }

    const clean = DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
    els.preview.innerHTML = clean;

    // 记录当前批次图表，供工具条与放大预览使用
    activeBlocks = new Map();
    const ranges = collectMermaidLineRanges(md);
    blocks.forEach((block, index) => {
      block.index = index;
      block.lineRange = ranges[index] || null;
      activeBlocks.set(block.id, block);
    });

    updateStats(md, blocks.length);
    renderDiagramBlocks(epoch, blocks);
  }

  let renderQueue = Promise.resolve();

  function renderDiagramBlocks(epoch, blocks) {
    renderQueue = renderQueue.then(async function () {
      for (let i = 0; i < blocks.length; i++) {
        if (epoch !== renderEpoch) return;
        const block = blocks[i];
        const stage = els.preview.querySelector('[data-stage="' + block.id + '"]');
        if (!stage) continue;

        if (typeof mermaid === 'undefined') {
          stage.innerHTML = '<div class="diagram-error">Mermaid 渲染库未加载，请检查 vendor/mermaid.min.js 是否存在。</div>';
          continue;
        }

        const renderId = 'mmd-' + Date.now() + '-' + Math.floor(Math.random() * 1e6);
        try {
          await mermaid.parse(block.code);
          if (epoch !== renderEpoch) return;
          const result = await mermaid.render(renderId, block.code);
          if (epoch !== renderEpoch) return;
          stage.innerHTML = result.svg;
          const svgEl = stage.querySelector('svg');
          if (svgEl) {
            svgEl.setAttribute('data-diagram-id', block.id);
            svgEl.style.maxWidth = 'none';
            // 去掉 mermaid 写入的固定像素宽度限制，由容器滚动或 fit-width 控制
            svgEl.removeAttribute('aria-roledescription');
          }
        } catch (err) {
          if (epoch !== renderEpoch) return;
          stage.innerHTML = '<div class="diagram-error">Mermaid 图表渲染失败：\n' + escapeHtml(formatMermaidError(err)) + '</div>';
          cleanupMermaidTemp(renderId);
        }
      }
    }).catch(function () { /* 队列异常不阻断后续渲染 */ });
  }

  function cleanupMermaidTemp(renderId) {
    ['d' + renderId, renderId].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
  }

  /* ------------------------------------------------------------------------
     图表交互：复制 / 定位源码 / 下载
     ------------------------------------------------------------------------ */

  function findStageSvg(id) {
    return els.preview.querySelector('[data-stage="' + id + '"] svg');
  }

  function getStageBackground(id) {
    const stage = els.preview.querySelector('[data-stage="' + id + '"]');
    if (!stage) return '#ffffff';
    const bg = getComputedStyle(stage).backgroundColor;
    if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
      const paper = getComputedStyle(els.preview).backgroundColor;
      return paper && paper !== 'rgba(0, 0, 0, 0)' ? paper : '#ffffff';
    }
    return bg;
  }

  function serializeSvgForExport(svg, options) {
    const opts = options || {};
    const size = getSvgNaturalSize(svg);
    const clone = svg.cloneNode(true);

    clone.setAttribute('xmlns', SVG_NS);
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    clone.setAttribute('width', String(size.w));
    clone.setAttribute('height', String(size.h));
    clone.style.maxWidth = 'none';
    clone.style.width = size.w + 'px';
    clone.style.height = size.h + 'px';

    if (opts.background) {
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(size.x));
      rect.setAttribute('y', String(size.y));
      rect.setAttribute('width', String(size.w));
      rect.setAttribute('height', String(size.h));
      rect.setAttribute('fill', opts.background);
      clone.insertBefore(rect, clone.firstChild);
    }

    return {
      text: new XMLSerializer().serializeToString(clone),
      width: size.w,
      height: size.h,
    };
  }

  function diagramBaseName(block) {
    const base = stripExt(state.filename) || 'document';
    const index = (block && typeof block.index === 'number' ? block.index : 0) + 1;
    return base + '-diagram-' + index;
  }

  function downloadDiagramSVG(id) {
    const block = activeBlocks.get(id);
    const svg = findStageSvg(id);
    if (!block || !svg) { showToast('图表尚未渲染完成'); return; }
    const data = serializeSvgForExport(svg, { background: getStageBackground(id) });
    downloadBlob(new Blob([data.text], { type: 'image/svg+xml;charset=utf-8' }), diagramBaseName(block) + '.svg');
    showToast('已导出 SVG 文件');
  }

  async function downloadDiagramPNG(id) {
    const block = activeBlocks.get(id);
    const svg = findStageSvg(id);
    if (!block || !svg) { showToast('图表尚未渲染完成'); return; }

    try {
      const data = serializeSvgForExport(svg, { background: getStageBackground(id) });
      let scale = 2;
      const maxSide = 12000;
      if (data.width * scale > maxSide || data.height * scale > maxSide) {
        scale = Math.min(maxSide / data.width, maxSide / data.height);
      }
      scale = Math.max(scale, 0.5);

      const url = svgTextToDataUrl(data.text);
      const img = await loadImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(data.width * scale));
      canvas.height = Math.max(1, Math.round(data.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngBlob = await new Promise(function (resolve, reject) {
        canvas.toBlob(function (b) {
          if (b) resolve(b); else reject(new Error('PNG 生成失败'));
        }, 'image/png');
      });
      downloadBlob(pngBlob, diagramBaseName(block) + '.png');
      showToast('已导出 PNG 图片');
    } catch (err) {
      showToast('PNG 导出失败，请改用 SVG 导出');
    }
  }

  function locateSource(block) {
    if (!block || !block.lineRange) { showToast('未找到对应的 Mermaid 源码块'); return; }
    if (state.layout === 'preview') setLayout('split');
    const range = block.lineRange;
    editor.setCursor({ line: range.start, ch: 0 });
    editor.focus();
    editor.scrollIntoView({ line: range.start, ch: 0 }, 140);
    const marker = editor.markText(
      { line: range.start, ch: 0 },
      { line: range.end, ch: null },
      { className: 'cm-flash' }
    );
    setTimeout(function () { marker.clear(); }, 1800);
  }

  els.preview.addEventListener('click', function (e) {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.action;
      if (action === 'copy-code') {
        const code = actionBtn.closest('.code-block').querySelector('code');
        copyText(code ? code.innerText : '').then(function () { showToast('已复制代码'); });
        return;
      }
      const id = actionBtn.dataset.id;
      const block = activeBlocks.get(id);
      if (!block) return;
      if (action === 'zoom') openLightbox(id);
      else if (action === 'dl-svg') downloadDiagramSVG(id);
      else if (action === 'dl-png') downloadDiagramPNG(id);
      else if (action === 'copy') copyText(block.code).then(function () { showToast('已复制 Mermaid 代码'); });
      else if (action === 'locate') locateSource(block);
      return;
    }

    const svg = e.target.closest('.diagram-stage svg');
    if (svg) {
      const id = svg.getAttribute('data-diagram-id');
      if (id && activeBlocks.has(id)) openLightbox(id);
    }
  });

  /* ------------------------------------------------------------------------
     放大预览 Lightbox（滚轮缩放 + 拖动平移）
     ------------------------------------------------------------------------ */

  const lb = {
    viewport: $('#lightbox-viewport'),
    stage: $('#lightbox-stage'),
    title: $('#lightbox-title'),
    zoomLabel: $('#lb-zoom-label'),
    isOpen: false,
    id: null,
    scale: 1,
    tx: 0,
    ty: 0,
    w: 0,
    h: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragTx: 0,
    dragTy: 0,
  };

  const LB_MIN_SCALE = 0.05;
  const LB_MAX_SCALE = 12;

  function applyLightboxTransform() {
    lb.stage.style.transform = 'translate(' + lb.tx + 'px, ' + lb.ty + 'px) scale(' + lb.scale + ')';
    lb.zoomLabel.textContent = Math.round(lb.scale * 100) + '%';
  }

  function fitLightbox() {
    const rect = lb.viewport.getBoundingClientRect();
    const padding = 48;
    const fit = Math.min((rect.width - padding) / lb.w, (rect.height - padding) / lb.h);
    lb.scale = Math.max(LB_MIN_SCALE, Math.min(fit, 2));
    lb.tx = (rect.width - lb.w * lb.scale) / 2;
    lb.ty = (rect.height - lb.h * lb.scale) / 2;
    applyLightboxTransform();
  }

  function actualSizeLightbox() {
    const rect = lb.viewport.getBoundingClientRect();
    lb.scale = 1;
    lb.tx = (rect.width - lb.w) / 2;
    lb.ty = (rect.height - lb.h) / 2;
    applyLightboxTransform();
  }

  function zoomLightboxAt(factor, cx, cy) {
    const rect = lb.viewport.getBoundingClientRect();
    const px = (typeof cx === 'number' ? cx : rect.width / 2);
    const py = (typeof cy === 'number' ? cy : rect.height / 2);
    const next = Math.max(LB_MIN_SCALE, Math.min(LB_MAX_SCALE, lb.scale * factor));
    if (next === lb.scale) return;
    lb.tx = px - (px - lb.tx) * (next / lb.scale);
    lb.ty = py - (py - lb.ty) * (next / lb.scale);
    lb.scale = next;
    applyLightboxTransform();
  }

  function openLightbox(id) {
    const block = activeBlocks.get(id);
    const srcSvg = findStageSvg(id);
    if (!block || !srcSvg) { showToast('图表尚未渲染完成'); return; }

    const clone = srcSvg.cloneNode(true);
    clone.removeAttribute('data-diagram-id');
    const size = getSvgNaturalSize(clone);
    clone.setAttribute('width', String(size.w));
    clone.setAttribute('height', String(size.h));
    clone.style.width = size.w + 'px';
    clone.style.height = size.h + 'px';
    clone.style.maxWidth = 'none';

    lb.stage.innerHTML = '';
    lb.stage.appendChild(clone);
    lb.stage.style.width = size.w + 'px';
    lb.stage.style.height = size.h + 'px';
    lb.stage.style.background = getStageBackground(id);

    lb.id = id;
    lb.w = size.w;
    lb.h = size.h;
    lb.title.textContent = '图表预览 · ' + diagramBaseName(block) + '（' + Math.round(size.w) + ' × ' + Math.round(size.h) + '）';
    lb.isOpen = true;
    els.lightbox.hidden = false;
    document.body.classList.add('lightbox-open');
    fitLightbox();
    $('#lb-close').focus();
  }

  function closeLightbox() {
    lb.isOpen = false;
    lb.id = null;
    lb.dragging = false;
    lb.viewport.classList.remove('dragging');
    els.lightbox.hidden = true;
    lb.stage.innerHTML = '';
    document.body.classList.remove('lightbox-open');
  }

  lb.viewport.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    lb.dragging = true;
    lb.dragStartX = e.clientX;
    lb.dragStartY = e.clientY;
    lb.dragTx = lb.tx;
    lb.dragTy = lb.ty;
    lb.viewport.classList.add('dragging');
    try { lb.viewport.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });

  lb.viewport.addEventListener('pointermove', function (e) {
    if (!lb.dragging) return;
    lb.tx = lb.dragTx + (e.clientX - lb.dragStartX);
    lb.ty = lb.dragTy + (e.clientY - lb.dragStartY);
    applyLightboxTransform();
  });

  function endLightboxDrag(e) {
    if (!lb.dragging) return;
    lb.dragging = false;
    lb.viewport.classList.remove('dragging');
    try { lb.viewport.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }
  lb.viewport.addEventListener('pointerup', endLightboxDrag);
  lb.viewport.addEventListener('pointercancel', endLightboxDrag);

  lb.viewport.addEventListener('wheel', function (e) {
    e.preventDefault();
    const rect = lb.viewport.getBoundingClientRect();
    const factor = Math.exp(-e.deltaY * 0.0015);
    zoomLightboxAt(factor, e.clientX - rect.left, e.clientY - rect.top);
  }, { passive: false });

  lb.viewport.addEventListener('dblclick', function (e) {
    const rect = lb.viewport.getBoundingClientRect();
    zoomLightboxAt(1.6, e.clientX - rect.left, e.clientY - rect.top);
  });

  $('#lb-zoom-in').addEventListener('click', function () { zoomLightboxAt(1.25); });
  $('#lb-zoom-out').addEventListener('click', function () { zoomLightboxAt(1 / 1.25); });
  $('#lb-fit').addEventListener('click', fitLightbox);
  $('#lb-actual').addEventListener('click', actualSizeLightbox);
  $('#lb-close').addEventListener('click', closeLightbox);
  $('#lb-download-svg').addEventListener('click', function () { if (lb.id) downloadDiagramSVG(lb.id); });
  $('#lb-download-png').addEventListener('click', function () { if (lb.id) downloadDiagramPNG(lb.id); });
  window.addEventListener('resize', function () { if (lb.isOpen) fitLightbox(); });

  /* ------------------------------------------------------------------------
     文件操作：新建 / 打开 / 保存 / 导出 / 打印
     ------------------------------------------------------------------------ */

  function setContent(text, filename) {
    editor.setValue(text);
    editor.clearHistory();
    if (filename) state.filename = filename;
    storageSet('filename', state.filename);
    updateStatusFile();
    renderPreview();
    scheduleAutosave();
  }

  function newDocument() {
    const cur = editor.getValue().trim();
    if (cur && cur !== STARTER_DOC.trim()) {
      if (!window.confirm('新建文档会清空当前编辑区内容，确定继续吗？\n（当前内容此前已自动保存在本地，新建后将被替换）')) return;
    }
    setContent(STARTER_DOC, DEFAULT_FILENAME);
    editor.focus();
    showToast('已新建空白文档');
  }

  function loadDemo() {
    const cur = editor.getValue().trim();
    const demo = getDemoDoc().trim();
    if (cur && cur !== demo) {
      if (!window.confirm('载入示例会替换当前编辑区内容，确定继续吗？')) return;
    }
    setContent(getDemoDoc(), '示例文档.md');
    editor.focus();
    showToast('已载入示例文档');
  }

  function getDemoDoc() {
    const holder = $('#demo-doc');
    return holder ? holder.textContent.replace(/^\n/, '') : STARTER_DOC;
  }

  function saveMarkdown() {
    let name = state.filename || DEFAULT_FILENAME;
    if (!/\.(md|markdown|mdown)$/i.test(name)) name += '.md';
    state.filename = name;
    storageSet('filename', state.filename);
    updateStatusFile();
    downloadBlob(new Blob([editor.getValue()], { type: 'text/markdown;charset=utf-8' }), name);
    showToast('已保存 ' + name);
  }

  function openFileObject(file) {
    if (!file) return;
    if (!/\.(md|markdown|mdown|txt)$/i.test(file.name) && !/^text\//.test(file.type || '')) {
      showToast('仅支持打开 .md / .markdown / .txt 文本文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      setContent(String(reader.result || ''), file.name);
      editor.focus();
      showToast('已打开 ' + file.name);
    };
    reader.onerror = function () { showToast('文件读取失败'); };
    reader.readAsText(file, 'utf-8');
  }

  function getDocTitle() {
    const md = editor.getValue();
    const m = md.match(/^\s*#\s+(.+?)\s*#*\s*$/m);
    if (m && m[1]) return m[1].trim();
    return stripExt(state.filename) || 'Markdown 文档';
  }

  const EXPORT_CSS = [
    ':root{color-scheme:light}',
    '*{box-sizing:border-box}',
    'body{margin:0;background:#eef1f5;color:#1f2937;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}',
    '.page{max-width:1040px;margin:28px auto;padding:40px 48px 56px;background:#fff;border-radius:12px;box-shadow:0 1px 2px rgba(15,23,42,.06),0 10px 30px rgba(15,23,42,.07);font-size:15.5px;line-height:1.75;word-wrap:break-word}',
    '.export-body>*:first-child{margin-top:0!important}.export-body>*:last-child{margin-bottom:0!important}',
    'h1,h2,h3,h4,h5,h6{color:#0f172a;font-weight:700;line-height:1.35;margin:1.5em 0 .65em}',
    'h1{font-size:1.9em;padding-bottom:.35em;border-bottom:1px solid #e2e8f0}',
    'h2{font-size:1.42em;padding-bottom:.3em;border-bottom:1px solid #e2e8f0}',
    'h3{font-size:1.18em}h4{font-size:1.04em}h5{font-size:.95em}h6{font-size:.9em;color:#64748b}',
    'p{margin:.85em 0}a{color:#4f46e5;text-decoration:none}a:hover{text-decoration:underline}',
    'strong{color:#0f172a;font-weight:650}',
    'ul,ol{margin:.75em 0;padding-left:1.9em}li{margin:.32em 0}',
    'li input[type="checkbox"]{accent-color:#4f46e5;margin:0 .45em 0 -.1em}',
    'blockquote{margin:1em 0;padding:.55em 1.1em;border-left:4px solid #4f46e5;border-radius:0 8px 8px 0;background:#f8fafc;color:#64748b}',
    'hr{border:none;border-top:1px solid #e2e8f0;margin:1.8em 0}',
    'img{max-width:100%;border-radius:8px}',
    'code{font-family:"SF Mono",ui-monospace,Menlo,Consolas,monospace;font-size:.86em;background:#f1f5f9;color:#be185d;padding:.15em .42em;border-radius:5px}',
    'table{border-collapse:collapse;margin:1.1em 0;display:block;max-width:100%;overflow-x:auto;font-size:.93em}',
    'th,td{border:1px solid #e2e8f0;padding:7px 14px;text-align:left;vertical-align:top}',
    'th{background:#f8fafc;font-weight:650;color:#0f172a}tr:nth-child(2n) td{background:#f8fafc}',
    '.code-block{margin:1.05em 0;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#f6f8fa}',
    '.code-head{display:flex;align-items:center;justify-content:space-between;padding:5px 13px;border-bottom:1px solid #e2e8f0;background:#f8fafc}',
    '.code-lang{font-size:11.5px;font-weight:600;letter-spacing:.03em;text-transform:uppercase;color:#64748b;font-family:"SF Mono",ui-monospace,Menlo,Consolas,monospace}',
    '.code-block pre{margin:0;padding:14px 16px;overflow-x:auto;font-size:13px;line-height:1.62}',
    '.code-block code{background:transparent;color:inherit;padding:0;font-size:inherit;white-space:pre}',
    '.diagram-card{margin:1.15em 0;border:1px solid #e2e8f0;border-radius:12px;background:#fff;overflow:hidden}',
    '.diagram-card.theme-dark .diagram-stage{background:#1b2231}',
    '.diagram-stage{padding:20px 16px;overflow-x:auto;background:#fff}',
    '.diagram-stage svg{display:block;margin:0 auto;max-width:100%;height:auto}',
    '.hljs-comment,.hljs-quote{color:#6a737d;font-style:italic}',
    '.hljs-keyword,.hljs-selector-tag,.hljs-subst{color:#d73a49}',
    '.hljs-string,.hljs-doctag,.hljs-regexp{color:#032f62}',
    '.hljs-number,.hljs-literal,.hljs-variable,.hljs-template-variable{color:#005cc5}',
    '.hljs-title,.hljs-section,.hljs-selector-id,.hljs-type,.hljs-class .hljs-title{color:#6f42c1}',
    '.hljs-tag,.hljs-name,.hljs-attribute{color:#22863a}',
    '.hljs-built_in,.hljs-builtin-name{color:#005cc5}',
    '.hljs-meta{color:#6a737d}',
    '@media print{body{background:#fff}.page{max-width:none;margin:0;padding:0;box-shadow:none;border-radius:0;font-size:13pt}.diagram-card,.code-block,pre,table,blockquote,img{break-inside:avoid;page-break-inside:avoid}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}',
    '@media (max-width:720px){.page{margin:0;border-radius:0;padding:24px 20px 40px}}',
  ].join('\n');

  function exportHtml() {
    const clone = els.preview.cloneNode(true);
    clone.removeAttribute('id');
    clone.removeAttribute('aria-label');

    clone.querySelectorAll('.diagram-toolbar, .code-copy').forEach(function (el) { el.remove(); });
    clone.querySelectorAll('.diagram-stage svg').forEach(function (svg) {
      svg.removeAttribute('data-diagram-id');
      const size = getSvgNaturalSize(svg);
      svg.setAttribute('width', String(size.w));
      svg.setAttribute('height', String(size.h));
      svg.style.maxWidth = '100%';
      svg.style.width = '';
      svg.style.height = 'auto';
    });
    clone.querySelectorAll('.code-copy').forEach(function (el) { el.remove(); });

    // 导出始终使用浅色纸面
    const title = getDocTitle();
    const html = [
      '<!DOCTYPE html>',
      '<html lang="zh-CN">',
      '<head>',
      '<meta charset="UTF-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
      '<title>' + escapeHtml(title) + '</title>',
      '<style>',
      EXPORT_CSS,
      '</style>',
      '</head>',
      '<body>',
      '<article class="page export-body">',
      clone.innerHTML,
      '</article>',
      '</body>',
      '</html>',
    ].join('\n');

    const filename = (stripExt(state.filename) || 'document') + '.html';
    downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), filename);
    showToast('已导出 ' + filename);
  }

  function printDocument() {
    if (lb.isOpen) closeLightbox();
    const bridge = nativeBridge();
    setTimeout(function () {
      if (bridge) bridge.postMessage({ action: 'print' });
      else window.print();
    }, 60);
  }

  /* ------------------------------------------------------------------------
     主题 / 布局 / 分栏 / 设置
     ------------------------------------------------------------------------ */

  function applyTheme() {
    els.html.dataset.theme = state.theme;
    const light = $('#hljs-light');
    const dark = $('#hljs-dark');
    if (light) light.disabled = state.theme === 'dark';
    if (dark) dark.disabled = state.theme !== 'dark';
    els.btnTheme.textContent = state.theme === 'dark' ? '亮色模式' : '暗色模式';
    storageSet('theme', state.theme);
  }

  function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    if (state.chartTheme === 'auto') {
      configureMermaid();
      renderPreview();
    }
  }

  function applyLayout(layout) {
    const prev = state.layout;
    state.layout = layout;
    document.body.dataset.layout = layout;
    $$('button', els.layoutSwitch).forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.layout === layout);
    });
    storageSet('layout', layout);
    requestAnimationFrame(function () { if (editor) editor.refresh(); });
    if (prev === 'editor' && layout !== 'editor') renderPreview();
  }

  function applySplitRatio() {
    els.html.style.setProperty('--split', (state.splitRatio * 100).toFixed(2) + '%');
  }

  function applyFitWidth() {
    $$('.diagram-card', els.preview).forEach(function (card) {
      card.classList.toggle('fit-width', !!state.fitWidth);
    });
  }

  function applyChartThemeToCards() {
    const isDark = resolvedChartTheme() === 'dark';
    $$('.diagram-card', els.preview).forEach(function (card) {
      card.classList.toggle('theme-dark', isDark);
    });
  }

  /* ------------------------------------------------------------------------
     自动保存
     ------------------------------------------------------------------------ */

  const scheduleAutosave = debounce(function () {
    storageSet('content', editor.getValue());
    storageSet('filename', state.filename);
    els.statusSave.textContent = '已自动保存 ' + formatTime(new Date());
  }, 450);

  /* ------------------------------------------------------------------------
     事件绑定
     ------------------------------------------------------------------------ */

  function bindEvents() {
    $('#btn-new').addEventListener('click', newDocument);
    $('#btn-open').addEventListener('click', function () { els.fileInput.click(); });
    $('#btn-save').addEventListener('click', saveMarkdown);
    $('#btn-demo').addEventListener('click', loadDemo);
    $('#btn-export-html').addEventListener('click', exportHtml);
    $('#btn-print').addEventListener('click', printDocument);
    els.btnTheme.addEventListener('click', toggleTheme);

    els.fileInput.addEventListener('change', function () {
      const file = els.fileInput.files && els.fileInput.files[0];
      openFileObject(file);
      els.fileInput.value = '';
    });

    els.selChartTheme.addEventListener('change', function () {
      state.chartTheme = els.selChartTheme.value;
      storageSet('chartTheme', state.chartTheme);
      configureMermaid();
      renderPreview();
    });

    els.chkFitWidth.addEventListener('change', function () {
      state.fitWidth = els.chkFitWidth.checked;
      storageSet('fitWidth', state.fitWidth);
      applyFitWidth();
    });

    els.layoutSwitch.addEventListener('click', function (e) {
      const btn = e.target.closest('button[data-layout]');
      if (btn) applyLayout(btn.dataset.layout);
    });

    $('#btn-insert').addEventListener('click', function () {
      if (state.layout === 'preview') setLayoutSplitForInsert();
      const cursor = editor.getCursor();
      const before = editor.getLine(cursor.line).slice(0, cursor.ch);
      const prefix = before.trim() === '' && cursor.ch === 0 ? '' : '\n';
      editor.replaceSelection(prefix + FLOWCHART_TEMPLATE, 'end');
      editor.focus();
      showToast('已插入流程图模板，可在左侧直接修改');
    });

    // 分隔条拖动
    els.divider.addEventListener('pointerdown', function (e) {
      if (window.innerWidth <= 860) return;
      e.preventDefault();
      const mainRect = $('#main').getBoundingClientRect();
      document.body.classList.add('resizing');
      try { els.divider.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }

      function onMove(ev) {
        let ratio = (ev.clientX - mainRect.left) / mainRect.width;
        ratio = Math.max(0.22, Math.min(0.78, ratio));
        state.splitRatio = ratio;
        applySplitRatio();
      }
      function onUp(ev) {
        document.body.classList.remove('resizing');
        els.divider.removeEventListener('pointermove', onMove);
        els.divider.removeEventListener('pointerup', onUp);
        els.divider.removeEventListener('pointercancel', onUp);
        try { els.divider.releasePointerCapture(ev.pointerId); } catch (err) { /* ignore */ }
        storageSet('splitRatio', state.splitRatio);
        editor.refresh();
      }
      els.divider.addEventListener('pointermove', onMove);
      els.divider.addEventListener('pointerup', onUp);
      els.divider.addEventListener('pointercancel', onUp);
    });

    // 全局快捷键
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lb.isOpen) {
        e.preventDefault();
        closeLightbox();
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        saveMarkdown();
      } else if (key === 'o') {
        e.preventDefault();
        els.fileInput.click();
      }
    });

    // 拖拽打开文件
    let dragDepth = 0;
    function hasFiles(e) {
      return e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') !== -1;
    }
    document.addEventListener('dragenter', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth++;
      document.body.classList.add('dragover');
    });
    document.addEventListener('dragover', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });
    document.addEventListener('dragleave', function (e) {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) document.body.classList.remove('dragover');
    });
    document.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth = 0;
      document.body.classList.remove('dragover');
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) openFileObject(file);
    });

    window.addEventListener('beforeunload', function () {
      try { storageSet('content', editor.getValue()); } catch (err) { /* ignore */ }
    });
  }

  function setLayoutSplitForInsert() {
    applyLayout('split');
  }

  /* ------------------------------------------------------------------------
     初始化
     ------------------------------------------------------------------------ */

  function init() {
    // 恢复界面设置
    applyTheme();
    applySplitRatio();
    document.body.dataset.layout = state.layout;
    $$('button', els.layoutSwitch).forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.layout === state.layout);
    });
    els.selChartTheme.value = state.chartTheme;
    els.chkFitWidth.checked = !!state.fitWidth;

    // 初始化编辑器
    const saved = storageGet('content', null);
    const isFirstRun = (typeof saved !== 'string');
    if (!state.filename) state.filename = isFirstRun ? '示例文档.md' : DEFAULT_FILENAME;
    updateStatusFile();
    const initialContent = isFirstRun ? getDemoDoc() : saved;

    editor = CodeMirror(els.editorHost, {
      value: initialContent,
      mode: 'gfm',
      theme: 'default',
      lineNumbers: true,
      lineWrapping: true,
      indentUnit: 2,
      tabSize: 2,
      autoCloseBrackets: true,
      matchBrackets: true,
      styleActiveLine: false,
      extraKeys: {
        'Cmd-/': 'toggleComment',
        'Ctrl-/': 'toggleComment',
        Tab: function (cm) {
          if (cm.somethingSelected()) cm.indentSelection('add');
          else cm.replaceSelection('  ', 'end');
        },
        'Shift-Tab': function (cm) { cm.indentSelection('subtract'); },
      },
    });

    const scheduleRender = debounce(renderPreview, 180);
    editor.on('change', function () {
      scheduleRender();
      scheduleAutosave();
    });

    configureMermaid();
    renderPreview();
    bindEvents();

    requestAnimationFrame(function () { editor.refresh(); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
