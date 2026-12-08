(function () {
  'use strict';

  const DATA = window.NTPC_ARTS_SEL_DATA;
  if (!DATA) {
    console.error('NTPC_ARTS_SEL_DATA 未載入');
    return;
  }

  const STORAGE_KEY = 'ntpc_arts_sel_pocket_v1';

  const state = {
    domain: 'all',
    sel: 'all',
    viewMode: 'all', // 'all' | 'recommended' | 'pitfall'
    grade: 'all',
    query: '',
    mobileMatrixDomain: 'visual',
    pocketIds: loadPocket(),
    quizIndex: 0,
    quizAnswers: {} // { scenarioId: optionIndex }
  };

  // 查找輔助表
  const domainMap = Object.fromEntries(DATA.domains.map((d) => [d.id, d]));
  const selMap = Object.fromEntries(DATA.selCompetencies.map((s) => [s.id, s]));

  // DOM 參照
  const els = {
    statDomains: document.getElementById('statDomains'),
    statSel: document.getElementById('statSel'),
    statRecommended: document.getElementById('statRecommended'),
    statPitfalls: document.getElementById('statPitfalls'),
    matrixGrid: document.getElementById('matrixGrid'),
    matrixMobile: document.getElementById('matrixMobile'),
    domainFilterList: document.getElementById('domainFilterList'),
    selFilterList: document.getElementById('selFilterList'),
    viewModeControl: document.getElementById('viewModeControl'),
    searchInput: document.getElementById('searchInput'),
    gradeFilter: document.getElementById('gradeFilter'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    resultCounter: document.getElementById('resultCounter'),
    selSpotlight: document.getElementById('selSpotlight'),
    libraryContent: document.getElementById('libraryContent'),
    frameworkGrid: document.getElementById('frameworkGrid'),
    quizShell: document.getElementById('quizShell'),
    heroPitfallBtn: document.getElementById('heroPitfallBtn'),
    openPocketBtn: document.getElementById('openPocketBtn'),
    closePocketBtn: document.getElementById('closePocketBtn'),
    drawerBackdrop: document.getElementById('drawerBackdrop'),
    pocketDrawer: document.getElementById('pocketDrawer'),
    pocketCount: document.getElementById('pocketCount'),
    pocketList: document.getElementById('pocketList'),
    copyAllPocketBtn: document.getElementById('copyAllPocketBtn'),
    printPocketBtn: document.getElementById('printPocketBtn'),
    clearPocketBtn: document.getElementById('clearPocketBtn'),
    printSheet: document.getElementById('printSheet'),
    toast: document.getElementById('toast')
  };

  let toastTimer = null;

  function loadPocket() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function savePocket() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.pocketIds));
    } catch (e) {
      // ignore storage errors
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('show');
    }, 2400);
  }

  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        fallbackCopy(text);
      }
      showToast(successMsg || '已複製到剪貼簿');
    } catch (err) {
      fallbackCopy(text);
      showToast(successMsg || '已複製到剪貼簿');
    }
  }

  function fallbackCopy(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    try {
      document.execCommand('copy');
    } catch (e) {
      // ignore
    }
    document.body.removeChild(textarea);
  }

  function initStats() {
    els.statDomains.textContent = DATA.domains.length;
    els.statSel.textContent = DATA.selCompetencies.length;
    els.statRecommended.textContent = DATA.recommendedPrompts.length;
    els.statPitfalls.textContent = DATA.pitfallPrompts.length;
  }

  // ==================== 5×3 快速定位矩陣 ====================
  function renderMatrix() {
    const cells = [];

    cells.push('<div class="matrix-corner" role="columnheader">領域 ＼ SEL</div>');

    DATA.selCompetencies.forEach((sel) => {
      cells.push(`
        <button type="button" class="matrix-col-head" data-jump-sel="${sel.id}" role="columnheader"
          style="border-top: 3px solid ${sel.color};">
          <span class="matrix-col-name">${escapeHtml(sel.name)}</span>
          <span class="matrix-col-short">${escapeHtml(sel.short)}</span>
        </button>
      `);
    });

    DATA.domains.forEach((dom) => {
      cells.push(`
        <button type="button" class="matrix-row-head" data-domain="${dom.id}" data-jump-domain="${dom.id}" role="rowheader">
          <span class="matrix-row-title">${escapeHtml(dom.name)}</span>
          <span class="matrix-row-en">${escapeHtml(dom.en)}</span>
        </button>
      `);

      DATA.selCompetencies.forEach((sel) => {
        const recCount = DATA.recommendedPrompts.filter((p) => p.domain === dom.id && p.sel === sel.id).length;
        const pitCount = DATA.pitfallPrompts.filter((p) => p.domain === dom.id && p.sel === sel.id).length;
        const sample = DATA.recommendedPrompts.find((p) => p.domain === dom.id && p.sel === sel.id);
        const isSelected = state.domain === dom.id && state.sel === sel.id;

        cells.push(`
          <button type="button" class="matrix-cell ${isSelected ? 'is-selected' : ''}"
            data-cell-domain="${dom.id}" data-cell-sel="${sel.id}" role="gridcell">
            <span class="matrix-cell-hint">${sample ? escapeHtml(sample.situation) : ''}</span>
            <span class="matrix-cell-counts">
              <span class="mini-count mini-count-good">${recCount} 引導</span>
              <span class="mini-count mini-count-warn">${pitCount} 雷區</span>
            </span>
          </button>
        `);
      });
    });

    els.matrixGrid.innerHTML = cells.join('');
    renderMatrixMobile();
  }

  function renderMatrixMobile() {
    if (!els.matrixMobile) return;
    if (state.domain !== 'all') {
      state.mobileMatrixDomain = state.domain;
    }
    const activeDom = domainMap[state.mobileMatrixDomain] || DATA.domains[0];

    const tabsHtml = DATA.domains
      .map((dom) => {
        const active = dom.id === activeDom.id;
        return `
          <button type="button" class="matrix-mobile-tab ${active ? 'active' : ''}"
            data-mobile-domain="${dom.id}" data-domain="${dom.id}"
            aria-pressed="${active}">
            <span>${escapeHtml(dom.name)}</span>
          </button>
        `;
      })
      .join('');

    const rowsHtml = DATA.selCompetencies
      .map((sel) => {
        const recCount = DATA.recommendedPrompts.filter(
          (p) => p.domain === activeDom.id && p.sel === sel.id
        ).length;
        const pitCount = DATA.pitfallPrompts.filter(
          (p) => p.domain === activeDom.id && p.sel === sel.id
        ).length;
        const sample = DATA.recommendedPrompts.find(
          (p) => p.domain === activeDom.id && p.sel === sel.id
        );
        const isSelected = state.domain === activeDom.id && state.sel === sel.id;

        return `
          <button type="button" class="matrix-mobile-row ${isSelected ? 'is-selected' : ''}"
            data-cell-domain="${activeDom.id}" data-cell-sel="${sel.id}">
            <div class="matrix-mobile-row-main">
              <div class="matrix-mobile-row-top">
                <span class="badge" style="background:${sel.tint};color:${sel.color};">${escapeHtml(sel.name)}</span>
                <span class="matrix-mobile-short">${escapeHtml(sel.short)}</span>
              </div>
              <div class="matrix-mobile-hint">${sample ? escapeHtml(sample.situation) : ''}</div>
              <div class="matrix-cell-counts">
                <span class="mini-count mini-count-good">${recCount} 則建議引導</span>
                <span class="mini-count mini-count-warn">${pitCount} 則雷區轉譯</span>
              </div>
            </div>
            <span class="matrix-mobile-arrow" aria-hidden="true">→</span>
          </button>
        `;
      })
      .join('');

    els.matrixMobile.innerHTML = `
      <div class="matrix-mobile-tabs" role="tablist" aria-label="切換藝術領域">${tabsHtml}</div>
      <div class="matrix-mobile-list">${rowsHtml}</div>
      <button type="button" class="matrix-mobile-all" data-jump-domain="${activeDom.id}">
        查看「${escapeHtml(activeDom.name)}」全部五大面向語句 →
      </button>
    `;
  }

  // ==================== 篩選按鈕區 ====================
  function renderFilters() {
    // 領域按鈕
    const domainButtons = [
      `<button type="button" class="pill-btn ${state.domain === 'all' ? 'active' : ''}" data-domain="all">全部領域</button>`
    ];
    DATA.domains.forEach((dom) => {
      domainButtons.push(`
        <button type="button" class="pill-btn ${state.domain === dom.id ? 'active' : ''}" data-domain="${dom.id}">
          <span class="pill-dot" style="background:${state.domain === dom.id ? '#fff' : dom.color};"></span>
          ${escapeHtml(dom.name)}
        </button>
      `);
    });
    els.domainFilterList.innerHTML = domainButtons.join('');

    // SEL 面向按鈕
    const selButtons = [
      `<button type="button" class="pill-btn ${state.sel === 'all' ? 'active' : ''}" data-sel="all">全部五大面向</button>`
    ];
    DATA.selCompetencies.forEach((sel) => {
      const isActive = state.sel === sel.id;
      const activeStyle = isActive ? `background:${sel.color};border-color:${sel.color};color:#fff;` : '';
      selButtons.push(`
        <button type="button" class="pill-btn ${isActive ? 'active' : ''}" data-sel="${sel.id}" style="${activeStyle}">
          <span class="pill-dot" style="background:${isActive ? '#fff' : sel.color};"></span>
          ${escapeHtml(sel.name)}
        </button>
      `);
    });
    els.selFilterList.innerHTML = selButtons.join('');

    // 檢視模式切換
    els.viewModeControl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === state.viewMode);
    });

    els.gradeFilter.value = state.grade;
  }

  function matchesFilter(item, isPitfall) {
    if (state.domain !== 'all' && item.domain !== state.domain) return false;
    if (state.sel !== 'all' && item.sel !== state.sel) return false;

    if (state.grade !== 'all') {
      if (state.grade === '全學段') {
        if (item.grade !== '全學段') return false;
      } else {
        // 選低中年級或中高年級時，也包含全學段適用項目？不，精準篩選更清楚，或在說明中保留
        if (item.grade !== state.grade && item.grade !== '全學段') return false;
      }
    }

    const q = state.query.trim().toLowerCase();
    if (q) {
      const domName = domainMap[item.domain]?.name || '';
      const selName = selMap[item.sel]?.name || '';
      const haystack = isPitfall
        ? [item.situation, item.pitfall, item.whyAvoid, item.reframe, domName, selName, ...(item.tags || [])].join(' ')
        : [item.situation, item.prompt, item.focus, domName, selName, ...(item.tags || [])].join(' ');
      if (!haystack.toLowerCase().includes(q)) return false;
    }

    return true;
  }

  function renderSelSpotlight() {
    if (state.sel === 'all') {
      els.selSpotlight.hidden = true;
      return;
    }
    const sel = selMap[state.sel];
    if (!sel) {
      els.selSpotlight.hidden = true;
      return;
    }
    els.selSpotlight.hidden = false;
    els.selSpotlight.style.background = sel.tint;
    els.selSpotlight.style.borderColor = sel.color + '44';
    els.selSpotlight.innerHTML = `
      <div class="sel-spotlight-head">
        <span class="badge" style="background:${sel.color};color:#fff;">SEL 焦點面向</span>
        <span class="sel-spotlight-title" style="color:${sel.color};">${escapeHtml(sel.name)}（${escapeHtml(sel.en)}）</span>
      </div>
      <div class="sel-spotlight-q">核心提問：${escapeHtml(sel.coreQuestion)}</div>
      <p class="sel-spotlight-desc">${escapeHtml(sel.artLink)}</p>
    `;
  }

  function renderRecommendedCard(item) {
    const dom = domainMap[item.domain];
    const sel = selMap[item.sel];
    const saved = state.pocketIds.includes(item.id);

    return `
      <article class="prompt-card" data-domain="${item.domain}">
        <div class="card-meta">
          <div class="tag-cluster">
            <span class="badge badge-domain-${item.domain}">${escapeHtml(dom.name)}</span>
            <span class="badge" style="background:${sel.tint};color:${sel.color};">${escapeHtml(sel.name)}</span>
          </div>
          <span class="badge badge-grade">${escapeHtml(item.grade)}</span>
        </div>

        <div class="card-situation">情境｜${escapeHtml(item.situation)}</div>
        <blockquote class="prompt-quote">${escapeHtml(item.prompt)}</blockquote>
        <p class="prompt-focus"><strong>SEL 引導重點：</strong>${escapeHtml(item.focus)}</p>

        <div class="card-footer">
          <div class="card-action-group">
            <button type="button" class="action-btn" data-copy-id="${item.id}" data-copy-type="recommended">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              複製語句
            </button>
            <button type="button" class="action-btn ${saved ? 'is-saved' : ''}" data-save-id="${item.id}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
              ${saved ? '已收藏' : '加入備課口袋'}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderPitfallCard(item) {
    const dom = domainMap[item.domain];
    const sel = selMap[item.sel];
    const saved = state.pocketIds.includes(item.id);

    return `
      <article class="pitfall-card" data-domain="${item.domain}">
        <div class="card-meta">
          <div class="tag-cluster">
            <span class="badge badge-domain-${item.domain}">${escapeHtml(dom.name)}</span>
            <span class="badge" style="background:${sel.tint};color:${sel.color};">${escapeHtml(sel.name)}</span>
          </div>
          <span class="badge badge-grade">${escapeHtml(item.grade)}</span>
        </div>

        <div class="card-situation">常見情境｜${escapeHtml(item.situation)}</div>

        <div class="pitfall-box">
          <div class="pitfall-label">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
            避開雷區語句
          </div>
          <p class="pitfall-quote">${escapeHtml(item.pitfall)}</p>
        </div>

        <p class="pitfall-why"><strong>為什麼要避免：</strong>${escapeHtml(item.whyAvoid)}</p>

        <div class="reframe-box">
          <div class="reframe-label">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            輔導團推薦轉譯：改這樣說
          </div>
          <p class="reframe-quote">${escapeHtml(item.reframe)}</p>
        </div>

        <div class="card-footer">
          <div class="card-action-group">
            <button type="button" class="action-btn" data-copy-id="${item.id}" data-copy-type="pitfall">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              複製轉譯語句
            </button>
            <button type="button" class="action-btn ${saved ? 'is-saved' : ''}" data-save-id="${item.id}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
              ${saved ? '已收藏' : '加入備課口袋'}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderLibrary() {
    renderSelSpotlight();

    const filteredRecommended =
      state.viewMode === 'pitfall' ? [] : DATA.recommendedPrompts.filter((p) => matchesFilter(p, false));
    const filteredPitfalls =
      state.viewMode === 'recommended' ? [] : DATA.pitfallPrompts.filter((p) => matchesFilter(p, true));

    const total = filteredRecommended.length + filteredPitfalls.length;
    els.resultCounter.textContent = `顯示 ${filteredRecommended.length} 則建議引導語句・${filteredPitfalls.length} 則雷區轉譯`;

    if (total === 0) {
      els.libraryContent.innerHTML = `
        <div class="empty-state">
          <h3>找不到符合條件的語句</h3>
          <p>可以試著清空搜尋關鍵字，或重設領域與年段條件瀏覽完整資源。</p>
          <button type="button" class="btn btn-primary btn-sm" id="emptyResetBtn">顯示全部語句</button>
        </div>
      `;
      const emptyBtn = document.getElementById('emptyResetBtn');
      if (emptyBtn) emptyBtn.addEventListener('click', resetAllFilters);
      return;
    }

    const blocks = [];

    if (filteredRecommended.length > 0) {
      blocks.push(`
        <section class="library-block" aria-label="建議引導語句">
          <div class="library-block-header">
            <h3 class="library-block-title">
              建議引導語句
              <span class="block-badge block-badge-good">共 ${filteredRecommended.length} 則</span>
            </h3>
          </div>
          <div class="card-grid">
            ${filteredRecommended.map(renderRecommendedCard).join('')}
          </div>
        </section>
      `);
    }

    if (filteredPitfalls.length > 0) {
      blocks.push(`
        <section class="library-block" aria-label="課堂雷區語句與轉譯示範">
          <div class="library-block-header">
            <h3 class="library-block-title">
              課堂雷區語句與轉譯示範
              <span class="block-badge block-badge-pitfall">避雷提醒 ${filteredPitfalls.length} 則</span>
            </h3>
          </div>
          <div class="card-grid">
            ${filteredPitfalls.map(renderPitfallCard).join('')}
          </div>
        </section>
      `);
    }

    els.libraryContent.innerHTML = blocks.join('');
  }

  // ==================== SEL 五大面向導覽卡片 ====================
  function renderFramework() {
    els.frameworkGrid.innerHTML = DATA.selCompetencies
      .map(
        (sel, idx) => `
        <button type="button" class="framework-card" data-framework-sel="${sel.id}" style="border-top: 4px solid ${sel.color};">
          <span class="framework-num" style="background:${sel.color};">${idx + 1}</span>
          <h3>${escapeHtml(sel.name)}</h3>
          <span class="framework-en">${escapeHtml(sel.en)}</span>
          <p class="framework-q">${escapeHtml(sel.coreQuestion)}</p>
          <p class="framework-desc">${escapeHtml(sel.artLink)}</p>
          <span class="framework-cta" style="color:${sel.color};">查看本面向語句 →</span>
        </button>
      `
      )
      .join('');
  }

  // ==================== 互動情境練習（語句轉譯小測驗） ====================
  function renderQuiz() {
    const scenarios = DATA.practiceScenarios;
    const total = scenarios.length;
    const idx = state.quizIndex;

    // 完成總覽畫面
    if (idx >= total) {
      let bestCount = 0;
      scenarios.forEach((sc) => {
        const chosen = state.quizAnswers[sc.id];
        if (typeof chosen === 'number' && sc.options[chosen] && sc.options[chosen].isBest) {
          bestCount += 1;
        }
      });

      els.quizShell.innerHTML = `
        <div class="quiz-topbar">
          <span class="quiz-progress-text">練習完成！</span>
          <span class="badge" style="background:var(--good-tint);color:var(--good);">完成 ${total} / ${total} 題</span>
        </div>
        <h3 class="quiz-story-title">本次課堂轉譯練習：選出 ${bestCount} / ${total} 則最貼近 SEL 的引導語句</h3>
        <p class="quiz-story-body">
          謝謝老師用心參與！在忙碌的藝術課現場，我們難免會有脫口而出急促提醒的時候；只要多留三秒鐘「先接住情緒、再引導方法」，就能讓視覺、音樂與表演教室成為孩子最安心的成長空間。
        </p>
        <div class="quiz-nav">
          <button type="button" class="btn btn-primary" id="quizRestartBtn">重新練習一次</button>
          <a href="#library" class="btn btn-ghost">回到引導語句庫</a>
        </div>
      `;

      const restartBtn = document.getElementById('quizRestartBtn');
      if (restartBtn) {
        restartBtn.addEventListener('click', () => {
          state.quizIndex = 0;
          state.quizAnswers = {};
          renderQuiz();
        });
      }
      return;
    }

    const sc = scenarios[idx];
    const dom = domainMap[sc.domain];
    const sel = selMap[sc.sel];
    const chosenIdx = state.quizAnswers[sc.id];
    const hasAnswered = typeof chosenIdx === 'number';
    const letters = ['A', 'B', 'C'];

    const optionsHtml = sc.options
      .map((opt, optIdx) => {
        let cls = '';
        if (hasAnswered) {
          if (opt.isBest) {
            cls = 'is-best';
          } else if (optIdx === chosenIdx) {
            cls = opt.level === 'partial' ? 'is-partial' : 'is-pitfall';
          }
        }
        return `
          <button type="button" class="quiz-option ${cls}" data-quiz-opt="${optIdx}" ${hasAnswered ? 'disabled' : ''}>
            <span class="quiz-opt-letter">${letters[optIdx]}</span>
            <span>${escapeHtml(opt.text)}</span>
          </button>
        `;
      })
      .join('');

    let feedbackHtml = '';
    if (hasAnswered) {
      const chosenOpt = sc.options[chosenIdx];
      feedbackHtml = `
        <div class="quiz-feedback ${chosenOpt.level}">
          ${escapeHtml(chosenOpt.feedback)}
        </div>
      `;
    }

    els.quizShell.innerHTML = `
      <div class="quiz-topbar">
        <div class="tag-cluster">
          <span class="badge badge-domain-${sc.domain}">${escapeHtml(dom.name)}</span>
          <span class="badge" style="background:${sel.tint};color:${sel.color};">${escapeHtml(sel.name)}</span>
        </div>
        <span class="quiz-progress-text">情境 ${idx + 1} / ${total}</span>
      </div>

      <h3 class="quiz-story-title">${escapeHtml(sc.title)}</h3>
      <p class="quiz-story-body">${escapeHtml(sc.story)}</p>

      <div class="quiz-options">${optionsHtml}</div>
      ${feedbackHtml}

      <div class="quiz-nav">
        <button type="button" class="btn btn-ghost btn-sm" id="quizPrevBtn" ${idx === 0 ? 'disabled' : ''}>← 上一題</button>
        <button type="button" class="btn btn-primary btn-sm" id="quizNextBtn">
          ${idx === total - 1 ? (hasAnswered ? '查看練習總結 →' : '跳至總結') : (hasAnswered ? '下一題情境 →' : '先看下一題 →')}
        </button>
      </div>
    `;

    els.quizShell.querySelectorAll('[data-quiz-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.quizAnswers[sc.id] = Number(btn.dataset.quizOpt);
        renderQuiz();
      });
    });

    const prevBtn = document.getElementById('quizPrevBtn');
    const nextBtn = document.getElementById('quizNextBtn');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (state.quizIndex > 0) {
          state.quizIndex -= 1;
          renderQuiz();
        }
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        state.quizIndex += 1;
        renderQuiz();
      });
    }
  }

  // ==================== 備課口袋功能 ====================
  function getItemById(id) {
    const rec = DATA.recommendedPrompts.find((p) => p.id === id);
    if (rec) return { type: 'recommended', item: rec };
    const pit = DATA.pitfallPrompts.find((p) => p.id === id);
    if (pit) return { type: 'pitfall', item: pit };
    return null;
  }

  function togglePocket(id) {
    const idx = state.pocketIds.indexOf(id);
    if (idx === -1) {
      state.pocketIds.push(id);
      showToast('已加入「我的備課口袋」');
    } else {
      state.pocketIds.splice(idx, 1);
      showToast('已從備課口袋移除');
    }
    savePocket();
    renderPocket();
    renderLibrary();
  }

  function renderPocket() {
    const entries = state.pocketIds.map(getItemById).filter(Boolean);
    els.pocketCount.textContent = entries.length;

    if (entries.length === 0) {
      els.pocketList.innerHTML = `
        <div class="empty-state" style="padding: 32px 18px;">
          <h3>備課口袋目前是空的</h3>
          <p>瀏覽語句庫時，點擊「加入備課口袋」，即可將這堂課想用的引導語句與避雷提醒集中整理在這裡。</p>
        </div>
      `;
      return;
    }

    els.pocketList.innerHTML = entries
      .map(({ type, item }) => {
        const dom = domainMap[item.domain];
        const sel = selMap[item.sel];
        if (type === 'recommended') {
          return `
            <div class="pocket-item pocket-item-recommended">
              <div class="pocket-item-top">
                <div class="tag-cluster">
                  <span class="badge badge-domain-${item.domain}">${escapeHtml(dom.name)}</span>
                  <span class="badge" style="background:${sel.tint};color:${sel.color};">${escapeHtml(sel.name)}</span>
                </div>
                <button type="button" class="pocket-remove-btn" data-remove-pocket="${item.id}">移除</button>
              </div>
              <p class="pocket-item-text">${escapeHtml(item.prompt)}</p>
              <p class="pocket-item-sub">情境：${escapeHtml(item.situation)}</p>
            </div>
          `;
        }
        return `
          <div class="pocket-item pocket-item-pitfall">
            <div class="pocket-item-top">
              <div class="tag-cluster">
                <span class="badge" style="background:var(--pitfall-tint);color:var(--pitfall);">避雷轉譯</span>
                <span class="badge badge-domain-${item.domain}">${escapeHtml(dom.name)}</span>
              </div>
              <button type="button" class="pocket-remove-btn" data-remove-pocket="${item.id}">移除</button>
            </div>
            <p class="pocket-item-text" style="color:var(--pitfall);">避開：${escapeHtml(item.pitfall)}</p>
            <p class="pocket-item-sub">改說：${escapeHtml(item.reframe)}</p>
          </div>
        `;
      })
      .join('');
  }

  function openPocketDrawer() {
    els.drawerBackdrop.hidden = false;
    els.pocketDrawer.classList.add('open');
    els.pocketDrawer.setAttribute('aria-hidden', 'false');
  }

  function closePocketDrawer() {
    els.pocketDrawer.classList.remove('open');
    els.pocketDrawer.setAttribute('aria-hidden', 'true');
    els.drawerBackdrop.hidden = true;
  }

  function buildPocketPlainText() {
    const entries = state.pocketIds.map(getItemById).filter(Boolean);
    const lines = [
      '【新北市國民教育輔導團-國小藝術領域】SEL 融入藝術教學備課口袋',
      '====================================================',
      ''
    ];
    entries.forEach(({ type, item }, i) => {
      const dom = domainMap[item.domain].name;
      const sel = selMap[item.sel].name;
      if (type === 'recommended') {
        lines.push(`${i + 1}. [建議引導｜${dom} × ${sel}｜${item.situation}]`);
        lines.push(`   語句：${item.prompt}`);
        lines.push(`   重點：${item.focus}`);
      } else {
        lines.push(`${i + 1}. [課堂避雷｜${dom} × ${sel}｜${item.situation}]`);
        lines.push(`   避免：${item.pitfall}`);
        lines.push(`   改說：${item.reframe}`);
      }
      lines.push('');
    });
    return lines.join('\n');
  }

  function printPocketHandout() {
    const entries = state.pocketIds.map(getItemById).filter(Boolean);
    if (entries.length === 0) {
      showToast('請先收藏至少 1 則語句再列印備課單');
      return;
    }

    const cardsHtml = entries
      .map(({ type, item }, idx) => {
        const dom = domainMap[item.domain].name;
        const sel = selMap[item.sel].name;
        if (type === 'recommended') {
          return `
            <div class="print-card">
              <div class="print-card-meta">${idx + 1}. 建議引導語句｜${escapeHtml(dom)} × ${escapeHtml(sel)}（${escapeHtml(item.situation)}）</div>
              <p class="print-card-main">${escapeHtml(item.prompt)}</p>
              <p class="print-card-sub">SEL 引導重點：${escapeHtml(item.focus)}</p>
            </div>
          `;
        }
        return `
          <div class="print-card">
            <div class="print-card-meta">${idx + 1}. 雷區避雷提醒｜${escapeHtml(dom)} × ${escapeHtml(sel)}（${escapeHtml(item.situation)}）</div>
            <p class="print-card-main">避開：${escapeHtml(item.pitfall)}</p>
            <p class="print-card-sub"><strong>推薦改說：</strong>${escapeHtml(item.reframe)}<br />原因：${escapeHtml(item.whyAvoid)}</p>
          </div>
        `;
      })
      .join('');

    els.printSheet.innerHTML = `
      <div class="print-header">
        <div class="print-header-row">
          <img src="logo.png" alt="新北市國民教育輔導團-國小藝術領域 LOGO" class="print-logo" />
          <div>
            <h1>SEL 情緒教育融入藝術教學・教師備課單</h1>
            <p>新北市國民教育輔導團-國小藝術領域｜共整理 ${entries.length} 則引導與避雷提醒</p>
          </div>
        </div>
      </div>
      ${cardsHtml}
    `;

    window.print();
  }

  function resetAllFilters() {
    state.domain = 'all';
    state.sel = 'all';
    state.viewMode = 'all';
    state.grade = 'all';
    state.query = '';
    els.searchInput.value = '';
    renderFilters();
    renderMatrix();
    renderLibrary();
  }

  function scrollToLibrary() {
    const target = document.getElementById('library');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ==================== 事件繫結 ====================
  function bindEvents() {
    // Hero 快捷：先看雷區避雷針
    els.heroPitfallBtn.addEventListener('click', () => {
      state.viewMode = 'pitfall';
      renderFilters();
      renderLibrary();
      scrollToLibrary();
    });

    // 5×3 矩陣點擊
    els.matrixGrid.addEventListener('click', (e) => {
      const cell = e.target.closest('[data-cell-domain]');
      if (cell) {
        state.domain = cell.dataset.cellDomain;
        state.sel = cell.dataset.cellSel;
        state.viewMode = 'all';
        renderFilters();
        renderMatrix();
        renderLibrary();
        scrollToLibrary();
        return;
      }

      const rowHead = e.target.closest('[data-jump-domain]');
      if (rowHead) {
        state.domain = rowHead.dataset.jumpDomain;
        state.sel = 'all';
        renderFilters();
        renderMatrix();
        renderLibrary();
        scrollToLibrary();
        return;
      }

      const colHead = e.target.closest('[data-jump-sel]');
      if (colHead) {
        state.sel = colHead.dataset.jumpSel;
        state.domain = 'all';
        renderFilters();
        renderMatrix();
        renderLibrary();
        scrollToLibrary();
      }
    });

    // 手機版矩陣點擊
    if (els.matrixMobile) {
      els.matrixMobile.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-mobile-domain]');
        if (tab) {
          state.mobileMatrixDomain = tab.dataset.mobileDomain;
          renderMatrixMobile();
          return;
        }

        const cell = e.target.closest('[data-cell-domain]');
        if (cell) {
          state.domain = cell.dataset.cellDomain;
          state.sel = cell.dataset.cellSel;
          state.viewMode = 'all';
          renderFilters();
          renderMatrix();
          renderLibrary();
          scrollToLibrary();
          return;
        }

        const jumpDom = e.target.closest('[data-jump-domain]');
        if (jumpDom) {
          state.domain = jumpDom.dataset.jumpDomain;
          state.sel = 'all';
          state.viewMode = 'all';
          renderFilters();
          renderMatrix();
          renderLibrary();
          scrollToLibrary();
        }
      });
    }

    // 領域篩選
    els.domainFilterList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-domain]');
      if (!btn) return;
      state.domain = btn.dataset.domain;
      renderFilters();
      renderMatrix();
      renderLibrary();
    });

    // SEL 面向篩選
    els.selFilterList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sel]');
      if (!btn) return;
      state.sel = btn.dataset.sel;
      renderFilters();
      renderMatrix();
      renderLibrary();
    });

    // 檢視模式切換
    els.viewModeControl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode]');
      if (!btn) return;
      state.viewMode = btn.dataset.mode;
      renderFilters();
      renderLibrary();
    });

    // 搜尋輸入
    els.searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      renderLibrary();
    });

    // 年段篩選
    els.gradeFilter.addEventListener('change', (e) => {
      state.grade = e.target.value;
      renderLibrary();
    });

    // 重設篩選
    els.resetFiltersBtn.addEventListener('click', resetAllFilters);

    // 語句卡片內按鈕（複製、收藏）
    els.libraryContent.addEventListener('click', (e) => {
      const copyBtn = e.target.closest('[data-copy-id]');
      if (copyBtn) {
        const entry = getItemById(copyBtn.dataset.copyId);
        if (!entry) return;
        const text = entry.type === 'recommended' ? entry.item.prompt : entry.item.reframe;
        copyText(text, entry.type === 'recommended' ? '已複製建議引導語句' : '已複製輔導團推薦轉譯語句');
        return;
      }

      const saveBtn = e.target.closest('[data-save-id]');
      if (saveBtn) {
        togglePocket(saveBtn.dataset.saveId);
      }
    });

    // SEL 五大面向卡片點擊
    els.frameworkGrid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-framework-sel]');
      if (!card) return;
      state.sel = card.dataset.frameworkSel;
      state.domain = 'all';
      state.viewMode = 'all';
      renderFilters();
      renderMatrix();
      renderLibrary();
      scrollToLibrary();
    });

    // 備課口袋抽屜控制
    els.openPocketBtn.addEventListener('click', openPocketDrawer);
    els.closePocketBtn.addEventListener('click', closePocketDrawer);
    els.drawerBackdrop.addEventListener('click', closePocketDrawer);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.pocketDrawer.classList.contains('open')) {
        closePocketDrawer();
      }
    });

    els.pocketList.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove-pocket]');
      if (removeBtn) {
        togglePocket(removeBtn.dataset.removePocket);
      }
    });

    els.copyAllPocketBtn.addEventListener('click', () => {
      if (state.pocketIds.length === 0) {
        showToast('備課口袋目前沒有語句喔');
        return;
      }
      copyText(buildPocketPlainText(), '已複製全部備課口袋語句（教案格式）');
    });

    els.printPocketBtn.addEventListener('click', printPocketHandout);

    els.clearPocketBtn.addEventListener('click', () => {
      if (state.pocketIds.length === 0) return;
      state.pocketIds = [];
      savePocket();
      renderPocket();
      renderLibrary();
      showToast('已清空備課口袋');
    });
  }

  // 初始化
  initStats();
  renderMatrix();
  renderFilters();
  renderLibrary();
  renderFramework();
  renderQuiz();
  renderPocket();
  bindEvents();
})();
