/* Folio Studio — Real Notebook Engine (Write Anywhere + Freehand Pen/Highlighter + 3D Page Flip) */
window.Folio = window.Folio || {};

(function (F) {
  'use strict';

  let activeSide = 'left';
  let activeBlockEl = null;
  let activeTool = 'type'; // 'type' | 'pen' | 'highlighter' | 'eraser' | 'line' | 'rect' | 'circle' | 'arrow'
  let activeInkColor = '#2b2520';
  let activeBrushSize = 2.6;
  let strokeRedoStack = { left: [], right: [] };
  let indexFilter = 'all';

  F.isSpreadActive = () => F.state.settings.spreadMode && window.innerWidth >= 900;

  F.openNotebook = function (nbId, pageIdx = 0) {
    const nb = F.getNotebookById(nbId);
    if (!nb) return;
    F.state.activeNotebookId = nb.id;
    F.state.currentPageIndex = pageIdx;
    F.state.settings.view = 'notebook';
    F.persistState();
    F.renderAll();
  };

  F.getActiveNotebook = () => F.getNotebookById(F.state.activeNotebookId);

  F.getPageForSide = function (side) {
    const nb = F.getActiveNotebook();
    if (!nb) return null;
    const idx = side === 'right' && F.isSpreadActive() ? F.state.currentPageIndex + 1 : F.state.currentPageIndex;
    F.ensurePageExists(nb, idx);
    return nb.pages[idx];
  };

  F.renderNotebook = function () {
    const nb = F.getActiveNotebook();
    if (!nb) return;

    const folder = nb.folderId ? F.getFolderById(nb.folderId) : null;
    const spread = F.isSpreadActive();

    document.getElementById('crumb-folder').textContent = folder ? folder.name : 'My Library';
    document.getElementById('crumb-notebook').textContent = nb.name;

    const stage = document.getElementById('notebook-stage');
    const cover = document.getElementById('book-cover');
    stage.setAttribute('data-paper', nb.paperTint || 'cream');
    cover.style.setProperty('--cover-color', nb.coverColor || '#2f5241');
    cover.setAttribute('data-paper-style', nb.paperStyle || 'ruled');
    cover.style.setProperty('--page-font', nb.font || "'Lora', Georgia, serif");
    document.getElementById('select-font').value = nb.font || "'Lora', Georgia, serif";

    const pageRight = document.getElementById('page-right');
    if (spread) {
      cover.classList.remove('single-mode');
      pageRight.classList.remove('hidden');
      document.getElementById('spread-label').textContent = 'Spread';
      if (F.state.currentPageIndex % 2 !== 0) {
        F.state.currentPageIndex = Math.max(0, F.state.currentPageIndex - 1);
      }
      F.ensurePageExists(nb, F.state.currentPageIndex + 1);
    } else {
      cover.classList.add('single-mode');
      pageRight.classList.add('hidden');
      document.getElementById('spread-label').textContent = 'Single';
      F.ensurePageExists(nb, F.state.currentPageIndex);
    }

    // Spine binding
    const spine = document.getElementById('spine-gutter');
    if (nb.binding === 'spiral') {
      spine.className = 'spine-gutter';
      spine.innerHTML = Array.from({ length: 14 }, () => '<div class="spiral-ring"></div>').join('');
    } else {
      spine.className = 'spine-gutter spine-stitched';
      spine.innerHTML = '';
    }

    const leftIdx = F.state.currentPageIndex;
    renderPageSide('left', nb.pages[leftIdx], leftIdx, nb);
    if (spread) {
      renderPageSide('right', nb.pages[leftIdx + 1], leftIdx + 1, nb);
    }

    // Bottom Page Navigation
    document.getElementById('btn-prev-page').disabled = leftIdx === 0;
    const jumpInput = document.getElementById('jump-page-input');
    jumpInput.value = leftIdx + 1;
    jumpInput.max = nb.pages.length;
    document.getElementById('total-pages-label').textContent = `of ${nb.pages.length}`;

    const isAtEnd = spread ? (leftIdx + 2 >= nb.pages.length) : (leftIdx + 1 >= nb.pages.length);
    document.getElementById('next-page-text').textContent = isAtEnd ? 'New Page' : 'Next';

    F.updateWordCount();
    F.renderPageIndexDrawer();
    updateToolModeUI();
  };

  function renderPageSide(side, page, idx, nb) {
    document.getElementById(`title-${side}`).value = page.title || '';
    document.getElementById(`date-${side}`).value = page.date || '';
    document.getElementById(`ribbon-${side}`).classList.toggle('bookmarked', !!page.bookmarked);
    document.getElementById(`footer-num-${side}`).textContent = `Page ${idx + 1}`;

    if (side === 'left') {
      document.getElementById('footer-nb-left').textContent = nb.name;
    } else {
      const styleObj = F.PAPER_STYLES.find(s => s.id === nb.paperStyle);
      document.getElementById('footer-meta-right').textContent = styleObj ? styleObj.name : 'Ruled';
    }

    renderStickies(side, page);
    renderBlocks(side, page);
    requestAnimationFrame(() => redrawCanvas(side, page));
  }

  /* ---- WRITE ANYWHERE: FREEFORM TEXT BLOCKS ---- */
  function renderBlocks(side, page) {
    const layer = document.getElementById(`blocks-${side}`);
    layer.innerHTML = '';
    if (!Array.isArray(page.blocks)) page.blocks = [];

    page.blocks.forEach(block => {
      layer.appendChild(createBlockElement(side, page, block));
    });
  }

  function createBlockElement(side, page, block) {
    const wrap = document.createElement('div');
    wrap.className = 'free-block';
    wrap.style.left = `${block.x}px`;
    wrap.style.top = `${block.y}px`;
    if (block.width) wrap.style.width = `${block.width}px`;

    wrap.innerHTML = `
      <div class="block-controls">
        <span class="block-drag-handle" title="Drag to move anywhere on page">⠿ Move</span>
        <button type="button" class="block-del-btn hover:text-red-300 px-1" title="Delete text block">×</button>
      </div>
      <div class="block-editor" contenteditable="true" spellcheck="true" data-placeholder="Type here...">${block.html || ''}</div>
    `;

    const editor = wrap.querySelector('.block-editor');
    const handle = wrap.querySelector('.block-drag-handle');
    const delBtn = wrap.querySelector('.block-del-btn');

    editor.addEventListener('focus', () => {
      activeSide = side;
      activeBlockEl = editor;
    });

    editor.addEventListener('input', () => {
      block.html = editor.innerHTML;
      const nb = F.getActiveNotebook();
      if (nb) nb.updatedAt = Date.now();
      F.updateWordCount();
      F.scheduleSave();
    });

    // Clean up completely empty untouched blocks on blur
    editor.addEventListener('blur', () => {
      setTimeout(() => {
        if (!editor.textContent.trim() && !editor.querySelector('.nb-check-row')) {
          page.blocks = page.blocks.filter(b => b.id !== block.id);
          wrap.remove();
          F.scheduleSave();
        }
      }, 150);
    });

    // Interactive checklist toggle
    editor.addEventListener('click', (e) => {
      const box = e.target.closest('.nb-check-box');
      if (box) {
        const row = box.closest('.nb-check-row');
        row.classList.toggle('checked');
        box.textContent = row.classList.contains('checked') ? '✓' : '';
        block.html = editor.innerHTML;
        F.scheduleSave();
      }
    });

    // Delete block
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      page.blocks = page.blocks.filter(b => b.id !== block.id);
      wrap.remove();
      F.updateWordCount();
      F.persistState();
    });

    // Drag block anywhere on the page
    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = block.x;
      const origY = block.y;
      const surface = document.getElementById(`surface-${side}`);

      function onMove(ev) {
        const nx = Math.max(8, Math.min(surface.clientWidth - 110, origX + (ev.clientX - startX)));
        const ny = Math.max(0, origY + (ev.clientY - startY));
        block.x = Math.round(nx);
        block.y = Math.round(ny);
        wrap.style.left = `${block.x}px`;
        wrap.style.top = `${block.y}px`;
      }
      function onUp() {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        F.persistState();
      }
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    return wrap;
  }

  function handleSurfaceClick(side, e) {
    if (activeTool !== 'type') return;
    if (e.target.closest('.free-block')) return; // clicking inside existing block

    const surface = document.getElementById(`surface-${side}`);
    const rect = surface.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top + surface.scrollTop;

    const nb = F.getActiveNotebook();
    const lineH = nb && nb.paperStyle === 'wide' ? 38 : 32;
    const snappedY = Math.max(0, Math.floor(clickY / lineH) * lineH);
    const maxW = Math.max(180, surface.clientWidth - clickX - 18);
    const xPos = Math.max(12, Math.min(clickX, surface.clientWidth - 160));

    const page = F.getPageForSide(side);
    const newBlock = {
      id: F.uid(),
      x: Math.round(xPos),
      y: snappedY,
      width: Math.min(360, Math.round(maxW)),
      html: ''
    };
    page.blocks.push(newBlock);

    const layer = document.getElementById(`blocks-${side}`);
    const el = createBlockElement(side, page, newBlock);
    layer.appendChild(el);
    const ed = el.querySelector('.block-editor');
    activeSide = side;
    activeBlockEl = ed;
    ed.focus();
  }

  /* ---- FREEHAND PEN / HIGHLIGHTER / ERASER CANVAS ---- */
  function redrawCanvas(side, page) {
    const canvas = document.getElementById(`ink-${side}`);
    const surface = document.getElementById(`surface-${side}`);
    if (!canvas || !surface) return;

    const w = surface.clientWidth;
    const h = Math.max(surface.clientHeight, 620);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!page || !Array.isArray(page.strokes)) return;

    page.strokes.forEach(st => {
      if (!st.points || st.points.length < 2) return;
      ctx.save();
      ctx.beginPath();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.size;
      ctx.globalAlpha = st.alpha || 1;

      const shape = st.shape || 'freehand';
      const p0 = st.points[0];
      const p1 = st.points[st.points.length - 1];
      const x0 = p0.x * w, y0 = p0.y * h;
      const x1 = p1.x * w, y1 = p1.y * h;

      if (shape === 'line') {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
      } else if (shape === 'rect') {
        ctx.rect(x0, y0, x1 - x0, y1 - y0);
      } else if (shape === 'circle') {
        const rx = Math.abs(x1 - x0) / 2;
        const ry = Math.abs(y1 - y0) / 2;
        ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      } else if (shape === 'arrow') {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        const angle = Math.atan2(y1 - y0, x1 - x0);
        const head = Math.max(10, st.size * 3.8);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(angle - Math.PI / 6), y1 - head * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(angle + Math.PI / 6), y1 - head * Math.sin(angle + Math.PI / 6));
      } else {
        ctx.moveTo(x0, y0);
        for (let i = 1; i < st.points.length; i++) {
          ctx.lineTo(st.points[i].x * w, st.points[i].y * h);
        }
      }
      ctx.stroke();
      ctx.restore();
    });
  }

  function bindCanvasDrawing(side) {
    const canvas = document.getElementById(`ink-${side}`);
    let drawing = false;
    let currentStroke = null;
    const shapeTools = ['line', 'rect', 'circle', 'arrow'];

    function getPt(e) {
      const r = canvas.getBoundingClientRect();
      const src = (e.touches && e.touches[0]) ? e.touches[0] : (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0] : e;
      return {
        x: Math.max(0, Math.min(1, (src.clientX - r.left) / (r.width || 1))),
        y: Math.max(0, Math.min(1, (src.clientY - r.top) / (r.height || 1)))
      };
    }

    function start(e) {
      if (activeTool === 'type') return;
      e.preventDefault();
      activeSide = side;
      drawing = true;
      const page = F.getPageForSide(side);
      if (!Array.isArray(page.strokes)) page.strokes = [];
      const pt = getPt(e);

      if (activeTool === 'eraser') {
        eraseNear(page, pt);
        redrawCanvas(side, page);
        return;
      }

      strokeRedoStack[side] = [];
      const isShape = shapeTools.includes(activeTool);
      currentStroke = {
        shape: isShape ? activeTool : 'freehand',
        color: activeTool === 'highlighter' ? '#e8c547' : activeInkColor,
        size: activeTool === 'highlighter' ? Math.max(12, activeBrushSize * 5) : activeBrushSize,
        alpha: activeTool === 'highlighter' ? 0.34 : 0.94,
        points: isShape ? [pt, pt] : [pt]
      };
      page.strokes.push(currentStroke);
    }

    function move(e) {
      if (!drawing) return;
      e.preventDefault();
      const page = F.getPageForSide(side);
      const pt = getPt(e);

      if (activeTool === 'eraser') {
        eraseNear(page, pt);
        redrawCanvas(side, page);
        return;
      }
      if (currentStroke) {
        if (currentStroke.shape && currentStroke.shape !== 'freehand') {
          currentStroke.points[1] = pt;
        } else {
          currentStroke.points.push(pt);
        }
        redrawCanvas(side, page);
      }
    }

    function end() {
      if (!drawing) return;
      drawing = false;
      currentStroke = null;
      F.scheduleSave();
    }

    function eraseNear(page, pt) {
      const thresh = 0.04;
      page.strokes = page.strokes.filter(st =>
        !st.points.some(p => Math.hypot(p.x - pt.x, p.y - pt.y) < thresh)
      );
    }

    canvas.addEventListener('mousedown', start);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', end);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    canvas.addEventListener('touchend', end, { passive: true });
    canvas.addEventListener('touchcancel', end, { passive: true });
  }

  F.undoInk = function () {
    const page = F.getPageForSide(activeSide);
    if (!page || !Array.isArray(page.strokes) || !page.strokes.length) return F.showToast('Nothing to undo');
    strokeRedoStack[activeSide].push(page.strokes.pop());
    redrawCanvas(activeSide, page);
    F.scheduleSave();
  };

  F.redoInk = function () {
    const page = F.getPageForSide(activeSide);
    if (!page || !strokeRedoStack[activeSide] || !strokeRedoStack[activeSide].length) return F.showToast('Nothing to redo');
    if (!Array.isArray(page.strokes)) page.strokes = [];
    page.strokes.push(strokeRedoStack[activeSide].pop());
    redrawCanvas(activeSide, page);
    F.scheduleSave();
  };

  F.clearPageInk = function () {
    const page = F.getPageForSide(activeSide);
    if (!page || !Array.isArray(page.strokes) || !page.strokes.length) return F.showToast('Page has no drawings');
    strokeRedoStack[activeSide] = [];
    page.strokes = [];
    redrawCanvas(activeSide, page);
    F.scheduleSave();
    F.showToast('Cleared drawings on this page');
  };

  F.exportDrawingPng = function () {
    const canvas = document.getElementById(`ink-${activeSide}`);
    if (!canvas) return;
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext('2d');
    ctx.fillStyle = getComputedStyle(document.getElementById('notebook-stage')).getPropertyValue('--paper-bg') || '#f4edd9';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0);
    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `folio-drawing-page-${(F.state.currentPageIndex || 0) + 1}.png`;
    a.click();
    F.showToast('Drawing saved as PNG!');
  };

  F.setBrushSize = function (size) {
    activeBrushSize = Math.max(1, Math.min(20, Number(size) || 2.6));
  };

  F.setCustomInkColor = function (hex) {
    if (hex) activeInkColor = hex;
  };

  function updateToolModeUI() {
    document.querySelectorAll('.tool-mode-btn').forEach(btn => {
      const isAct = btn.dataset.tool === activeTool;
      btn.className = `tool-mode-btn px-2 py-1 rounded text-xs flex items-center gap-1 transition ${
        isAct ? 'bg-[#c9a25e] text-[#1f1913] font-semibold' : 'text-[#d8ccb8] hover:bg-white/10'
      }`;
    });
    ['left', 'right'].forEach(side => {
      const s = document.getElementById(`surface-${side}`);
      if (s) s.classList.toggle('draw-mode', activeTool !== 'type');
    });
    const hint = document.getElementById('write-anywhere-hint');
    if (hint) {
      hint.textContent = activeTool === 'type'
        ? 'Click anywhere on page to write'
        : activeTool === 'eraser' ? 'Drag over ink to erase' : 'Draw freely on the page';
    }
  }

  /* ---- STICKY NOTES ---- */
  function renderStickies(side, page) {
    const rack = document.getElementById(`sticky-${side}`);
    rack.innerHTML = '';
    if (!page.stickies || !page.stickies.length) return;

    page.stickies.forEach(st => {
      const card = document.createElement('div');
      card.className = 'sticky-note';
      card.style.background = st.color || '#f6e394';
      card.innerHTML = `
        <button class="sticky-del absolute top-1 right-1.5 text-black/45 hover:text-black/90 text-xs font-bold leading-none" title="Remove">×</button>
        <textarea placeholder="Quick reminder...">${F.escapeHtml(st.text || '')}</textarea>
      `;
      const ta = card.querySelector('textarea');
      const autoGrow = () => { ta.style.height = 'auto'; ta.style.height = Math.max(54, ta.scrollHeight) + 'px'; };
      ta.addEventListener('input', () => { st.text = ta.value; autoGrow(); F.scheduleSave(); });
      setTimeout(autoGrow, 0);
      card.querySelector('.sticky-del').addEventListener('click', () => {
        page.stickies = page.stickies.filter(x => x.id !== st.id);
        F.persistState();
        renderStickies(side, page);
      });
      rack.appendChild(card);
    });
  }

  /* ---- 3D PAGE FLIP ---- */
  function triggerFlip(direction, cb) {
    const overlay = document.getElementById('flip-overlay');
    overlay.classList.remove('flip-next', 'flip-prev');
    void overlay.offsetWidth;
    overlay.classList.add(direction === 'next' ? 'flip-next' : 'flip-prev');
    F.playPageSound();
    setTimeout(cb, 220);
    setTimeout(() => overlay.classList.remove('flip-next', 'flip-prev'), 580);
  }

  F.goNextPage = function () {
    const nb = F.getActiveNotebook();
    if (!nb) return;
    const step = F.isSpreadActive() ? 2 : 1;
    const target = F.state.currentPageIndex + step;
    const adding = target >= nb.pages.length;
    triggerFlip('next', () => {
      F.state.currentPageIndex = target;
      F.ensurePageExists(nb, F.isSpreadActive() ? target + 1 : target);
      F.persistState();
      F.renderNotebook();
      F.renderSidebarTree();
      if (adding) F.showToast(`Added Page ${F.state.currentPageIndex + 1}`);
    });
  };

  F.goPrevPage = function () {
    if (F.state.currentPageIndex <= 0) return;
    const step = F.isSpreadActive() ? 2 : 1;
    triggerFlip('prev', () => {
      F.state.currentPageIndex = Math.max(0, F.state.currentPageIndex - step);
      F.persistState();
      F.renderNotebook();
    });
  };

  F.jumpToPage = function (idx) {
    const nb = F.getActiveNotebook();
    if (!nb) return;
    const clamped = Math.max(0, Math.min(nb.pages.length - 1, idx));
    const target = F.isSpreadActive() ? (clamped % 2 === 0 ? clamped : clamped - 1) : clamped;
    if (target === F.state.currentPageIndex) return;
    triggerFlip(target > F.state.currentPageIndex ? 'next' : 'prev', () => {
      F.state.currentPageIndex = target;
      F.persistState();
      F.renderNotebook();
    });
  };

  F.addBlankPageAtEnd = function () {
    const nb = F.getActiveNotebook();
    if (!nb) return;
    const newIndex = nb.pages.length;
    nb.pages.push(F.createBlankPage());
    if (F.isSpreadActive() && nb.pages.length % 2 !== 0) nb.pages.push(F.createBlankPage());
    triggerFlip('next', () => {
      F.state.currentPageIndex = F.isSpreadActive() ? Math.max(0, nb.pages.length - 2) : newIndex;
      F.persistState();
      F.renderNotebook();
      F.renderSidebarTree();
      F.showToast(`Created Page ${newIndex + 1}`);
    });
  };

  F.updateWordCount = function () {
    const nb = F.getActiveNotebook();
    if (!nb) return;
    const pages = [F.getPageForSide('left')];
    if (F.isSpreadActive()) pages.push(F.getPageForSide('right'));
    const tmp = document.createElement('div');
    let text = '';
    pages.forEach(p => {
      if (!p || !p.blocks) return;
      p.blocks.forEach(b => { tmp.innerHTML = b.html || ''; text += ' ' + (tmp.textContent || ''); });
    });
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    document.getElementById('word-count-badge').textContent = `${words} words · ${nb.pages.length}p`;
  };

  /* ---- PAGE INDEX DRAWER ---- */
  F.renderPageIndexDrawer = function () {
    const nb = F.getActiveNotebook();
    if (!nb) return;
    document.getElementById('index-nb-subtitle').textContent = `${nb.name} · ${nb.pages.length} pages`;
    const list = document.getElementById('page-index-list');
    list.innerHTML = '';

    const pages = nb.pages.map((p, idx) => ({ p, idx })).filter(({ p }) => indexFilter === 'all' || p.bookmarked);
    if (!pages.length) {
      list.innerHTML = '<div class="text-center py-8 text-xs opacity-60">No bookmarked pages yet.</div>';
      return;
    }

    const tmp = document.createElement('div');
    pages.forEach(({ p, idx }) => {
      const isCur = F.isSpreadActive() ? (idx === F.state.currentPageIndex || idx === F.state.currentPageIndex + 1) : idx === F.state.currentPageIndex;
      let plain = '';
      (p.blocks || []).forEach(b => { tmp.innerHTML = b.html || ''; plain += ' ' + (tmp.textContent || ''); });
      const snippet = plain.trim().slice(0, 68) || ((p.strokes && p.strokes.length) ? 'Hand-drawn sketch' : 'Blank page');

      const card = document.createElement('div');
      card.className = `group p-2.5 rounded-xl border cursor-pointer transition ${isCur ? 'bg-[#c9a25e]/20 border-[#c9a25e]/45' : 'bg-white/5 border-white/5 hover:bg-white/10'}`;
      card.innerHTML = `
        <div class="flex items-center justify-between gap-2 mb-1">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/30 text-[#f2d69b]">P.${idx + 1}</span>
            <span class="text-xs font-medium truncate text-[#f5ebd8]">${F.escapeHtml(p.title || 'Untitled Page')}</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            ${p.bookmarked ? '<span class="w-2 h-2 rounded-full bg-[#c44536]"></span>' : ''}
            ${nb.pages.length > 1 ? '<button class="btn-del-page opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-red-500/25 text-red-300"><i data-lucide="trash-2" class="w-3 h-3"></i></button>' : ''}
          </div>
        </div>
        <div class="text-[11px] opacity-65 line-clamp-2">${F.escapeHtml(snippet)}</div>
      `;
      card.addEventListener('click', () => { F.jumpToPage(idx); F.toggleDrawer('page-index-drawer', false); });
      const del = card.querySelector('.btn-del-page');
      if (del) {
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          nb.pages.splice(idx, 1);
          if (F.state.currentPageIndex >= nb.pages.length) F.state.currentPageIndex = Math.max(0, nb.pages.length - 1);
          F.persistState();
          F.renderNotebook();
          F.renderSidebarTree();
          F.showToast('Page deleted');
        });
      }
      list.appendChild(card);
    });
    if (window.lucide) lucide.createIcons();
  };

  /* ---- APPEARANCE DRAWER ---- */
  F.renderCustomizePanel = function () {
    const nb = F.getActiveNotebook();
    if (!nb) return;

    const coverGrid = document.getElementById('cover-color-grid');
    coverGrid.innerHTML = '';
    F.COVER_COLORS.forEach(c => {
      const active = nb.coverColor.toLowerCase() === c.hex.toLowerCase();
      const btn = document.createElement('button');
      btn.className = `h-8 rounded-lg border-2 transition hover:scale-105 ${active ? 'border-[#f3d89c] scale-105' : 'border-white/15'}`;
      btn.style.background = c.hex;
      btn.title = c.name;
      btn.addEventListener('click', () => { nb.coverColor = c.hex; F.persistState(); F.renderAll(); });
      coverGrid.appendChild(btn);
    });
    document.getElementById('custom-cover-picker').value = nb.coverColor || '#2f5241';

    const tintGrid = document.getElementById('paper-tint-grid');
    tintGrid.innerHTML = '';
    F.PAPER_TINTS.forEach(t => {
      const active = nb.paperTint === t.id;
      const btn = document.createElement('button');
      btn.className = `flex items-center gap-2 p-2 rounded-lg border text-left transition ${active ? 'border-[#c9a25e] bg-[#c9a25e]/15' : 'border-white/10 bg-white/5 hover:bg-white/10'}`;
      btn.innerHTML = `<span class="w-5 h-5 rounded-full border border-black/25 shrink-0" style="background:${t.swatch}"></span><div class="min-w-0"><div class="font-medium text-[11px] truncate text-[#f5ebd8]">${t.name}</div><div class="text-[10px] opacity-60 truncate">${t.desc}</div></div>`;
      btn.addEventListener('click', () => { nb.paperTint = t.id; F.persistState(); F.renderAll(); });
      tintGrid.appendChild(btn);
    });

    const styleGrid = document.getElementById('paper-style-grid');
    styleGrid.innerHTML = '';
    F.PAPER_STYLES.forEach(s => {
      const active = nb.paperStyle === s.id;
      const btn = document.createElement('button');
      btn.className = `py-1.5 px-2 rounded-lg border text-center transition ${active ? 'border-[#c9a25e] bg-[#c9a25e]/20 text-[#f5db9f] font-medium' : 'border-white/10 bg-white/5 hover:bg-white/10'}`;
      btn.textContent = s.name;
      btn.addEventListener('click', () => { nb.paperStyle = s.id; F.persistState(); F.renderAll(); });
      styleGrid.appendChild(btn);
    });

    document.querySelectorAll('.binding-opt').forEach(btn => {
      const active = nb.binding === btn.dataset.binding;
      btn.className = `binding-opt py-2 px-3 rounded-lg border text-center transition ${active ? 'border-[#c9a25e] bg-[#c9a25e]/20 text-[#f5db9f] font-medium' : 'border-white/10 bg-white/5 hover:bg-white/10'}`;
    });

    const deskGrid = document.getElementById('desk-theme-grid');
    deskGrid.innerHTML = '';
    F.DESK_THEMES.forEach(d => {
      const active = F.state.settings.desk === d.id;
      const btn = document.createElement('button');
      btn.className = `flex items-center gap-2 p-2 rounded-lg border text-left transition ${active ? 'border-[#c9a25e] bg-[#c9a25e]/15' : 'border-white/10 bg-white/5 hover:bg-white/10'}`;
      btn.innerHTML = `<span class="w-4 h-4 rounded-full border border-white/25 shrink-0" style="background:${d.swatch}"></span><span class="text-[11px] truncate text-[#f5ebd8]">${d.name}</span>`;
      btn.addEventListener('click', () => { F.state.settings.desk = d.id; F.persistState(); F.renderAll(); });
      deskGrid.appendChild(btn);
    });
  };

  /* ---- BIND NOTEBOOK EVENTS ---- */
  F.bindNotebookEvents = function () {
    ['left', 'right'].forEach(side => {
      document.getElementById(`surface-${side}`).addEventListener('click', (e) => handleSurfaceClick(side, e));
      bindCanvasDrawing(side);

      document.getElementById(`title-${side}`).addEventListener('input', (e) => {
        F.getPageForSide(side).title = e.target.value;
        F.scheduleSave();
      });
      document.getElementById(`date-${side}`).addEventListener('input', (e) => {
        F.getPageForSide(side).date = e.target.value;
        F.scheduleSave();
      });
      document.getElementById(`ribbon-${side}`).addEventListener('click', () => {
        const p = F.getPageForSide(side);
        p.bookmarked = !p.bookmarked;
        document.getElementById(`ribbon-${side}`).classList.toggle('bookmarked', p.bookmarked);
        F.persistState();
        F.renderPageIndexDrawer();
        F.showToast(p.bookmarked ? 'Page bookmarked' : 'Bookmark removed');
      });
    });

    document.querySelectorAll('.tool-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTool = btn.dataset.tool;
        updateToolModeUI();
      });
    });

    document.getElementById('select-font').addEventListener('change', (e) => {
      const nb = F.getActiveNotebook();
      if (!nb) return;
      nb.font = e.target.value;
      document.getElementById('book-cover').style.setProperty('--page-font', nb.font);
      F.persistState();
    });

    document.querySelectorAll('.ink-dot').forEach(dot => {
      dot.addEventListener('mousedown', (e) => e.preventDefault());
      dot.addEventListener('click', () => {
        activeInkColor = dot.dataset.ink;
        if (activeTool === 'type' && activeBlockEl) {
          activeBlockEl.focus();
          document.execCommand('foreColor', false, activeInkColor);
        } else {
          F.showToast('Pen ink color updated');
        }
      });
    });

    document.querySelectorAll('.fmt-btn').forEach(btn => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        if (activeBlockEl) {
          activeBlockEl.focus();
          document.execCommand(btn.dataset.cmd, false, null);
        }
      });
    });

    document.getElementById('btn-text-highlight').addEventListener('mousedown', (e) => e.preventDefault());
    document.getElementById('btn-text-highlight').addEventListener('click', () => {
      if (activeBlockEl) {
        activeBlockEl.focus();
        document.execCommand('hiliteColor', false, 'rgba(235, 198, 92, 0.42)');
      }
    });

    document.getElementById('btn-insert-check').addEventListener('click', () => {
      const page = F.getPageForSide(activeSide);
      const nb = F.getActiveNotebook();
      const y = page.blocks.length ? Math.min(480, page.blocks[page.blocks.length - 1].y + 64) : 16;
      const blk = {
        id: F.uid(),
        x: nb && (nb.paperStyle === 'ruled' || nb.paperStyle === 'wide') ? 52 : 28,
        y,
        width: 340,
        html: '<div class="nb-check-row"><span class="nb-check-box" contenteditable="false"></span><span class="nb-check-text">New checklist item</span></div>'
      };
      page.blocks.push(blk);
      F.persistState();
      renderBlocks(activeSide, page);
    });

    document.getElementById('btn-add-sticky').addEventListener('click', () => {
      const p = F.getPageForSide(activeSide);
      if (!p.stickies) p.stickies = [];
      p.stickies.push({ id: F.uid(), color: F.STICKY_COLORS[p.stickies.length % F.STICKY_COLORS.length], text: '' });
      F.persistState();
      renderStickies(activeSide, p);
      F.showToast('Sticky note pinned');
    });

    document.getElementById('btn-clear-ink').addEventListener('click', () => {
      const p = F.getPageForSide(activeSide);
      p.strokes = [];
      F.persistState();
      redrawCanvas(activeSide, p);
      F.showToast('Cleared pen drawings on page');
    });

    document.getElementById('btn-next-page').addEventListener('click', F.goNextPage);
    document.getElementById('btn-prev-page').addEventListener('click', F.goPrevPage);
    document.getElementById('btn-new-page-top').addEventListener('click', F.addBlankPageAtEnd);
    document.getElementById('jump-page-input').addEventListener('change', (e) => {
      const num = parseInt(e.target.value, 10);
      if (!isNaN(num)) F.jumpToPage(num - 1);
    });

    document.getElementById('filter-all-pages').addEventListener('click', () => {
      indexFilter = 'all';
      document.getElementById('filter-all-pages').className = 'flex-1 py-1 text-xs rounded-md bg-[#c9a25e]/20 text-[#f3d89c] font-medium';
      document.getElementById('filter-bookmarked-pages').className = 'flex-1 py-1 text-xs rounded-md bg-white/5 text-[#bfb3a2] hover:bg-white/10';
      F.renderPageIndexDrawer();
    });
    document.getElementById('filter-bookmarked-pages').addEventListener('click', () => {
      indexFilter = 'bookmarked';
      document.getElementById('filter-bookmarked-pages').className = 'flex-1 py-1 text-xs rounded-md bg-[#c9a25e]/20 text-[#f3d89c] font-medium';
      document.getElementById('filter-all-pages').className = 'flex-1 py-1 text-xs rounded-md bg-white/5 text-[#bfb3a2] hover:bg-white/10';
      F.renderPageIndexDrawer();
    });
    document.getElementById('btn-index-add-page').addEventListener('click', () => {
      F.addBlankPageAtEnd();
      F.toggleDrawer('page-index-drawer', false);
    });

    document.getElementById('custom-cover-picker').addEventListener('input', (e) => {
      const nb = F.getActiveNotebook();
      if (!nb) return;
      nb.coverColor = e.target.value;
      document.getElementById('book-cover').style.setProperty('--cover-color', nb.coverColor);
      F.scheduleSave();
      F.renderSidebarTree();
    });

    document.querySelectorAll('.binding-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        const nb = F.getActiveNotebook();
        if (!nb) return;
        nb.binding = btn.dataset.binding;
        F.persistState();
        F.renderAll();
      });
    });
  };
})(window.Folio);
