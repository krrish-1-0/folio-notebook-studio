/* Folio Studio — Data Store, Nested Folders, Unlimited Notebooks & Pages */
window.Folio = window.Folio || {};

(function (F) {
  'use strict';

  const STORAGE_KEY = 'folio_studio_project_v2';

  F.COVER_COLORS = [
    { name: 'Forest Emerald', hex: '#2f5241' },
    { name: 'Terracotta', hex: '#944334' },
    { name: 'Royal Indigo', hex: '#2d3f63' },
    { name: 'Ochre Gold', hex: '#9c7129' },
    { name: 'Plum Berry', hex: '#63324f' },
    { name: 'Deep Teal', hex: '#255259' },
    { name: 'Espresso', hex: '#4a3529' },
    { name: 'Dusty Rose', hex: '#8c4c58' },
    { name: 'Olive Sage', hex: '#4f5d3b' },
    { name: 'Charcoal', hex: '#33363c' }
  ];

  F.FOLDER_COLORS = [
    '#d4a857', '#5d9b79', '#d1735a', '#6b8ec2', '#b074a8', '#52a3a3', '#c9884c', '#8a9a5b'
  ];

  F.PAPER_TINTS = [
    { id: 'cream', name: 'Warm Cream', swatch: '#f4edd9', desc: 'Soft ivory' },
    { id: 'sage', name: 'Sage Mist', swatch: '#e7efe4', desc: 'Calming green' },
    { id: 'sepia', name: 'Parchment', swatch: '#ecdfc6', desc: 'Vintage warm' },
    { id: 'blush', name: 'Blush Cotton', swatch: '#f3e8e5', desc: 'Soft rose' },
    { id: 'sky', name: 'Sky Mist', swatch: '#e6eef4', desc: 'Cool muted' },
    { id: 'midnight', name: 'Midnight Ink', swatch: '#22262c', desc: 'Night eye-care' }
  ];

  F.PAPER_STYLES = [
    { id: 'ruled', name: 'Ruled' },
    { id: 'wide', name: 'Wide Ruled' },
    { id: 'dots', name: 'Dot Grid' },
    { id: 'grid', name: 'Graph' },
    { id: 'blank', name: 'Blank' }
  ];

  F.DESK_THEMES = [
    { id: 'walnut', name: 'Warm Walnut', swatch: '#2b241e' },
    { id: 'sage-felt', name: 'Sage Felt', swatch: '#2a332d' },
    { id: 'linen', name: 'Soft Linen', swatch: '#cfc4b2' },
    { id: 'slate', name: 'Slate Dusk', swatch: '#232933' },
    { id: 'terracotta', name: 'Clay Studio', swatch: '#3b2824' }
  ];

  F.STICKY_COLORS = ['#f6e394', '#cce6c3', '#f5c7c2', '#c8def2'];

  F.uid = () => 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  F.todayStr = () => new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  F.escapeHtml = (str) => String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  F.createBlankPage = (title = '') => ({
    id: F.uid(),
    title,
    date: F.todayStr(),
    bookmarked: false,
    stickies: [],
    blocks: [],
    strokes: []
  });

  function createStarterState() {
    const now = Date.now();
    const fPersonal = F.uid();
    const fStudy = F.uid();
    const fWork = F.uid();
    const fTravelSub = F.uid();

    const nbJournal = F.uid();
    const nbSketch = F.uid();
    const nbMath = F.uid();
    const nbPhysics = F.uid();
    const nbRoadmap = F.uid();
    const nbTravel = F.uid();

    return {
      settings: {
        desk: 'walnut',
        sound: true,
        spreadMode: window.innerWidth >= 1024,
        view: 'explorer', // 'explorer' | 'notebook'
        fmViewMode: 'grid', // 'grid' | 'list'
        fmSortBy: 'name'
      },
      currentFolderId: null, // null = Root ("My Library")
      folderHistory: [],
      activeNotebookId: nbJournal,
      currentPageIndex: 0,
      folders: [
        { id: fPersonal, parentId: null, name: 'Personal Journals', color: '#d4a857', expanded: true, updatedAt: now },
        { id: fStudy, parentId: null, name: 'Study & College', color: '#5d9b79', expanded: true, updatedAt: now - 10000 },
        { id: fWork, parentId: null, name: 'Work & Projects', color: '#6b8ec2', expanded: false, updatedAt: now - 20000 },
        { id: fTravelSub, parentId: fPersonal, name: 'Travel Diaries', color: '#d1735a', expanded: false, updatedAt: now - 5000 }
      ],
      notebooks: [
        {
          id: nbJournal,
          folderId: fPersonal,
          name: 'Daily Reflections',
          coverColor: '#2f5241',
          paperTint: 'cream',
          paperStyle: 'ruled',
          binding: 'stitched',
          font: "'Lora', Georgia, serif",
          updatedAt: now,
          pages: [
            {
              id: F.uid(),
              title: 'Write Anywhere on This Page',
              date: F.todayStr(),
              bookmarked: true,
              stickies: [
                { id: F.uid(), color: '#f6e394', text: 'Click ANY empty spot on the page to start typing right there!' }
              ],
              blocks: [
                {
                  id: F.uid(),
                  x: 52,
                  y: 8,
                  width: 390,
                  html: '<div><b>Welcome to Folio Studio.</b> Click anywhere on this ruled sheet — top, middle, or bottom — to place your cursor and write freely like real paper.</div>'
                },
                {
                  id: F.uid(),
                  x: 52,
                  y: 136,
                  width: 380,
                  html: '<div>• Hover any text block to <b>drag & move</b> it anywhere.<br>• Switch to <b>Pen</b> or <b>Highlighter</b> in the toolbar to draw directly on the page.<br>• Use the <b>File Manager</b> to nest unlimited folders & notebooks.</div>'
                }
              ],
              strokes: []
            },
            {
              id: F.uid(),
              title: 'Freeform Notes & Checklist',
              date: F.todayStr(),
              bookmarked: false,
              stickies: [],
              blocks: [
                {
                  id: F.uid(),
                  x: 52,
                  y: 8,
                  width: 370,
                  html: '<div class="nb-check-row"><span class="nb-check-box" contenteditable="false"></span><span class="nb-check-text">Click below to add a note anywhere</span></div><div class="nb-check-row checked"><span class="nb-check-box" contenteditable="false">✓</span><span class="nb-check-text">Try Pen mode to sketch in the margin</span></div>'
                },
                {
                  id: F.uid(),
                  x: 110,
                  y: 168,
                  width: 280,
                  html: '<div><i>Side note placed right in the middle of the page — drag me anywhere!</i></div>'
                }
              ],
              strokes: []
            }
          ]
        },
        {
          id: nbSketch,
          folderId: fPersonal,
          name: 'Evening Ideas',
          coverColor: '#8c4c58',
          paperTint: 'blush',
          paperStyle: 'dots',
          binding: 'stitched',
          font: "'Caveat', cursive",
          updatedAt: now - 15000,
          pages: [
            {
              id: F.uid(),
              title: 'Quick Sparks',
              date: F.todayStr(),
              bookmarked: false,
              stickies: [],
              blocks: [{ id: F.uid(), x: 36, y: 16, width: 340, html: '<div>Dot-grid pages are great for freeform brainstorming and pen sketches.</div>' }],
              strokes: []
            },
            F.createBlankPage()
          ]
        },
        {
          id: nbTravel,
          folderId: fTravelSub,
          name: 'Himachal Trip Log',
          coverColor: '#944334',
          paperTint: 'sepia',
          paperStyle: 'ruled',
          binding: 'stitched',
          font: "'Kalam', cursive",
          updatedAt: now - 18000,
          pages: [
            {
              id: F.uid(),
              title: 'Packing & Route',
              date: F.todayStr(),
              bookmarked: false,
              stickies: [],
              blocks: [{ id: F.uid(), x: 52, y: 8, width: 350, html: '<div>Stored inside <b>Personal Journals / Travel Diaries</b> — nested folders work just like a real file manager!</div>' }],
              strokes: []
            },
            F.createBlankPage()
          ]
        },
        {
          id: nbMath,
          folderId: fStudy,
          name: 'Calculus & Graphs',
          coverColor: '#255259',
          paperTint: 'sage',
          paperStyle: 'grid',
          binding: 'spiral',
          font: "'Inter', sans-serif",
          updatedAt: now - 30000,
          pages: [
            {
              id: F.uid(),
              title: 'Unit 1 — Derivatives',
              date: F.todayStr(),
              bookmarked: true,
              stickies: [],
              blocks: [{ id: F.uid(), x: 36, y: 16, width: 360, html: '<div>Graph paper + Spiral wire binding + Pen tool for drawing curves anywhere.</div>' }],
              strokes: []
            },
            F.createBlankPage()
          ]
        },
        {
          id: nbPhysics,
          folderId: fStudy,
          name: 'Physics Lab Book',
          coverColor: '#63324f',
          paperTint: 'cream',
          paperStyle: 'ruled',
          binding: 'spiral',
          font: "'Lora', Georgia, serif",
          updatedAt: now - 40000,
          pages: [F.createBlankPage('Experiment 01'), F.createBlankPage()]
        },
        {
          id: nbRoadmap,
          folderId: fWork,
          name: 'Product Roadmap',
          coverColor: '#2d3f63',
          paperTint: 'sky',
          paperStyle: 'dots',
          binding: 'stitched',
          font: "'Inter', sans-serif",
          updatedAt: now - 50000,
          pages: [
            {
              id: F.uid(),
              title: 'Quarterly Milestones',
              date: F.todayStr(),
              bookmarked: true,
              stickies: [],
              blocks: [{ id: F.uid(), x: 36, y: 16, width: 360, html: '<div><b>Q1 Objectives</b><br>1. Launch modular notebook studio<br>2. Collect user feedback</div>' }],
              strokes: []
            },
            F.createBlankPage()
          ]
        }
      ]
    };
  }

  let saveTimer = null;

  F.loadState = function () {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.folders) && Array.isArray(parsed.notebooks)) {
          F.state = parsed;
          return F.state;
        }
      }
    } catch (e) { /* fallback */ }
    F.state = createStarterState();
    return F.state;
  };

  F.persistState = function () {
    F.state._updatedAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(F.state));
    } catch (e) { /* ignore quota */ }
    if (F.broadcastStateUpdate) F.broadcastStateUpdate();
    if (F.scheduleCloudPush) F.scheduleCloudPush();
    const ind = document.getElementById('save-indicator');
    if (ind && (!F.cloudConfig || !F.cloudConfig.apiUrl)) {
      ind.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> Saved';
    }
  };

  F.scheduleSave = function () {
    const ind = document.getElementById('save-indicator');
    if (ind) ind.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-300"></span> Saving...';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(F.persistState, 320);
  };

  F.getFolderById = (id) => F.state.folders.find(f => f.id === id) || null;
  F.getNotebookById = (id) => F.state.notebooks.find(n => n.id === id) || F.state.notebooks[0] || null;

  F.getFolderPath = function (folderId) {
    const path = [];
    let cur = F.getFolderById(folderId);
    let guard = 0;
    while (cur && guard < 30) {
      path.unshift(cur);
      cur = cur.parentId ? F.getFolderById(cur.parentId) : null;
      guard++;
    }
    return path;
  };

  F.isDescendantFolder = function (candidateId, ancestorId) {
    if (!candidateId || !ancestorId) return false;
    if (candidateId === ancestorId) return true;
    let cur = F.getFolderById(candidateId);
    let guard = 0;
    while (cur && guard < 30) {
      if (cur.parentId === ancestorId) return true;
      cur = cur.parentId ? F.getFolderById(cur.parentId) : null;
      guard++;
    }
    return false;
  };

  F.countFolderItems = function (folderId) {
    const subCount = F.state.folders.filter(f => f.parentId === folderId).length;
    const nbCount = F.state.notebooks.filter(n => n.folderId === folderId).length;
    return { subCount, nbCount, total: subCount + nbCount };
  };

  F.ensurePageExists = function (nb, idx) {
    while (nb.pages.length <= idx) {
      nb.pages.push(F.createBlankPage());
    }
  };
})(window.Folio);
