/* ============================================================
   ICON STUDIOS CHESS — Complete Multi-View Game Controller
   Views: Home, Levels (12), Challenges (Daily/Rush/Puzzles),
          Stats, Settings, Play (Board & Match Controls)
   ============================================================ */

(function () {
  'use strict';

  const { WHITE, BLACK, FILES, RANKS } = window.ICON_CHESS_CONST;
  const Data = window.IconData;
  const Store = window.IconStore;
  const Sound = window.IconSound;
  const { getPieceSVG } = window.IconPieces;
  const Online = window.IconOnline;
  const { formatRoomCode, rawRoomCode } = window.IconOnlineFormat || { formatRoomCode: (s) => s, rawRoomCode: (s) => s };
  const engine = new window.IconChessEngine();
  const previewEngine = new window.IconChessEngine();

  const DIFF_LABELS = {
    beginner: 'Beginner',
    casual: 'Casual',
    tactical: 'Tactical',
    master: 'Master',
  };

  const PROMO_NAMES = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };

  const LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';

  const state = {
    view: 'home',
    returnView: 'home',
    sessionId: 0,

    // Active play context
    playKind: 'quick',       // 'quick' | 'level' | 'puzzle' | 'daily' | 'rush'
    activeLevel: null,
    activePuzzle: null,
    puzzleStep: 0,
    puzzleSnapshots: [],     // [{ historyLength, puzzleStep }] for safe puzzle Undo
    puzzleFilter: 'All',
    hintsUsed: 0,
    undosUsed: 0,
    homeMode: 'ai',
    sidePref: 'w',
    activeClockStr: '0',

    // Board & match state
    mode: 'ai',              // 'ai' | 'pvp'
    difficulty: 'tactical',
    aiOpts: {},
    humanColor: WHITE,
    flipped: false,
    selected: null,
    legalMoves: [],
    pendingPromo: null,
    aiThinking: false,
    gameOver: false,
    hintMove: null,

    // Clocks
    clockBaseMs: 0,
    clockIncMs: 0,
    clocks: { w: 0, b: 0 },
    clockInterval: null,
    lastTickTs: 0,

    // Rush Mode
    rushScore: 0,
    rushLives: 3,
    rushTimeMs: 120000,
    rushTimer: null,
    rushQueue: [],

    // Drag & Anim
    dragging: null,
    animating: false,
    hiddenSquares: new Set(),
  };

  // Tracked session-scoped timer handles (cleared on reset / navigation away)
  let aiTimer = null;
  let puzzleReplyTimer = null;
  let rushNextTimer = null;
  let animToken = 0;

  // ---------- DOM Cache ----------
  const $ = (id) => document.getElementById(id);
  const el = {
    views: {
      home: $('view-home'),
      online: $('view-online'),
      levels: $('view-levels'),
      challenges: $('view-challenges'),
      stats: $('view-stats'),
      settings: $('view-settings'),
      play: $('view-play'),
    },
    navPills: document.querySelectorAll('.nav-pill'),
    settingsBtns: document.querySelectorAll('.settings-btn'),
    topStreakVal: $('top-streak-val'),
    topXpVal: $('top-xp-val'),
    topRankName: $('top-rank-name'),
    toast: $('toast'),

    // Home
    homeRankBadge: $('home-rank-badge'),
    homeRankTitle: $('home-rank-title'),
    homeXpText: $('home-xp-text'),
    homeStarsText: $('home-stars-text'),
    homeXpBar: $('home-xp-bar'),
    homeNextRank: $('home-next-rank'),
    homeLevelsNext: $('home-levels-next'),
    homeLevelsFoot: $('home-levels-foot'),
    homeChallengesFoot: $('home-challenges-foot'),
    homeThemeFoot: $('home-theme-foot'),
    homeModeSeg: $('home-mode-seg'),
    homeFieldDifficulty: $('home-field-difficulty'),
    homeFieldSide: $('home-field-side'),
    homeFieldClock: $('home-field-clock'),
    homeDifficulty: $('home-difficulty'),
    homeSide: $('home-side'),
    homeClock: $('home-clock'),
    homePlayBtn: $('home-play-btn'),
    homePvpLink: $('home-pvp-link'),
    homePreviewBoard: $('home-preview-board'),
    homeDailyTag: $('home-daily-tag'),
    homeDailyName: $('home-daily-name'),
    homeDailyGoal: $('home-daily-goal'),
    homeDailyBtn: $('home-daily-btn'),
    homeDailySub: $('home-daily-sub'),
    homeDailyMeta: $('home-daily-meta'),
    homeRowDaily: $('home-row-daily'),
    homeRowRush: $('home-row-rush'),
    homeRowPvp: $('home-row-pvp'),
    homeRushMeta: $('home-rush-meta'),
    homeStatsSub: $('home-stats-sub'),
    homeXpStat: $('home-xp-stat'),

    // Online View
    onlineServerBadge: $('online-server-badge'),
    onlineLobby: $('online-lobby'),
    onlineWaiting: $('online-waiting'),
    onlineName: $('online-name'),
    onlineColor: $('online-color'),
    onlineClock: $('online-clock'),
    btnOnlineCreate: $('btn-online-create'),
    onlineJoinCode: $('online-join-code'),
    btnOnlineJoin: $('btn-online-join'),
    onlineServerUrl: $('online-server-url'),
    btnOnlineSaveUrl: $('btn-online-save-url'),
    onlineRoomCode: $('online-room-code'),
    onlineRoomMeta: $('online-room-meta'),
    onlineSeat1: $('online-seat-1'),
    onlineSeat1Sub: $('online-seat-1-sub'),
    onlineSeat2: $('online-seat-2'),
    onlineSeat2Sub: $('online-seat-2-sub'),
    onlineSeat2Box: $('online-seat-2-box'),
    btnOnlineCopyLink: $('btn-online-copy-link'),
    btnOnlineCopyCode: $('btn-online-copy-code'),
    btnOnlineCancel: $('btn-online-cancel'),
    onlineStatusBanner: $('online-status-banner'),
    onlineConnDot: $('online-conn-dot'),
    onlineConnText: $('online-conn-text'),
    onlineRoomPill: $('online-room-pill'),
    onlineDrawBanner: $('online-draw-banner'),
    btnOnlineDrawAccept: $('btn-online-draw-accept'),
    btnOnlineDrawDecline: $('btn-online-draw-decline'),
    btnOfferDraw: $('btn-offer-draw'),
    btnClaimDraw: $('btn-claim-draw'),

    // Levels
    levelsTotalStars: $('levels-total-stars'),
    levelsGrid: $('levels-grid'),

    // Challenges
    challengesSolvedCount: $('challenges-solved-count'),
    dailyTitle: $('daily-title'),
    dailyDesc: $('daily-desc'),
    dailyStreakNum: $('daily-streak-num'),
    dailyStatusBadge: $('daily-status-badge'),
    btnPlayDaily: $('btn-play-daily'),
    rushBestNum: $('rush-best-num'),
    btnPlayRush: $('btn-play-rush'),
    puzzleFilters: $('puzzle-filters'),
    puzzlesGrid: $('puzzles-grid'),

    // Stats
    statsRankPill: $('stats-rank-pill'),
    statsXpText: $('stats-xp-text'),
    kpiWinrate: $('kpi-winrate'),
    kpiGames: $('kpi-games'),
    kpiPuzzles: $('kpi-puzzles'),
    kpiStreak: $('kpi-streak'),
    kpiFastest: $('kpi-fastest'),
    kpiRush: $('kpi-rush'),
    statsStarsBadge: $('stats-stars-badge'),

    // Settings
    settingsThemesGrid: $('settings-themes-grid'),
    setQuality: $('set-quality'),
    setCamera: $('set-camera'),
    setCoords: $('set-coords'),
    setDots: $('set-dots'),
    setLast: $('set-last'),
    setAnimSpeed: $('set-anim-speed'),
    setSound: $('set-sound'),
    setVolume: $('set-volume'),
    setVolLabel: $('set-vol-label'),
    setAutoPromote: $('set-auto-promote'),
    setUndo: $('set-undo'),
    setHints: $('set-hints'),
    setDefaultClock: $('set-default-clock'),
    btnResetProgress: $('btn-reset-progress'),

    // Play
    btnBackFromPlay: $('btn-back-from-play'),
    playModeBadge: $('play-mode-badge'),
    playTitle: $('play-title'),
    btnFlip: $('btn-flip'),
    btnNewMatch: $('btn-new-match'),
    challengeHud: $('challenge-hud'),
    challengeGoalText: $('challenge-goal-text'),
    rushStatsBar: $('rush-stats-bar'),
    rushScoreVal: $('rush-score-val'),
    rushLivesVal: $('rush-lives-val'),
    rushTimerVal: $('rush-timer-val'),

    playerTop: $('player-top'),
    playerBottom: $('player-bottom'),
    avatarTop: $('avatar-top'),
    avatarBottom: $('avatar-bottom'),
    nameTop: $('name-top'),
    nameBottom: $('name-bottom'),
    thinkingTop: $('thinking-top'),
    thinkingBottom: $('thinking-bottom'),
    capturedTop: $('captured-top'),
    capturedBottom: $('captured-bottom'),
    diffTop: $('diff-top'),
    diffBottom: $('diff-bottom'),
    clockTop: $('clock-top'),
    clockBottom: $('clock-bottom'),

    boardFrame: $('board-frame'),
    board3d: $('board-3d'),
    board: $('board'),
    animLayer: $('anim-layer'),
    hintOverlay: $('hint-overlay'),
    dragGhost: $('drag-ghost'),

    statusDot: $('status-dot'),
    statusTitle: $('status-title'),
    statusSub: $('status-sub'),
    btnUndo: $('btn-undo'),
    btnHint: $('btn-hint'),
    btnResign: $('btn-resign'),
    quickSetupCard: $('quick-setup-card'),
    selectMode: $('select-mode'),
    selectDifficulty: $('select-difficulty'),
    selectSide: $('select-side'),
    selectClock: $('select-clock'),
    btnApplySetup: $('btn-apply-setup'),
    quickSetupNote: $('quick-setup-note'),
    rowDifficulty: $('row-difficulty'),
    rowSide: $('row-side'),
    rowClock: $('row-clock'),
    moveList: $('move-list'),
    btnCopyPgn: $('btn-copy-pgn'),

    // Modals
    promoModal: $('promo-modal'),
    promoChoices: $('promo-choices'),
    gameoverModal: $('gameover-modal'),
    gameoverKicker: $('gameover-kicker'),
    gameoverTitle: $('gameover-title'),
    gameoverStars: $('gameover-stars'),
    gameoverDesc: $('gameover-desc'),
    gameoverXpPill: $('gameover-xp-pill'),
    statMoves: $('stat-moves'),
    statMovesLbl: $('stat-moves-lbl'),
    statCaptures: $('stat-captures'),
    statCapturesLbl: $('stat-captures-lbl'),
    btnModalSecondary: $('btn-modal-secondary'),
    btnModalPrimary: $('btn-modal-primary'),
    confirmModal: $('confirm-modal'),
    confirmTitle: $('confirm-title'),
    confirmDesc: $('confirm-desc'),
    confirmCancel: $('confirm-cancel'),
    confirmOk: $('confirm-ok'),
    resetModal: $('reset-modal'),
    btnResetCancel: $('btn-reset-cancel'),
    btnResetConfirm: $('btn-reset-confirm'),
  };

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.toast.classList.add('hidden'), 2400);
  }

  function isPuzzleKind() {
    return state.playKind === 'puzzle' || state.playKind === 'daily' || state.playKind === 'rush';
  }

  function clearSessionTimers() {
    state.sessionId++;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    if (puzzleReplyTimer) { clearTimeout(puzzleReplyTimer); puzzleReplyTimer = null; }
    if (rushNextTimer) { clearTimeout(rushNextTimer); rushNextTimer = null; }
    animToken++;
    state.animating = false;
    state.hiddenSquares.clear();
    if (el.animLayer) el.animLayer.innerHTML = '';
    if (el.dragGhost) el.dragGhost.classList.add('hidden');
    state.dragging = null;
  }

  // ---------- Apply Theme & Audio Settings ----------
  function applySettings() {
    const s = Store.data.settings;
    const totalStars = Store.getTotalStars();
    let theme = Data.BOARD_THEMES.find((t) => t.id === s.boardTheme) || Data.BOARD_THEMES[0];
    if (totalStars < theme.starsRequired) {
      theme = Data.BOARD_THEMES[0];
      s.boardTheme = theme.id;
      Store.save();
    }

    const root = document.documentElement.style;
    root.setProperty('--sq-light', theme.sqLight);
    root.setProperty('--sq-dark', theme.sqDark);
    root.setProperty('--theme-accent', theme.accent);
    root.setProperty('--last-light', theme.lastLight || 'rgba(212, 154, 38, 0.36)');
    root.setProperty('--last-dark', theme.lastDark || 'rgba(228, 170, 42, 0.42)');

    Sound.enabled = s.soundEnabled;
    Sound.volume = s.soundVolume;

    if (el.setQuality) el.setQuality.value = s.qualityMode || 'cinematic';
    if (el.setCamera) el.setCamera.value = s.cameraPreset || 'broadcast';
    document.body.classList.toggle('quality-perf', s.qualityMode === 'perf');
    sync3DMode(theme);

    el.setCoords.checked = s.showCoords;
    el.setDots.checked = s.showDots;
    el.setLast.checked = s.highlightLast;
    el.setAnimSpeed.value = s.animSpeed;
    el.setSound.checked = s.soundEnabled;
    el.setVolume.value = Math.round(s.soundVolume * 100);
    el.setVolLabel.textContent = `${Math.round(s.soundVolume * 100)}%`;
    el.setAutoPromote.checked = s.autoPromote;
    el.setUndo.checked = s.allowUndo;
    el.setHints.checked = s.allowHints;
    el.setDefaultClock.value = s.defaultClock;

    if (el.selectClock && document.activeElement !== el.selectClock) el.selectClock.value = s.defaultClock;
    if (el.homeClock && document.activeElement !== el.homeClock) el.homeClock.value = s.defaultClock;

    renderActionStates();
  }

  function animDuration(isKnight, fromDrop) {
    const spd = Store.data.settings.animSpeed;
    if (fromDrop) return spd === 'fast' ? 100 : spd === 'cinematic' ? 230 : 155;
    if (spd === 'fast') return isKnight ? 210 : 170;
    if (spd === 'cinematic') return isKnight ? 520 : 440;
    return isKnight ? 350 : 290;
  }

  function syncBodyHudClass() {
    const hasHud = el.challengeHud && !el.challengeHud.classList.contains('hidden');
    document.body.classList.toggle('play-has-hud', !!hasHud);
  }

  // ---------- Navigation / Router ----------
  function navigate(viewName) {
    if (!Object.prototype.hasOwnProperty.call(el.views, viewName)) return;
    if (viewName !== 'play') {
      clearSessionTimers();
      stopClock();
      stopRushTimer();
      state.aiThinking = false;
      state.pendingPromo = null;
      el.promoModal.classList.add('hidden');
      el.gameoverModal.classList.add('hidden');
      el.confirmModal.classList.add('hidden');
      el.resetModal.classList.add('hidden');
    }
    state.view = viewName;
    document.body.classList.toggle('in-play', viewName === 'play');
    syncBodyHudClass();

    Object.entries(el.views).forEach(([k, node]) => {
      node.classList.toggle('active', k === viewName);
    });
    el.navPills.forEach((pill) => {
      pill.classList.toggle('active', pill.dataset.nav === viewName);
    });
    el.settingsBtns.forEach((btn) => {
      btn.classList.toggle('active', viewName === 'settings');
    });

    updateGlobalChips();
    if (viewName === 'home') renderHome();
    if (viewName === 'online') renderOnlineView();
    if (viewName === 'levels') renderLevels();
    if (viewName === 'challenges') renderChallenges();
    if (viewName === 'stats') renderStats();
    if (viewName === 'settings') renderThemesGrid(el.settingsThemesGrid);
    if (viewName === 'play') {
      requestAnimationFrame(() => { if (arena3d) arena3d.resize(); sync3DBoard(); });
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function updateGlobalChips() {
    const rank = Data.getRankForXP(Store.data.xp);
    el.topStreakVal.textContent = Store.data.daily.streak;
    el.topXpVal.textContent = Store.data.xp;
    if (el.topRankName) el.topRankName.textContent = rank.current.title;
  }

  // ---------- Confirmation Dialog ----------
  function requestConfirm({ title, desc, confirmLabel = 'Continue', danger = false, onConfirm }) {
    el.confirmTitle.textContent = title;
    el.confirmDesc.textContent = desc;
    el.confirmOk.textContent = confirmLabel;
    el.confirmOk.className = danger ? 'btn btn-danger-solid' : 'btn btn-primary';
    el.confirmOk.onclick = () => {
      el.confirmModal.classList.add('hidden');
      if (onConfirm) onConfirm();
    };
    el.confirmCancel.onclick = () => {
      el.confirmModal.classList.add('hidden');
    };
    el.confirmModal.classList.remove('hidden');
  }

  el.confirmModal.addEventListener('click', (e) => {
    if (e.target === el.confirmModal) el.confirmModal.classList.add('hidden');
  });

  function shouldConfirmLeavePlay() {
    if (state.view !== 'play' || state.gameOver) return false;
    if (state.playKind === 'quick' || state.playKind === 'level') {
      return engine.history.length > 0;
    }
    if (state.playKind === 'rush') {
      return state.rushScore > 0 || engine.history.length > 0 || state.rushTimeMs < 120000;
    }
    // Puzzle & Daily browsing is low-stakes: leave freely without nagging.
    return false;
  }

  function shouldConfirmRestart() {
    if (state.gameOver) return false;
    if (state.playKind === 'rush') {
      return state.rushScore > 0 || state.rushLives < 3 || state.rushTimeMs < 120000;
    }
    return engine.history.length > 0;
  }

  function guardLeavePlay(action) {
    if (shouldConfirmLeavePlay()) {
      requestConfirm({
        title: 'Leave this game?',
        desc: 'Your match is in progress. Leaving now will end the current game.',
        confirmLabel: 'Leave game',
        onConfirm: action,
      });
    } else {
      action();
    }
  }

  // ---------- HOME VIEW ----------
  function setHomeMode(mode) {
    state.homeMode = mode === 'pvp' ? 'pvp' : mode === 'online' ? 'online' : 'ai';
    const isPvp = state.homeMode === 'pvp';
    const isOnline = state.homeMode === 'online';
    el.homeModeSeg.querySelectorAll('[data-home-mode]').forEach((btn) => {
      const active = btn.dataset.homeMode === state.homeMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    el.homeFieldDifficulty.classList.toggle('hidden', isPvp || isOnline);
    el.homeFieldSide.classList.toggle('hidden', isPvp || isOnline);
    const grid = el.homeFieldClock.parentElement;
    if (grid) grid.classList.toggle('is-pvp', isPvp || isOnline);
    if (el.homePlayBtn) {
      el.homePlayBtn.textContent = isOnline ? 'Play Online (2P)' : isPvp ? 'Start Pass & Play' : 'Play Chess';
    }
  }

  function renderPreviewBoard(puz) {
    previewEngine.loadFEN(puz.fen);
    const flip = previewEngine.turn === BLACK;
    let html = '';
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = flip ? 7 - vr : vr;
        const c = flip ? 7 - vc : vc;
        const piece = previewEngine.board[r][c];
        const colorClass = (r + c) % 2 === 0 ? 'light' : 'dark';
        const svg = piece ? getPieceSVG(piece.type, piece.color) : '';
        html += `<span class="preview-sq ${colorClass}" data-r="${r}" data-c="${c}" aria-hidden="true">${svg}</span>`;
      }
    }
    el.homePreviewBoard.innerHTML = html;
    el.homePreviewBoard.setAttribute(
      'aria-label',
      `Daily Challenge: ${puz.title}. ${puz.goal}. Open puzzle`
    );
  }

  function renderHome() {
    const rank = Data.getRankForXP(Store.data.xp);
    const totalStars = Store.getTotalStars();
    const clearedLevels = Object.keys(Store.data.levelStars).filter((k) => Store.data.levelStars[k] > 0).length;
    const solvedCount = Store.data.solvedPuzzles.length;
    const themeObj = Data.BOARD_THEMES.find((t) => t.id === Store.data.settings.boardTheme) || Data.BOARD_THEMES[0];

    el.homeRankBadge.textContent = rank.current.badge.replace('RANK ', 'Rank ');
    el.homeRankTitle.textContent = rank.current.title;
    el.homeXpText.textContent = `${Store.data.xp} XP`;
    el.homeStarsText.textContent = `${totalStars} / 36 ★`;
    el.homeXpBar.style.width = `${rank.progress}%`;
    el.homeNextRank.textContent = rank.next
      ? `${Math.max(0, rank.next.minXp - Store.data.xp)} XP to ${rank.next.title}`
      : 'Highest rank reached';

    // Next ladder level: first unlocked un-cleared level, else first un-cleared overall
    const levels = Data.LADDER_LEVELS;
    const nextLvl =
      levels.find((l) => totalStars >= l.starsNeeded && !(Store.data.levelStars[l.id] > 0)) ||
      levels.find((l) => !(Store.data.levelStars[l.id] > 0));
    el.homeLevelsNext.textContent = nextLvl
      ? `Next: Level ${String(nextLvl.id).padStart(2, '0')} · ${nextLvl.opponent} — ${nextLvl.name}`
      : 'All 12 opponents cleared';
    el.homeLevelsFoot.textContent = `${clearedLevels} / ${levels.length} cleared`;
    el.homeChallengesFoot.textContent = `${solvedCount} / ${Data.PUZZLES.length} puzzles solved`;
    el.homeThemeFoot.textContent = themeObj.name;

    // Daily Challenge preview (real position, oriented to side to move)
    const daily = getDailyPuzzle();
    const dailyDone = Store.isDailyCompletedToday();
    const streak = Store.data.daily.streak;
    renderPreviewBoard(daily);
    el.homeDailyTag.textContent = dailyDone ? 'Completed today' : 'Today’s position';
    el.homeDailyName.textContent = daily.title;
    el.homeDailyGoal.textContent = dailyDone
      ? 'Solved today — replay to sharpen the pattern'
      : daily.goal;
    el.homeDailyBtn.textContent = dailyDone ? 'Replay' : 'Solve';
    el.homeDailySub.textContent = dailyDone
      ? `Completed · ${daily.title}`
      : `${daily.category} · +100 XP first solve`;
    el.homeDailyMeta.textContent = dailyDone ? `Done · Streak ${streak}` : `Streak ${streak}`;
    el.homeRushMeta.textContent = `Best: ${Store.data.rushBest}`;

    const st = Store.data.stats;
    const winrate = st.gamesPlayed > 0 ? Math.round((st.wins / st.gamesPlayed) * 100) : 0;
    el.homeStatsSub.textContent = `Win rate ${winrate}% · ${st.gamesPlayed} games played`;
    el.homeXpStat.textContent = `${Store.data.xp} XP`;

    // Sync clock & segmented control without clobbering active edits
    if (document.activeElement !== el.homeClock) {
      el.homeClock.value = Store.data.settings.defaultClock;
    }
    setHomeMode(state.homeMode);
  }

  el.homeModeSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-home-mode]');
    if (!btn) return;
    Sound.click();
    setHomeMode(btn.dataset.homeMode);
  });

  el.homeClock.addEventListener('change', () => {
    Store.data.settings.defaultClock = el.homeClock.value;
    Store.save();
    el.setDefaultClock.value = el.homeClock.value;
    el.selectClock.value = el.homeClock.value;
  });

  // ---------- LEVELS VIEW ----------
  function renderLevels() {
    const totalStars = Store.getTotalStars();
    el.levelsTotalStars.textContent = totalStars;

    el.levelsGrid.innerHTML = Data.LADDER_LEVELS.map((lvl) => {
      const stars = Store.data.levelStars[lvl.id] || 0;
      const unlocked = totalStars >= lvl.starsNeeded;
      const starHtml = [1, 2, 3].map((n) => `<span class="${n <= stars ? 'on' : ''}">★</span>`).join('');
      const numLabel = `Level ${String(lvl.id).padStart(2, '0')}`;
      return `
        <div class="level-card ${unlocked ? 'unlocked' : 'locked'}">
          <div class="level-top">
            <span class="level-num">${numLabel}</span>
            <span class="level-stars" aria-label="${stars} of 3 stars">${starHtml}</span>
          </div>
          <div class="level-name">${lvl.name}</div>
          <div class="level-opp">${lvl.opponent} · ${DIFF_LABELS[lvl.difficulty] || lvl.difficulty}</div>
          <div class="level-tagline">${lvl.tagline}</div>
          <div class="level-foot">
            <span class="level-xp">+${lvl.xp} XP</span>
            ${
              unlocked
                ? `<button type="button" class="btn btn-primary btn-sm" data-start-level="${lvl.id}">${stars > 0 ? 'Replay' : 'Play'}</button>`
                : `<span class="level-num">${LOCK_SVG} ${lvl.starsNeeded} stars</span>`
            }
          </div>
        </div>
      `;
    }).join('');
  }

  el.levelsGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-start-level]');
    if (!btn) return;
    const lvl = Data.LADDER_LEVELS.find((l) => l.id === Number(btn.dataset.startLevel));
    if (lvl) {
      Sound.click();
      startLevelMatch(lvl);
    }
  });

  // ---------- CHALLENGES VIEW ----------
  function getDailyPuzzle() {
    const today = new Date().toISOString().slice(0, 10);
    let hash = 0;
    for (let i = 0; i < today.length; i++) hash = (hash * 31 + today.charCodeAt(i)) >>> 0;
    return Data.PUZZLES[hash % Data.PUZZLES.length];
  }

  function renderChallenges() {
    el.challengesSolvedCount.textContent = Store.data.solvedPuzzles.length;
    const daily = getDailyPuzzle();
    const dailyDone = Store.isDailyCompletedToday();

    el.dailyTitle.textContent = daily.title;
    el.dailyDesc.textContent = `${daily.goal}. First solve today earns +100 XP plus puzzle reward.`;
    el.dailyStreakNum.textContent = Store.data.daily.streak;
    el.dailyStatusBadge.textContent = dailyDone ? 'Completed' : 'Ready';
    el.dailyStatusBadge.className = `status-pill ${dailyDone ? 'done' : 'pending'}`;
    el.btnPlayDaily.textContent = dailyDone ? 'Replay daily' : 'Solve today’s puzzle';

    el.rushBestNum.textContent = Store.data.rushBest;

    const list = state.puzzleFilter === 'All'
      ? Data.PUZZLES
      : Data.PUZZLES.filter((p) => p.category === state.puzzleFilter);

    el.puzzlesGrid.innerHTML = list.map((p) => {
      const solved = Store.data.solvedPuzzles.includes(p.id);
      return `
        <button type="button" class="puzzle-card ${solved ? 'solved' : ''}" data-start-puzzle="${p.id}">
          <span class="puzzle-cat">${p.category}</span>
          <span class="puzzle-name">${p.title}</span>
          <span class="puzzle-goal">${p.goal}</span>
          <div class="puzzle-foot">
            <span class="level-xp">+${p.xp} XP</span>
            <span class="${solved ? 'puzzle-solved-tag' : ''}">${solved ? 'Solved' : 'Solve'}</span>
          </div>
        </button>
      `;
    }).join('');
  }

  el.puzzleFilters.addEventListener('click', (e) => {
    const chip = e.target.closest('.filter-chip');
    if (!chip) return;
    Sound.click();
    state.puzzleFilter = chip.dataset.cat;
    el.puzzleFilters.querySelectorAll('.filter-chip').forEach((c) => {
      const active = c === chip;
      c.classList.toggle('active', active);
      c.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    renderChallenges();
  });

  el.puzzlesGrid.addEventListener('click', (e) => {
    const card = e.target.closest('[data-start-puzzle]');
    if (!card) return;
    const puz = Data.PUZZLES.find((p) => p.id === card.dataset.startPuzzle);
    if (puz) {
      Sound.click();
      startPuzzleMatch(puz, 'puzzle');
    }
  });

  el.btnPlayDaily.addEventListener('click', () => {
    Sound.click();
    startPuzzleMatch(getDailyPuzzle(), 'daily');
  });

  el.btnPlayRush.addEventListener('click', () => {
    Sound.click();
    startRushMode();
  });

  // ---------- STATS & THEMES ----------
  function renderThemesGrid(container) {
    if (!container) return;
    const totalStars = Store.getTotalStars();
    const activeId = Store.data.settings.boardTheme;
    container.innerHTML = Data.BOARD_THEMES.map((t) => {
      const unlocked = totalStars >= t.starsRequired;
      const active = t.id === activeId && unlocked;
      return `
        <button type="button" class="theme-tile ${unlocked ? '' : 'locked'} ${active ? 'active' : ''}" data-theme-id="${t.id}" ${unlocked ? '' : 'disabled'} aria-pressed="${active ? 'true' : 'false'}">
          <div class="theme-swatch" aria-hidden="true">
            <div style="background-color:${t.sqLight}"></div>
            <div style="background-color:${t.sqDark}"></div>
            <div style="background-color:${t.accent}"></div>
            <div style="background-color:${t.swatchB}"></div>
          </div>
          <div class="theme-name">${t.name}</div>
          <div class="theme-req">${
            unlocked
              ? active ? 'Active' : t.desc || 'Select'
              : `${LOCK_SVG} ${t.starsRequired} stars to unlock`
          }</div>
        </button>
      `;
    }).join('');
  }

  function bindThemeClicks(container) {
    if (!container) return;
    container.addEventListener('click', (e) => {
      const tile = e.target.closest('[data-theme-id]');
      if (!tile || tile.classList.contains('locked') || tile.disabled) return;
      Store.data.settings.boardTheme = tile.dataset.themeId;
      Store.save();
      applySettings();
      Sound.click();
      renderThemesGrid(el.settingsThemesGrid);
      if (state.view === 'home') renderHome();
      showToast(`${Data.BOARD_THEMES.find((t) => t.id === tile.dataset.themeId)?.name || 'Board theme'} applied`);
    });
  }
  bindThemeClicks(el.settingsThemesGrid);

  function renderStats() {
    const st = Store.data.stats;
    const rank = Data.getRankForXP(Store.data.xp);
    const totalStars = Store.getTotalStars();
    const winrate = st.gamesPlayed > 0 ? Math.round((st.wins / st.gamesPlayed) * 100) : 0;

    el.statsRankPill.textContent = rank.current.title;
    if (el.statsXpText) el.statsXpText.textContent = String(Store.data.xp);
    el.kpiWinrate.textContent = `${winrate}%`;
    el.kpiGames.textContent = st.gamesPlayed;
    el.kpiPuzzles.textContent = st.puzzlesSolved;
    el.kpiStreak.textContent = st.bestWinStreak;
    el.kpiFastest.textContent = st.fastestMateMoves ? `${st.fastestMateMoves}` : '—';
    el.kpiRush.textContent = Store.data.rushBest;
    el.statsStarsBadge.textContent = `${totalStars} of 36 stars`;
  }

  // ---------- SETTINGS BINDINGS ----------
  const bindToggle = (input, key) => {
    input.addEventListener('change', () => {
      Store.data.settings[key] = input.checked;
      Store.save();
      applySettings();
      Sound.click();
      if (state.view === 'play') renderAll();
    });
  };
  bindToggle(el.setCoords, 'showCoords');
  bindToggle(el.setDots, 'showDots');
  bindToggle(el.setLast, 'highlightLast');
  bindToggle(el.setSound, 'soundEnabled');
  bindToggle(el.setAutoPromote, 'autoPromote');
  bindToggle(el.setUndo, 'allowUndo');
  bindToggle(el.setHints, 'allowHints');

  el.setAnimSpeed.addEventListener('change', () => {
    Store.data.settings.animSpeed = el.setAnimSpeed.value;
    Store.save();
    Sound.click();
    showToast(`Animation speed: ${el.setAnimSpeed.options[el.setAnimSpeed.selectedIndex].textContent}`);
  });
  if (el.setQuality) {
    el.setQuality.addEventListener('change', () => {
      Store.data.settings.qualityMode = el.setQuality.value;
      Store.save();
      Sound.click();
      applySettings();
      if (state.view === 'play') renderAll();
      showToast(`Visual quality: ${el.setQuality.options[el.setQuality.selectedIndex].textContent}`);
    });
  }
  if (el.setCamera) {
    el.setCamera.addEventListener('change', () => {
      Store.data.settings.cameraPreset = el.setCamera.value;
      Store.save();
      Sound.click();
      if (arena3d) arena3d.setCameraPreset(el.setCamera.value);
      showToast(`Camera: ${el.setCamera.options[el.setCamera.selectedIndex].textContent}`);
    });
  }
  el.setVolume.addEventListener('input', () => {
    const v = Number(el.setVolume.value) / 100;
    Store.data.settings.soundVolume = v;
    Sound.volume = v;
    el.setVolLabel.textContent = `${el.setVolume.value}%`;
    Store.save();
  });
  el.setVolume.addEventListener('change', () => Sound.move());
  // Phase 5 sound audition buttons in Settings
  const bindSfxBtn = (id, fn) => {
    const b = $(id);
    if (b) b.addEventListener('click', () => { Sound.ensure(); fn(); });
  };
  bindSfxBtn('btn-sfx-logo', () => Sound.sonicLogo(false));
  bindSfxBtn('btn-sfx-move', () => Sound.move());
  bindSfxBtn('btn-sfx-capture', () => Sound.capture());
  bindSfxBtn('btn-sfx-mate', () => Sound.checkmate());
  el.setDefaultClock.addEventListener('change', () => {
    Store.data.settings.defaultClock = el.setDefaultClock.value;
    Store.save();
    el.selectClock.value = el.setDefaultClock.value;
    el.homeClock.value = el.setDefaultClock.value;
    if (state.view === 'play' && state.playKind === 'quick') updateQuickSetupNote();
    Sound.click();
  });

  el.btnResetProgress.addEventListener('click', () => el.resetModal.classList.remove('hidden'));
  el.btnResetCancel.addEventListener('click', () => el.resetModal.classList.add('hidden'));
  el.resetModal.addEventListener('click', (e) => {
    if (e.target === el.resetModal) el.resetModal.classList.add('hidden');
  });
  el.btnResetConfirm.addEventListener('click', () => {
    Store.resetAll();
    el.resetModal.classList.add('hidden');
    state.homeMode = 'ai';
    el.homeDifficulty.value = 'tactical';
    el.homeSide.value = 'w';
    el.selectMode.value = 'ai';
    el.selectDifficulty.value = 'tactical';
    el.selectSide.value = 'w';
    applySettings();
    updateGlobalChips();
    renderThemesGrid(el.settingsThemesGrid);
    renderHome();
    showToast('All progress reset');
  });

  // ---------- GAME MODE LAUNCHERS ----------
  function resetCommonPlayUI() {
    clearSessionTimers();
    stopClock();
    if (el.btnNewMatch) el.btnNewMatch.classList.remove('hidden');
    if (el.onlineStatusBanner) el.onlineStatusBanner.classList.add('hidden');
    if (el.onlineDrawBanner) el.onlineDrawBanner.classList.add('hidden');
    if (el.btnOfferDraw) el.btnOfferDraw.classList.add('hidden');
    if (el.btnClaimDraw) el.btnClaimDraw.classList.add('hidden');
    if (el.btnUndo) el.btnUndo.classList.remove('hidden');
    if (el.btnHint) el.btnHint.classList.remove('hidden');
    // Note: Rush interval is intentionally NOT stopped here so Rush can
    // advance puzzle-to-puzzle without losing its run clock. Non-Rush
    // launchers and navigate() away from Play stop it explicitly.
    state.selected = null;
    state.legalMoves = [];
    state.pendingPromo = null;
    state.aiThinking = false;
    state.gameOver = false;
    state.endStatus = null;
    state.hintMove = null;
    state.dragging = null;
    state.animating = false;
    state.hintsUsed = 0;
    state.undosUsed = 0;
    state.puzzleStep = 0;
    state.puzzleSnapshots = [];
    state.hiddenSquares.clear();
    el.animLayer.innerHTML = '';
    el.hintOverlay.innerHTML = '';
    el.dragGhost.classList.add('hidden');
    el.promoModal.classList.add('hidden');
    el.gameoverModal.classList.add('hidden');
    el.confirmModal.classList.add('hidden');
    el.quickSetupNote.classList.add('hidden');
    if (el.selectClock) el.selectClock.value = Store.data.settings.defaultClock;
  }

  function syncQuickSetupRows() {
    const isPvp = el.selectMode.value === 'pvp';
    el.rowDifficulty.classList.toggle('hidden', isPvp);
    el.rowSide.classList.toggle('hidden', isPvp);
  }

  function isDraftDirty() {
    if (state.playKind !== 'quick' || state.view !== 'play') return false;
    const curClock = state.activeClockStr;
    const draftClock = el.selectClock.value;
    const modeDiff = el.selectMode.value !== state.mode;
    const clockDiff = draftClock !== curClock;
    if (modeDiff || clockDiff) return true;
    if (state.mode === 'ai') {
      if (el.selectDifficulty.value !== state.difficulty) return true;
      const pref = state.sidePref;
      if (el.selectSide.value !== pref) return true;
    }
    return false;
  }

  function updateQuickSetupNote() {
    el.quickSetupNote.classList.toggle('hidden', !isDraftDirty());
  }

  function startQuickPlay(opts = {}) {
    if (state.view !== 'play') state.returnView = state.view;

    const mode = opts.mode === 'pvp' ? 'pvp' : opts.mode === 'ai' ? 'ai' : (el.selectMode.value === 'pvp' ? 'pvp' : 'ai');
    const difficulty = opts.difficulty || el.selectDifficulty.value || 'tactical';
    const rawSide = opts.side || el.selectSide.value || 'w';
    const sidePref = ['w', 'b', 'random'].includes(rawSide) ? rawSide : 'w';
    const clockStr = opts.clock !== undefined && opts.clock !== null
      ? String(opts.clock)
      : (el.selectClock.value || Store.data.settings.defaultClock || '0');

    resetCommonPlayUI();
    stopRushTimer();

    state.playKind = 'quick';
    state.activeLevel = null;
    state.activePuzzle = null;

    engine.reset();
    state.mode = mode;
    state.difficulty = DIFF_LABELS[difficulty] ? difficulty : 'tactical';
    state.aiOpts = {};
    state.sidePref = sidePref;
    state.humanColor = sidePref === 'random' ? (Math.random() < 0.5 ? WHITE : BLACK) : sidePref;
    state.flipped = state.mode === 'ai' && state.humanColor === BLACK;

    const tc = parseTimeControl(clockStr);
    state.clockBaseMs = tc.baseMs;
    state.clockIncMs = tc.incMs;
    state.clocks = { w: tc.baseMs, b: tc.baseMs };
    state.activeClockStr = clockStr;

    el.selectMode.value = mode;
    el.selectDifficulty.value = state.difficulty;
    el.selectSide.value = sidePref;
    el.selectClock.value = clockStr;
    syncQuickSetupRows();

    el.playModeBadge.textContent = state.mode === 'ai' ? 'Quick match' : 'Pass & Play';
    el.playTitle.textContent = state.mode === 'ai' ? 'vs Icon AI' : 'Two players';
    el.quickSetupCard.classList.remove('hidden');
    el.challengeHud.classList.add('hidden');
    el.rushStatsBar.classList.add('hidden');
    el.btnResign.classList.remove('hidden');

    navigate('play');
    renderAll();
    startClock();

    if (state.mode === 'ai' && engine.turn !== state.humanColor) triggerAIMove();
  }

  function startLevelMatch(lvl) {
    if (state.view !== 'play') state.returnView = state.view;
    resetCommonPlayUI();
    stopRushTimer();

    state.playKind = 'level';
    state.activeLevel = lvl;
    state.activePuzzle = null;

    engine.reset();
    state.mode = 'ai';
    state.difficulty = lvl.difficulty;
    state.aiOpts = { depth: lvl.depth, jitter: lvl.jitter };
    state.humanColor = WHITE;
    state.flipped = false;

    const tc = parseTimeControl(lvl.timeControl);
    state.clockBaseMs = tc.baseMs;
    state.clockIncMs = tc.incMs;
    state.clocks = { w: tc.baseMs, b: tc.baseMs };
    state.activeClockStr = lvl.timeControl;

    el.playModeBadge.textContent = `Level ${String(lvl.id).padStart(2, '0')}`;
    el.playTitle.textContent = `${lvl.name} · vs ${lvl.opponent}`;
    el.quickSetupCard.classList.add('hidden');
    el.challengeHud.classList.remove('hidden');
    el.challengeGoalText.textContent = `Win to earn up to 3 stars · +${lvl.xp} XP`;
    el.rushStatsBar.classList.add('hidden');
    el.btnResign.classList.remove('hidden');

    navigate('play');
    renderAll();
    startClock();
  }

  function startPuzzleMatch(puz, kind = 'puzzle') {
    if (state.view !== 'play') state.returnView = state.view;
    // resetCommonPlayUI preserves Rush run counters (score/lives/time/queue).
    resetCommonPlayUI();
    if (kind !== 'rush') stopRushTimer();

    state.playKind = kind;
    state.activePuzzle = puz;
    state.activeLevel = null;
    state.puzzleStep = 0;
    state.puzzleSnapshots = [];
    state.mode = 'pvp';
    state.aiThinking = false;
    state.gameOver = false;

    engine.loadFEN(puz.fen);
    state.humanColor = engine.turn;
    state.flipped = engine.turn === BLACK;
    state.clockBaseMs = 0;
    state.clockIncMs = 0;
    state.clocks = { w: 0, b: 0 };

    el.playModeBadge.textContent = kind === 'daily' ? 'Daily Challenge' : kind === 'rush' ? 'Puzzle Rush' : puz.category;
    el.playTitle.textContent = puz.title;
    el.quickSetupCard.classList.add('hidden');
    el.challengeHud.classList.remove('hidden');
    el.challengeGoalText.textContent = puz.goal;
    el.rushStatsBar.classList.toggle('hidden', kind !== 'rush');
    el.btnResign.classList.add('hidden');

    if (kind !== 'rush') updateRushHud();
    navigate('play');
    renderAll();
  }

  function startRushMode() {
    state.returnView = state.view !== 'play' ? state.view : (state.returnView || 'challenges');
    stopRushTimer();
    resetCommonPlayUI();
    state.rushScore = 0;
    state.rushLives = 3;
    state.rushTimeMs = 120000;
    state.rushQueue = [...Data.PUZZLES].sort(() => Math.random() - 0.5);

    updateRushHud();
    navigate('play');
    loadNextRushPuzzle();

    state.rushTimer = setInterval(() => {
      if (state.view !== 'play' || state.playKind !== 'rush' || state.gameOver) return;
      state.rushTimeMs -= 200;
      if (state.rushTimeMs <= 0) {
        state.rushTimeMs = 0;
        updateRushHud();
        finishRush('Time’s up');
        return;
      }
      updateRushHud();
    }, 200);
  }

  function stopRushTimer() {
    if (state.rushTimer) {
      clearInterval(state.rushTimer);
      state.rushTimer = null;
    }
  }

  function updateRushHud() {
    el.rushScoreVal.textContent = state.rushScore;
    el.rushLivesVal.textContent = '♥'.repeat(state.rushLives) + '♡'.repeat(Math.max(0, 3 - state.rushLives));
    el.rushLivesVal.setAttribute('aria-label', `${state.rushLives} lives remaining`);
    el.rushTimerVal.textContent = formatClock(state.rushTimeMs);
  }

  function loadNextRushPuzzle() {
    if (state.rushQueue.length === 0) {
      state.rushQueue = [...Data.PUZZLES].sort(() => Math.random() - 0.5);
    }
    const nextP = state.rushQueue.pop();
    startPuzzleMatch(nextP, 'rush');
    updateRushHud();
  }

  function finishRush(kicker) {
    stopRushTimer();
    clearSessionTimers();
    state.gameOver = true;
    state.aiThinking = false;
    state.selected = null;
    state.legalMoves = [];
    state.hintMove = null;
    const isRecord = Store.recordRushScore(state.rushScore);
    const xp = state.rushScore * 15;
    Sound.gameOver();
    updateGlobalChips();
    renderAll();

    showResultModal({
      kicker,
      title: isRecord && state.rushScore > 0 ? 'New best score' : 'Puzzle Rush complete',
      desc: `You solved ${state.rushScore} ${state.rushScore === 1 ? 'puzzle' : 'puzzles'} this run.`,
      xpText: `+${xp} XP`,
      stars: 0,
      statA: state.rushScore,
      statALbl: 'Solved',
      statB: Store.data.rushBest,
      statBLbl: 'Best',
      primaryLabel: 'Play again',
      secondaryLabel: 'Challenges',
      onPrimary: () => startRushMode(),
      onSecondary: () => navigate('challenges'),
    });
  }

  function restartCurrent() {
    if (state.playKind === 'level' && state.activeLevel) startLevelMatch(state.activeLevel);
    else if (state.playKind === 'puzzle' && state.activePuzzle) startPuzzleMatch(state.activePuzzle, 'puzzle');
    else if (state.playKind === 'daily' && state.activePuzzle) startPuzzleMatch(state.activePuzzle, 'daily');
    else if (state.playKind === 'rush') startRushMode();
    else startQuickPlay({
      mode: state.mode,
      difficulty: state.difficulty,
      side: state.sidePref,
      clock: state.activeClockStr,
    });
  }

  // ---------- FIDE Art. 6.9 TIMEOUT MATING MATERIAL CHECK ----------
  // Leaves engine.js completely untouched / byte-identical.
  function hasMatingMaterial(color) {
    const mine = [];
    const oppPieces = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = engine.board[r][c];
        if (!p || p.type === 'k') continue;
        const entry = { type: p.type, sqColor: (r + c) % 2 };
        if (p.color === color) mine.push(entry);
        else oppPieces.push(entry);
      }
    }
    if (mine.length === 0) return false;
    if (mine.some((p) => p.type === 'q' || p.type === 'r' || p.type === 'p')) return true;
    if (mine.length >= 2) {
      // K+B+N, K+B+B, K+N+N can construct a checkmate under FIDE Art. 6.9
      const allSameColorBishops = mine.every((p) => p.type === 'b' && p.sqColor === mine[0].sqColor);
      if (!allSameColorBishops) return true;
      // Same-color bishops only mate if opponent has a blocking minor/pawn piece
      return oppPieces.some((p) => p.type === 'p' || p.type === 'n' || p.type === 'r' || p.type === 'q' || (p.type === 'b' && p.sqColor !== mine[0].sqColor));
    }
    // Single minor piece (B or N): can only mate if opponent has a piece capable of self-blocking
    if (mine[0].type === 'n') {
      return oppPieces.some((p) => p.type !== 'k');
    }
    if (mine[0].type === 'b') {
      return oppPieces.some((p) => p.type === 'n' || p.type === 'p' || (p.type === 'b' && p.sqColor !== mine[0].sqColor));
    }
    return false;
  }

  // ---------- TIERED 3D ARENA (Three.js + 2D Fallback) ----------
  let arena3d = null;
  let arenaQuality = null;

  function on3DSquareTap(r, c) {
    if (!isHumanTurn() || state.pendingPromo) return;
    Sound.ensure();
    if (state.selected && tryAttemptMove(state.selected.r, state.selected.c, r, c)) return;
    const piece = engine.board[r][c];
    if (piece && piece.color === engine.turn) {
      state.selected = { r, c };
      state.legalMoves = engine.getLegalMovesFrom(r, c);
      renderBoard();
      renderActionStates();
    } else {
      state.selected = null;
      state.legalMoves = [];
      renderBoard();
      renderActionStates();
    }
  }

  function sync3DMode(theme) {
    const s = Store.data.settings;
    const want3D = s.qualityMode !== 'perf' && window.IconArena3D && window.IconArena3D.hasWebGL();
    if (!want3D) {
      if (arena3d) { arena3d.dispose(); arena3d = null; arenaQuality = null; }
      if (el.boardFrame) el.boardFrame.classList.remove('is-3d');
      return;
    }
    if (!el.board3d || !el.boardFrame) return;
    if (!arena3d || arenaQuality !== s.qualityMode) {
      if (arena3d) arena3d.dispose();
      try {
        arena3d = new window.IconArena3D.Arena3D(el.board3d, {
          quality: s.qualityMode || 'cinematic',
          cameraPreset: s.cameraPreset || 'broadcast',
          onSquareTap: on3DSquareTap,
        });
        arenaQuality = s.qualityMode;
      } catch (_) {
        arena3d = null;
        arenaQuality = null;
        el.boardFrame.classList.remove('is-3d');
        return;
      }
    }
    el.boardFrame.classList.add('is-3d');
    if (theme) arena3d.setTheme(theme);
    arena3d.setCameraPreset(s.cameraPreset || 'broadcast');
    if (state.view === 'play') {
      requestAnimationFrame(() => { if (arena3d) arena3d.resize(); sync3DBoard(); });
    }
  }

  function sync3DBoard() {
    if (!arena3d) return;
    const s = Store.data.settings;
    const lastRecord = engine.history[engine.history.length - 1];
    const kingInCheck = engine.inCheck(engine.turn) ? engine.findKing(engine.turn) : null;
    arena3d.sync(engine.board, {
      flipped: state.flipped,
      selected: state.selected,
      legalMoves: state.legalMoves,
      lastMove: lastRecord ? lastRecord.move : null,
      kingInCheck,
      showLast: s.highlightLast,
      showDots: s.showDots,
      hintMove: state.hintMove,
    });
  }

  // ---------- CLOCKS ----------
  function parseTimeControl(val) {
    if (!val || val === '0') return { baseMs: 0, incMs: 0 };
    const [base, inc] = String(val).split('+').map(Number);
    return { baseMs: (base || 0) * 1000, incMs: (inc || 0) * 1000 };
  }
  function formatClock(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`;
  }
  function stopClock() {
    if (state.clockInterval) {
      clearInterval(state.clockInterval);
      state.clockInterval = null;
    }
  }
  function startClock() {
    stopClock();
    if (state.clockBaseMs <= 0 || state.gameOver) return;
    state.lastTickTs = performance.now();
    state.clockInterval = setInterval(() => {
      if (state.view !== 'play' || state.gameOver || engine.history.length === 0) {
        state.lastTickTs = performance.now();
        return;
      }
      const now = performance.now();
      state.clocks[engine.turn] -= (now - state.lastTickTs);
      state.lastTickTs = now;
      if (state.clocks[engine.turn] <= 0) {
        state.clocks[engine.turn] = 0;
        renderClocks();
        // In Online mode, the Durable Object server alarm is the sole timeout authority.
        if (state.playKind === 'online') return;
        const claimant = engine.turn === WHITE ? BLACK : WHITE;
        if (!hasMatingMaterial(claimant)) {
          handleMatchEnd({
            over: true,
            type: 'draw',
            winner: null,
            reason: 'Draw on time — insufficient mating material (FIDE Art. 6.9)',
          });
        } else {
          handleMatchEnd({
            over: true,
            type: 'timeout',
            winner: claimant,
            reason: 'Time expired',
          });
        }
        return;
      }
      if (state.clocks[engine.turn] <= 10000 && Sound.lowClockTick) {
        Sound.lowClockTick(state.clocks[engine.turn]);
      }
      renderClocks();
    }, 100);
  }
  function renderClocks() {
    const topC = state.flipped ? WHITE : BLACK;
    const botC = state.flipped ? BLACK : WHITE;
    if (state.clockBaseMs <= 0) {
      el.clockTop.classList.add('hidden');
      el.clockBottom.classList.add('hidden');
      return;
    }
    el.clockTop.classList.remove('hidden');
    el.clockBottom.classList.remove('hidden');
    el.clockTop.textContent = formatClock(state.clocks[topC]);
    el.clockBottom.textContent = formatClock(state.clocks[botC]);
    el.clockTop.classList.toggle('clock-low', state.clocks[topC] < 20000);
    el.clockBottom.classList.toggle('clock-low', state.clocks[botC] < 20000);
  }

  // ---------- RENDERING BOARD & HUD ----------
  function isHumanTurn() {
    if (state.view !== 'play' || state.gameOver || state.aiThinking || state.animating) return false;
    if (isPuzzleKind()) {
      return engine.turn === state.humanColor && state.puzzleStep < (state.activePuzzle ? state.activePuzzle.solution.length : 0);
    }
    if (state.playKind === 'online') {
      return Online && Online.connState === 'connected' && engine.turn === state.humanColor;
    }
    if (state.mode === 'pvp') return true;
    return engine.turn === state.humanColor;
  }

  function renderPlayerBars() {
    const topColor = state.flipped ? WHITE : BLACK;
    const bottomColor = state.flipped ? BLACK : WHITE;

    const labelFor = (color) => {
      if (state.playKind === 'online' && onlinePlayers) {
        const p = onlinePlayers[color];
        const status = p ? (p.connected ? '' : ' (offline)') : '';
        return `${p ? p.name : (color === WHITE ? 'White' : 'Black')}${color === state.humanColor ? ' (You)' : ''}${status}`;
      }
      if (state.playKind === 'level' && state.activeLevel) {
        return color === state.humanColor ? `You (${color === WHITE ? 'White' : 'Black'})` : state.activeLevel.opponent;
      }
      if (isPuzzleKind()) {
        return color === state.humanColor ? `You (${color === WHITE ? 'White' : 'Black'})` : 'Puzzle opponent';
      }
      if (state.mode === 'pvp') return color === WHITE ? 'White' : 'Black';
      return color === state.humanColor
        ? `You (${color === WHITE ? 'White' : 'Black'})`
        : `Icon AI · ${DIFF_LABELS[state.difficulty] || 'Tactical'}`;
    };

    const setAvatar = (color, node) => {
      node.className = `player-avatar ${color === WHITE ? 'avatar-light' : 'avatar-dark'}`;
      node.textContent = state.mode === 'ai' && !isPuzzleKind() && color !== state.humanColor ? 'AI' : (color === WHITE ? 'W' : 'B');
    };

    el.nameTop.textContent = labelFor(topColor);
    el.nameBottom.textContent = labelFor(bottomColor);
    setAvatar(topColor, el.avatarTop);
    setAvatar(bottomColor, el.avatarBottom);

    el.playerTop.classList.toggle('active-turn', !state.gameOver && engine.turn === topColor);
    el.playerBottom.classList.toggle('active-turn', !state.gameOver && engine.turn === bottomColor);
    el.thinkingTop.classList.toggle('hidden', !(state.aiThinking && engine.turn === topColor));
    el.thinkingBottom.classList.toggle('hidden', !(state.aiThinking && engine.turn === bottomColor));

    const caps = engine.getCapturedPieces();
    el.capturedTop.innerHTML = (topColor === WHITE ? caps.white : caps.black).map((t) => getPieceSVG(t, topColor === WHITE ? BLACK : WHITE)).join('');
    el.capturedBottom.innerHTML = (bottomColor === WHITE ? caps.white : caps.black).map((t) => getPieceSVG(t, bottomColor === WHITE ? BLACK : WHITE)).join('');

    el.diffTop.textContent = '';
    el.diffBottom.textContent = '';
    if (caps.advantage > 0) (topColor === WHITE ? el.diffTop : el.diffBottom).textContent = `+${caps.advantage}`;
    else if (caps.advantage < 0) (topColor === BLACK ? el.diffTop : el.diffBottom).textContent = `+${Math.abs(caps.advantage)}`;

    renderClocks();
  }

  const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

  function renderBoard() {
    const s = Store.data.settings;
    const lastRecord = engine.history[engine.history.length - 1];
    const lastMove = lastRecord ? lastRecord.move : null;
    const kingPos = engine.inCheck(engine.turn) ? engine.findKing(engine.turn) : null;

    const targetMap = new Map();
    for (const m of state.legalMoves) targetMap.set(`${m.toR},${m.toC}`, m);

    el.board.innerHTML = '';
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = state.flipped ? 7 - vr : vr;
        const c = state.flipped ? 7 - vc : vc;

        const sq = document.createElement('div');
        const colorClass = (r + c) % 2 === 0 ? 'light' : 'dark';
        sq.className = `square ${colorClass}`;
        sq.dataset.r = String(r);
        sq.dataset.c = String(c);
        sq.setAttribute('role', 'gridcell');

        const piece = engine.board[r][c];
        const isSel = state.selected && state.selected.r === r && state.selected.c === c;
        const tm = targetMap.get(`${r},${c}`);

        if (s.highlightLast && lastMove && ((lastMove.fromR === r && lastMove.fromC === c) || (lastMove.toR === r && lastMove.toC === c))) {
          sq.classList.add('last-move');
        }
        if (isSel) sq.classList.add('selected');
        if (kingPos && kingPos.r === r && kingPos.c === c) sq.classList.add('in-check');

        let label = `${FILES[c]}${RANKS[r]}`;
        if (piece) label += `, ${piece.color === WHITE ? 'white' : 'black'} ${PIECE_NAMES[piece.type]}`;
        if (isSel) label += ', selected';
        else if (tm) label += ', legal move';
        sq.setAttribute('aria-label', label);

        if (s.showCoords) {
          if (vc === 0) {
            const rl = document.createElement('span');
            rl.className = 'coord-rank';
            rl.textContent = RANKS[r];
            sq.appendChild(rl);
          }
          if (vr === 7) {
            const fl = document.createElement('span');
            fl.className = 'coord-file';
            fl.textContent = FILES[c];
            sq.appendChild(fl);
          }
        }

        if (piece) {
          const pEl = document.createElement('div');
          pEl.className = 'piece';
          if (state.dragging && state.dragging.moved && state.dragging.r === r && state.dragging.c === c) pEl.classList.add('is-dragging');
          if (state.hiddenSquares.has(`${r},${c}`)) pEl.classList.add('is-hidden-anim');
          pEl.innerHTML = getPieceSVG(piece.type, piece.color);
          sq.appendChild(pEl);
        }

        if (s.showDots && tm) {
          const marker = document.createElement('div');
          marker.className = piece || tm.enPassant ? 'capture-ring' : 'move-dot';
          sq.appendChild(marker);
        }
        el.board.appendChild(sq);
      }
    }
    renderHintArrow();
    sync3DBoard();
  }

  function renderActionStates() {
    const s = Store.data.settings;
    const puzzleMode = isPuzzleKind();

    const undoDisabled =
      state.playKind === 'online' ||
      !s.allowUndo ||
      state.playKind === 'rush' ||
      state.gameOver ||
      state.aiThinking ||
      state.animating ||
      (puzzleMode ? state.puzzleSnapshots.length === 0 : engine.history.length === 0);
    el.btnUndo.disabled = undoDisabled;
    el.btnUndo.classList.toggle('hidden', state.playKind === 'online');

    let hintDisabled = state.playKind === 'online' || !s.allowHints || state.gameOver || !isHumanTurn();
    if (puzzleMode && state.activePuzzle && state.puzzleStep >= state.activePuzzle.solution.length) {
      hintDisabled = true;
    }
    el.btnHint.disabled = hintDisabled;
    el.btnHint.classList.toggle('hidden', state.playKind === 'online');

    if (el.btnOfferDraw) {
      el.btnOfferDraw.classList.toggle('hidden', state.playKind !== 'online' || state.gameOver);
      el.btnOfferDraw.disabled = state.playKind !== 'online' || state.gameOver || onlineDrawOffer === state.humanColor;
    }
    if (el.btnClaimDraw) {
      const canClaim = state.playKind === 'online' && !state.gameOver && !!onlineClaimableDraw && engine.turn === state.humanColor;
      el.btnClaimDraw.classList.toggle('hidden', !canClaim);
    }
    if (el.onlineStatusBanner) {
      el.onlineStatusBanner.classList.toggle('hidden', state.playKind !== 'online');
    }
    if (el.onlineDrawBanner) {
      const showOffer = state.playKind === 'online' && !state.gameOver && !!onlineDrawOffer && onlineDrawOffer !== state.humanColor;
      el.onlineDrawBanner.classList.toggle('hidden', !showOffer);
    }

    el.btnResign.disabled = state.gameOver || (state.playKind !== 'online' && engine.history.length === 0);
  }

  function renderHintArrow() {
    el.hintOverlay.innerHTML = '';
    if (!state.hintMove) {
      if (arena3d) arena3d.setHint(null);
      return;
    }
    const toVis = (r, c) => ({
      x: (state.flipped ? 7 - c : c) * 100 + 50,
      y: (state.flipped ? 7 - r : r) * 100 + 50,
    });
    const p1 = toVis(state.hintMove.fromR, state.hintMove.fromC);
    const p2 = toVis(state.hintMove.toR, state.hintMove.toC);
    el.hintOverlay.innerHTML = `
      <defs>
        <marker id="hint-head" markerWidth="6" markerHeight="6" refX="4.2" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="#5E4230"/>
        </marker>
      </defs>
      <circle cx="${p1.x}" cy="${p1.y}" r="36" fill="none" stroke="#FBF8F1" stroke-width="16" stroke-opacity="0.75"/>
      <circle cx="${p1.x}" cy="${p1.y}" r="36" fill="none" stroke="#5E4230" stroke-width="8"/>
      <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#FBF8F1" stroke-width="24" stroke-linecap="round" stroke-opacity="0.75"/>
      <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#5E4230" stroke-width="13" stroke-linecap="round" marker-end="url(#hint-head)"/>
    `;
    if (arena3d) arena3d.setHint(state.hintMove);
  }

  function renderHistory() {
    const h = engine.history;
    if (h.length === 0) {
      el.moveList.innerHTML = '<div class="empty-history">Moves will appear here as they are played.</div>';
      return;
    }
    let html = '';
    for (let i = 0; i < h.length; i += 2) {
      html += `
        <div class="move-row">
          <span class="move-num">${Math.floor(i / 2) + 1}.</span>
          <span class="move-san ${i === h.length - 1 ? 'latest' : ''}">${h[i].san}</span>
          <span class="move-san ${i + 1 === h.length - 1 ? 'latest' : ''}">${h[i + 1] ? h[i + 1].san : ''}</span>
        </div>`;
    }
    el.moveList.innerHTML = html;
    el.moveList.scrollTop = el.moveList.scrollHeight;
  }

  function renderStatus() {
    const st = (state.gameOver && state.endStatus) ? state.endStatus : engine.getStatus();
    el.statusDot.className = 'status-indicator';
    if (state.gameOver || st.over) {
      el.statusDot.classList.add('check');
      if (st.type === 'timeout') {
        el.statusTitle.textContent = `${st.winner === WHITE ? 'White' : 'Black'} wins on time`;
      } else if (st.type === 'resign') {
        el.statusTitle.textContent = `${st.winner === WHITE ? 'White' : 'Black'} wins by resignation`;
      } else if (st.type === 'checkmate') {
        el.statusTitle.textContent = `Checkmate — ${st.winner === WHITE ? 'White' : 'Black'} wins`;
      } else if (isPuzzleKind()) {
        el.statusTitle.textContent = state.playKind === 'rush' ? 'Puzzle Rush complete' : 'Puzzle solved';
      } else {
        el.statusTitle.textContent = st.reason || 'Game over';
      }
      el.statusSub.textContent = 'Game complete';
      return;
    }
    if (st.inCheck) {
      el.statusDot.classList.add('check');
      el.statusTitle.textContent = `${engine.turn === WHITE ? 'White' : 'Black'} is in check`;
    } else {
      if (engine.turn === BLACK) el.statusDot.classList.add('black-turn');
      el.statusTitle.textContent = `${engine.turn === WHITE ? 'White' : 'Black'} to move`;
    }
    el.statusSub.textContent = state.aiThinking ? 'Calculating next move…' : `Move ${engine.fullMove}`;
  }

  function renderAll() {
    syncBodyHudClass();
    renderPlayerBars();
    renderBoard();
    renderHistory();
    renderStatus();
    renderActionStates();
  }

  // ---------- PIECE MOVEMENT ANIMATIONS ----------
  function toVisualCoords(r, c) {
    return { vr: state.flipped ? 7 - r : r, vc: state.flipped ? 7 - c : c };
  }

  function animateMove(record, opts = {}) {
    const m = record.move;
    const fromDrop = opts.fromDrop || false;
    const duration = animDuration(m.piece === 'n', fromDrop);
    const myAnim = ++animToken;

    state.hiddenSquares.clear();
    state.hiddenSquares.add(`${m.toR},${m.toC}`);
    if (m.castle === 'K') state.hiddenSquares.add(`${m.fromR},5`);
    if (m.castle === 'Q') state.hiddenSquares.add(`${m.fromR},3`);
    state.animating = true;
    renderAll();

    el.animLayer.innerHTML = '';
    const boardRect = el.board.getBoundingClientRect();
    const sqSize = boardRect.width / 8;

    const createClone = (type, color, r, c, cls) => {
      const { vr, vc } = toVisualCoords(r, c);
      const div = document.createElement('div');
      div.className = `anim-piece ${cls}`;
      div.style.left = `${vc * 12.5}%`;
      div.style.top = `${vr * 12.5}%`;
      div.innerHTML = getPieceSVG(type, color);
      el.animLayer.appendChild(div);
      return div;
    };

    if (m.captured) {
      const capR = m.enPassant ? m.fromR : m.toR;
      const cap = createClone(m.captured, m.color === WHITE ? BLACK : WHITE, capR, m.toC, 'capturing');
      cap.animate(
        [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0.85)', opacity: 0.7, offset: 0.55 }, { transform: 'scale(0.32)', opacity: 0 }],
        { duration: duration * 0.92, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' }
      );
    }

    const startPos = toVisualCoords(m.fromR, m.fromC);
    const endPos = toVisualCoords(m.toR, m.toC);
    let dx = (endPos.vc - startPos.vc) * sqSize;
    let dy = (endPos.vr - startPos.vr) * sqSize;
    let startX = 0, startY = 0, originR = m.fromR, originC = m.fromC;

    if (fromDrop && typeof opts.dropClientX === 'number' && typeof opts.dropClientY === 'number') {
      startX = opts.dropClientX - (boardRect.left + (endPos.vc + 0.5) * sqSize);
      startY = opts.dropClientY - (boardRect.top + (endPos.vr + 0.5) * sqSize);
      dx = 0; dy = 0; originR = m.toR; originC = m.toC;
    }

    const mover = createClone(m.promotion ? 'p' : m.piece, m.color, originR, originC, 'moving');
    const frames = m.piece === 'n' && !fromDrop
      ? [
          { transform: `translate(${startX}px, ${startY}px) scale(1)` },
          { transform: `translate(${(startX + dx) * 0.5}px, ${(startY + dy) * 0.5 - sqSize * 0.24}px) scale(1.15)`, offset: 0.48 },
          { transform: `translate(${dx}px, ${dy}px) scale(1)` },
        ]
      : [
          { transform: `translate(${startX}px, ${startY}px) scale(1.04)` },
          { transform: `translate(${(startX + dx) * 0.5}px, ${(startY + dy) * 0.5 - sqSize * 0.05}px) scale(1.08)`, offset: 0.45 },
          { transform: `translate(${dx}px, ${dy}px) scale(1)` },
        ];
    mover.animate(frames, { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });

    if (m.castle === 'K' || m.castle === 'Q') {
      const rFromC = m.castle === 'K' ? 7 : 0;
      const rToC = m.castle === 'K' ? 5 : 3;
      const rdx = (toVisualCoords(m.fromR, rToC).vc - toVisualCoords(m.fromR, rFromC).vc) * sqSize;
      const rook = createClone('r', m.color, m.fromR, rFromC, 'moving');
      rook.animate(
        [{ transform: 'translate(0px, 0px)' }, { transform: `translate(${rdx}px, 0px)` }],
        { duration: duration + 40, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
      );
    }

    if (m.captured || record.wasCheck) {
      const ring = document.createElement('div');
      ring.className = 'impact-ring';
      ring.style.left = `${endPos.vc * 12.5}%`;
      ring.style.top = `${endPos.vr * 12.5}%`;
      el.animLayer.appendChild(ring);
    }

    return new Promise((resolve) => {
      setTimeout(() => {
        if (myAnim === animToken) {
          el.animLayer.innerHTML = '';
          state.hiddenSquares.clear();
          state.animating = false;
          renderAll();
        }
        resolve();
      }, duration + (m.castle ? 50 : 12));
    });
  }

  function animateSnapBack(r, c, dropClientX, dropClientY) {
    const piece = engine.board[r]?.[c];
    if (!piece) { renderBoard(); return; }
    const rect = el.board.getBoundingClientRect();
    const sqSize = rect.width / 8;
    const pos = toVisualCoords(r, c);
    // Never fall back to viewport (0,0): when coordinates are absent, start at rest (0,0 offset).
    const sx = typeof dropClientX === 'number' && Number.isFinite(dropClientX)
      ? dropClientX - (rect.left + (pos.vc + 0.5) * sqSize)
      : 0;
    const sy = typeof dropClientY === 'number' && Number.isFinite(dropClientY)
      ? dropClientY - (rect.top + (pos.vr + 0.5) * sqSize)
      : 0;
    const key = `${r},${c}`;
    state.hiddenSquares.add(key);
    renderBoard();

    const div = document.createElement('div');
    div.className = 'anim-piece moving';
    div.style.left = `${pos.vc * 12.5}%`;
    div.style.top = `${pos.vr * 12.5}%`;
    div.innerHTML = getPieceSVG(piece.type, piece.color);
    el.animLayer.appendChild(div);
    div.animate(
      [{ transform: `translate(${sx}px, ${sy}px) scale(1.06)` }, { transform: 'translate(0px, 0px) scale(1)' }],
      { duration: 170, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
    );
    setTimeout(() => {
      div.remove();
      state.hiddenSquares.delete(key);
      if (state.view === 'play') renderBoard();
    }, 185);
  }

  function playMoveSound(rec) {
    if (!rec) return;
    const st = engine.getStatus();
    if (st.over) {
      if (st.type === 'checkmate' && Sound.checkmate) Sound.checkmate();
      else Sound.gameOver();
    } else if (rec.wasCheck) {
      Sound.check();
    } else if (rec.move.promotion) {
      Sound.promote();
    } else if (rec.move.castle) {
      Sound.castle();
    } else if (rec.move.captured) {
      Sound.capture();
    } else {
      Sound.move();
    }
    // Subtle 3D floor pulse for key moments (respects reduced motion inside scene3d.js)
    if (arena3d && arena3d.spawnPulse) {
      if (st.type === 'checkmate') arena3d.spawnPulse(rec.move.toR, rec.move.toC, '#E6C98C', 780, 2.3);
      else if (rec.wasCheck) arena3d.spawnPulse(rec.move.toR, rec.move.toC, '#E05A5A', 560, 1.8);
      else if (rec.move.promotion) arena3d.spawnPulse(rec.move.toR, rec.move.toC, '#E6C98C', 620, 1.9);
      else if (rec.move.captured) arena3d.spawnPulse(rec.move.toR, rec.move.toC, '#D4AF6A', 460, 1.55);
    }
    if (Sound.resetClockTick) Sound.resetClockTick();
  }

  // ---------- MOVE EXECUTION & PUZZLE LOGIC ----------
  function executeMove(fromR, fromC, toR, toC, promotion = 'q', animOpts = {}) {
    if (state.gameOver || state.animating || state.pendingPromo) return false;
    const piece = engine.board[fromR]?.[fromC];
    if (!piece) return false;
    const isPromo = piece.type === 'p' && (toR === 0 || toR === 7);
    const promoChar = isPromo ? String(promotion || 'q').toLowerCase() : 'q';
    const base4 = `${FILES[fromC]}${RANKS[fromR]}${FILES[toC]}${RANKS[toR]}`;
    const uci = base4 + (isPromo ? promoChar : '');

    if (state.playKind === 'online') {
      if (!Online || !isHumanTurn()) return false;
      const sent = Online.sendMove(base4.slice(0, 2), base4.slice(2, 4), isPromo ? promoChar : undefined);
      if (!sent) {
        showToast('Reconnecting — move not sent yet');
        return false;
      }
      state.selected = null;
      state.legalMoves = [];
      renderBoard();
      return true;
    }

    // Puzzle / Daily / Rush validation
    if (isPuzzleKind()) {
      if (engine.turn !== state.humanColor) return false;
      const puz = state.activePuzzle;
      if (!puz) return false;
      const expected = puz.solution[state.puzzleStep];
      const snap = { historyLength: engine.history.length, puzzleStep: state.puzzleStep };

      const rec = engine.move(fromR, fromC, toR, toC, promoChar);
      let matches = !!rec && (uci === expected || (Array.isArray(puz.altSolutions) && puz.altSolutions.includes(uci)));

      // Accept any engine-verified checkmate in checkmate puzzles (e.g. alt mates in p4, Rook promo mate in p12).
      if (rec && !matches) {
        const stNow = engine.getStatus();
        const mateGoal = puz.category === 'Mate in 1' || puz.category === 'Mate in 2' || /checkmate|mate in/i.test(puz.goal || '');
        if (mateGoal && stNow.over && stNow.type === 'checkmate' && stNow.winner === state.humanColor) {
          matches = true;
        }
      }

      if (!rec || !matches) {
        if (rec) engine.undo();
        Sound.error();
        let sx = animOpts.dropClientX;
        let sy = animOpts.dropClientY;
        if (typeof sx !== 'number' || typeof sy !== 'number') {
          const rect = el.board.getBoundingClientRect();
          const tp = toVisualCoords(toR, toC);
          sx = rect.left + (tp.vc + 0.5) * (rect.width / 8);
          sy = rect.top + (tp.vr + 0.5) * (rect.height / 8);
        }
        state.selected = null;
        state.legalMoves = [];
        state.hintMove = null;
        renderAll();
        animateSnapBack(fromR, fromC, sx, sy);

        if (state.playKind === 'rush') {
          state.rushLives--;
          updateRushHud();
          if (state.rushLives <= 0) {
            finishRush('Out of lives');
          } else {
            showToast(`Wrong move — ${state.rushLives} ${state.rushLives === 1 ? 'life' : 'lives'} left`);
          }
        } else {
          showToast('Not quite — try another move');
        }
        renderActionStates();
        // Return true ("handled") so drag/tap callers do not trigger a duplicate snap-back.
        return true;
      }

      if (state.playKind !== 'rush') state.puzzleSnapshots.push(snap);
      state.selected = null;
      state.legalMoves = [];
      state.hintMove = null;
      state.puzzleStep++;
      const token = state.sessionId;
      playMoveSound(rec);
      renderAll();

      animateMove(rec, animOpts).then(() => {
        if (token !== state.sessionId || state.view !== 'play' || state.gameOver) return;
        renderAll();
        const stAfter = engine.getStatus();
        if (state.puzzleStep >= puz.solution.length || (stAfter.over && stAfter.type === 'checkmate' && stAfter.winner === state.humanColor)) {
          handlePuzzleSolved();
          return;
        }
        const replyUCI = puz.solution[state.puzzleStep];
        if (!replyUCI) {
          handlePuzzleSolved();
          return;
        }
        puzzleReplyTimer = setTimeout(() => {
          puzzleReplyTimer = null;
          if (token !== state.sessionId || state.view !== 'play' || state.gameOver || state.activePuzzle !== puz) return;
          const replyRec = engine.moveUCI(replyUCI);
          if (!replyRec) { renderAll(); return; }
          state.puzzleStep++;
          playMoveSound(replyRec);
          animateMove(replyRec).then(() => {
            if (token !== state.sessionId || state.view !== 'play') return;
            renderAll();
          });
        }, 260);
      });
      return true;
    }

    // Standard match / Ladder level
    const movedColor = engine.turn;
    const rec = engine.move(fromR, fromC, toR, toC, promoChar);
    if (!rec) return false;

    if (state.clockBaseMs > 0 && state.clockIncMs > 0) state.clocks[movedColor] += state.clockIncMs;
    state.selected = null;
    state.legalMoves = [];
    state.hintMove = null;
    state.endStatus = null;
    const token = state.sessionId;
    playMoveSound(rec);
    renderAll();

    const st = engine.getStatus();
    animateMove(rec, animOpts).then(() => {
      if (token !== state.sessionId || state.view !== 'play') return;
      renderAll();
      if (st.over) {
        handleMatchEnd(st);
        return;
      }
      if (state.mode === 'ai' && engine.turn !== state.humanColor && !state.gameOver) triggerAIMove();
    });
    return true;
  }

  function handlePuzzleSolved() {
    if (state.playKind !== 'rush' && state.gameOver) return;
    const puz = state.activePuzzle;
    if (!puz) return;
    Sound.success();

    if (state.playKind === 'rush') {
      state.rushScore++;
      updateRushHud();
      showToast('Solved — next puzzle');
      const token = state.sessionId;
      rushNextTimer = setTimeout(() => {
        rushNextTimer = null;
        if (token !== state.sessionId || state.view !== 'play' || state.playKind !== 'rush' || state.gameOver) return;
        loadNextRushPuzzle();
      }, 480);
      renderActionStates();
      return;
    }

    state.gameOver = true;
    state.selected = null;
    state.legalMoves = [];

    if (state.playKind === 'daily') {
      const fresh = Store.recordDailyComplete(100);
      Store.recordPuzzleSolved(puz.id, puz.xp);
      updateGlobalChips();
      renderAll();
      showResultModal({
        kicker: 'Daily Challenge',
        title: fresh ? 'Streak extended' : 'Daily complete',
        desc: fresh
          ? `You solved ${puz.title} and brought your daily streak to ${Store.data.daily.streak} ${Store.data.daily.streak === 1 ? 'day' : 'days'}.`
          : `You solved today’s puzzle, ${puz.title}, again.`,
        xpText: fresh ? `+${100 + puz.xp} XP` : `+${Math.round(puz.xp * 0.25)} XP`,
        stars: 3,
        statA: Store.data.daily.streak,
        statALbl: 'Day streak',
        statB: Store.data.solvedPuzzles.length,
        statBLbl: 'Solved',
        primaryLabel: 'Challenges',
        secondaryLabel: 'Home',
        onPrimary: () => navigate('challenges'),
        onSecondary: () => navigate('home'),
      });
      return;
    }

    const isNew = Store.recordPuzzleSolved(puz.id, puz.xp);
    updateGlobalChips();
    renderAll();
    const idx = Data.PUZZLES.findIndex((p) => p.id === puz.id);
    const nextPuz = Data.PUZZLES[idx + 1] || null;
    showResultModal({
      kicker: 'Puzzle solved',
      title: puz.title,
      desc: `${puz.category} — you found the winning sequence.`,
      xpText: isNew ? `+${puz.xp} XP` : `+${Math.round(puz.xp * 0.25)} XP`,
      stars: state.hintsUsed === 0 ? 3 : 2,
      statA: Math.ceil(engine.history.length / 2),
      statALbl: 'Moves',
      statB: Store.data.solvedPuzzles.length,
      statBLbl: 'Total solved',
      primaryLabel: nextPuz ? 'Next puzzle' : 'All puzzles',
      secondaryLabel: 'Challenges',
      onPrimary: () => (nextPuz ? startPuzzleMatch(nextPuz, 'puzzle') : navigate('challenges')),
      onSecondary: () => navigate('challenges'),
    });
  }

  function handleMatchEnd(st) {
    if (state.gameOver) return;
    state.gameOver = true;
    state.aiThinking = false;
    state.endStatus = st;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    stopClock();
    state.selected = null;
    state.legalMoves = [];
    renderAll();

    const moves = Math.ceil(engine.history.length / 2);
    const captures = engine.history.filter((h) => h.move.captured).length;
    const playerWon = state.mode === 'ai' ? st.winner === state.humanColor : st.winner !== null;
    const isDraw = st.winner === null;

    if (state.mode === 'ai') {
      Store.recordMatchResult(isDraw ? 'draw' : playerWon ? 'win' : 'loss', moves);
    }
    // Play distinct victory/defeat/draw cadence for non-checkmate ends
    if (st.type !== 'checkmate' && state.playKind !== 'level') {
      if (isDraw) Sound.gameOver();
      else if (state.playKind === 'online') {
        if (st.winner === state.humanColor && Sound.victory) Sound.victory();
        else if (Sound.defeat) Sound.defeat();
      } else if (state.mode === 'ai') {
        if (playerWon && Sound.victory) Sound.victory();
        else if (Sound.defeat) Sound.defeat();
      } else {
        Sound.victory ? Sound.victory() : Sound.gameOver();
      }
    }

    let stars = 0;
    let xpText = null;

    if (state.playKind === 'level' && state.activeLevel) {
      if (playerWon) {
        stars = 1;
        if (state.undosUsed === 0 && state.hintsUsed === 0) stars = 3;
        else if (state.hintsUsed <= 1 && state.undosUsed <= 1) stars = 2;
        Store.recordLevelWin(state.activeLevel.id, stars, state.activeLevel.xp);
        xpText = `+${state.activeLevel.xp} XP`;
        Sound.success();
      } else {
        Store.addXP(isDraw ? 25 : 10);
        xpText = isDraw ? '+25 XP' : '+10 XP';
      }
      updateGlobalChips();

      const nextLvl = Data.LADDER_LEVELS.find((l) => l.id === state.activeLevel.id + 1);
      const canNext = playerWon && nextLvl && Store.getTotalStars() >= nextLvl.starsNeeded;
      const levelTitle = playerWon
        ? `${state.activeLevel.name} complete`
        : isDraw
          ? 'Draw'
          : `${state.activeLevel.opponent} wins`;
      const levelDesc = playerWon
        ? `You defeated ${state.activeLevel.opponent} in ${moves} moves.`
        : isDraw
          ? st.reason || `The game ended in a draw after ${moves} moves.`
          : `You lost this one in ${moves} moves. Regroup and try again.`;

      showResultModal({
        kicker: playerWon ? 'Level cleared' : isDraw ? 'Draw' : 'Defeat',
        title: levelTitle,
        desc: levelDesc,
        stars,
        xpText,
        statA: moves,
        statALbl: 'Moves',
        statB: captures,
        statBLbl: 'Captures',
        primaryLabel: canNext ? 'Next level' : 'Play again',
        secondaryLabel: 'Levels',
        onPrimary: () => (canNext ? startLevelMatch(nextLvl) : startLevelMatch(state.activeLevel)),
        onSecondary: () => navigate('levels'),
      });
      return;
    }

    if (state.playKind === 'online') {
      showResultModal({
        kicker: isDraw ? 'Draw' : st.type === 'checkmate' ? 'Checkmate' : st.type === 'timeout' ? 'Time out' : 'Resignation',
        title: isDraw ? 'Draw' : `${st.winner === WHITE ? 'White' : 'Black'} wins`,
        desc: st.reason || `Online match completed in ${moves} moves.`,
        stars: 0,
        xpText: null,
        statA: moves,
        statALbl: 'Moves',
        statB: captures,
        statBLbl: 'Captures',
        primaryLabel: 'Rematch',
        secondaryLabel: 'Online Lobby',
        onPrimary: () => {
          if (Online) Online.requestRematch();
          showToast('Rematch requested — waiting for opponent');
        },
        onSecondary: () => {
          if (Online) Online.clearSession();
          navigate('online');
        },
      });
      return;
    }

    // Quick Play result (PvP matches do not alter AI stats or grant AI XP)
    if (playerWon && state.mode === 'ai') {
      Store.addXP(50);
      xpText = '+50 XP';
    }
    updateGlobalChips();

    const winnerColorName = st.winner === WHITE ? 'White' : 'Black';
    const winnerPhrase = state.mode === 'ai'
      ? (playerWon ? 'You win' : 'Icon AI wins')
      : `${winnerColorName} wins`;
    let kicker = 'Match complete';
    if (isDraw) kicker = 'Draw';
    else if (st.type === 'checkmate') kicker = 'Checkmate';
    else if (st.type === 'timeout') kicker = 'Time out';
    else if (st.type === 'resign') kicker = 'Resignation';

    let desc = '';
    if (isDraw) desc = st.reason ? `${st.reason}.` : `The game ended in a draw after ${moves} moves.`;
    else if (st.type === 'checkmate') desc = `${winnerPhrase} by checkmate in ${moves} ${moves === 1 ? 'move' : 'moves'}.`;
    else if (st.type === 'timeout') desc = `${winnerPhrase} on time after ${moves} ${moves === 1 ? 'move' : 'moves'}.`;
    else if (st.type === 'resign') desc = `${winnerPhrase} by resignation.`;
    else desc = `${winnerPhrase} in ${moves} moves.`;

    showResultModal({
      kicker,
      title: isDraw ? 'Draw' : state.mode === 'ai' ? (playerWon ? 'You win' : 'Icon AI wins') : `${winnerColorName} wins`,
      desc,
      stars: 0,
      xpText,
      statA: moves,
      statALbl: 'Moves',
      statB: captures,
      statBLbl: 'Captures',
      primaryLabel: 'Rematch',
      secondaryLabel: 'Home',
      onPrimary: () => restartCurrent(),
      onSecondary: () => navigate('home'),
    });
  }

  function showResultModal(cfg) {
    el.gameoverKicker.textContent = cfg.kicker;
    el.gameoverTitle.textContent = cfg.title;
    el.gameoverDesc.textContent = cfg.desc;

    if (cfg.stars > 0) {
      el.gameoverStars.classList.remove('hidden');
      el.gameoverStars.innerHTML = [1, 2, 3].map((n) => `<span class="${n <= cfg.stars ? 'on' : ''}">★</span>`).join('');
    } else {
      el.gameoverStars.classList.add('hidden');
    }

    if (cfg.xpText) {
      el.gameoverXpPill.textContent = cfg.xpText;
      el.gameoverXpPill.classList.remove('hidden');
    } else {
      el.gameoverXpPill.classList.add('hidden');
    }

    el.statMoves.textContent = cfg.statA;
    el.statMovesLbl.textContent = cfg.statALbl;
    el.statCaptures.textContent = cfg.statB;
    el.statCapturesLbl.textContent = cfg.statBLbl;

    el.btnModalPrimary.textContent = cfg.primaryLabel;
    el.btnModalSecondary.textContent = cfg.secondaryLabel;
    el.btnModalPrimary.onclick = () => {
      el.gameoverModal.classList.add('hidden');
      cfg.onPrimary();
    };
    el.btnModalSecondary.onclick = () => {
      el.gameoverModal.classList.add('hidden');
      cfg.onSecondary();
    };
    el.gameoverModal.classList.remove('hidden');
  }

  function openPromotionPicker(fromR, fromC, toR, toC, animOpts = {}) {
    state.pendingPromo = { fromR, fromC, toR, toC, animOpts };
    el.promoChoices.innerHTML = ['q', 'r', 'b', 'n']
      .map((t) => `<button type="button" class="promo-btn" data-piece="${t}" aria-label="Promote to ${PROMO_NAMES[t]}" title="${PROMO_NAMES[t]}">${getPieceSVG(t, engine.turn)}</button>`)
      .join('');
    el.promoModal.classList.remove('hidden');
  }

  function closePromotionPicker() {
    state.pendingPromo = null;
    el.promoModal.classList.add('hidden');
    if (state.view === 'play') renderBoard();
  }

  el.promoModal.addEventListener('click', (e) => {
    if (e.target === el.promoModal) closePromotionPicker();
  });

  el.promoChoices.addEventListener('click', (e) => {
    const btn = e.target.closest('.promo-btn');
    if (!btn || !state.pendingPromo) return;
    const { fromR, fromC, toR, toC, animOpts } = state.pendingPromo;
    state.pendingPromo = null;
    el.promoModal.classList.add('hidden');
    executeMove(fromR, fromC, toR, toC, btn.dataset.piece, animOpts || {});
  });

  function tryAttemptMove(fromR, fromC, toR, toC, animOpts = {}) {
    const matching = state.legalMoves.filter((m) => m.fromR === fromR && m.fromC === fromC && m.toR === toR && m.toC === toC);
    if (matching.length === 0) return false;
    if (matching.some((m) => m.promotion)) {
      if (Store.data.settings.autoPromote) {
        return executeMove(fromR, fromC, toR, toC, 'q', animOpts);
      }
      openPromotionPicker(fromR, fromC, toR, toC, animOpts);
      return true;
    }
    return executeMove(fromR, fromC, toR, toC, 'q', animOpts);
  }

  function triggerAIMove() {
    if (state.gameOver || state.view !== 'play' || state.mode !== 'ai' || isPuzzleKind()) return;
    state.aiThinking = true;
    renderStatus();
    renderPlayerBars();
    renderActionStates();
    const token = state.sessionId;
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (token !== state.sessionId || state.view !== 'play' || state.gameOver || state.mode !== 'ai' || isPuzzleKind()) {
        if (token === state.sessionId && state.view === 'play') {
          state.aiThinking = false;
          renderAll();
        }
        return;
      }
      const best = engine.getBestMove(state.difficulty, state.aiOpts);
      if (token !== state.sessionId || state.gameOver || state.view !== 'play') return;
      state.aiThinking = false;
      if (best) executeMove(best.fromR, best.fromC, best.toR, best.toC, best.promotion || 'q');
      else renderAll();
    }, 280);
  }

  // ---------- BOARD POINTER INPUT ----------
  function getSquareFromPoint(clientX, clientY) {
    const rect = el.board.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    const vc = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const vr = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    return { r: state.flipped ? 7 - vr : vr, c: state.flipped ? 7 - vc : vc };
  }

  el.board.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (!isHumanTurn() || state.pendingPromo) return;
    Sound.ensure();
    const sq = getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    if (state.selected && tryAttemptMove(state.selected.r, state.selected.c, sq.r, sq.c)) return;

    const piece = engine.board[sq.r][sq.c];
    if (piece && piece.color === engine.turn) {
      state.selected = sq;
      state.legalMoves = engine.getLegalMovesFrom(sq.r, sq.c);
      state.dragging = { r: sq.r, c: sq.c, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false };
      try { el.board.setPointerCapture(e.pointerId); } catch (_) {}
      renderBoard();
      renderActionStates();
    } else {
      state.selected = null;
      state.legalMoves = [];
      renderBoard();
      renderActionStates();
    }
  });

  el.board.addEventListener('pointermove', (e) => {
    if (!state.dragging || state.dragging.pointerId !== e.pointerId) return;
    if (!state.dragging.moved && Math.hypot(e.clientX - state.dragging.startX, e.clientY - state.dragging.startY) > 6) {
      state.dragging.moved = true;
      const p = engine.board[state.dragging.r][state.dragging.c];
      if (p) {
        el.dragGhost.innerHTML = getPieceSVG(p.type, p.color);
        el.dragGhost.classList.remove('hidden');
        renderBoard();
      }
    }
    if (state.dragging.moved) {
      el.dragGhost.style.left = `${e.clientX}px`;
      el.dragGhost.style.top = `${e.clientY}px`;
    }
  });

  const finishDrag = (e) => {
    if (!state.dragging || state.dragging.pointerId !== e.pointerId) return;
    const drag = state.dragging;
    state.dragging = null;
    el.dragGhost.classList.add('hidden');
    try { el.board.releasePointerCapture(e.pointerId); } catch (_) {}
    if (drag.moved) {
      const target = getSquareFromPoint(e.clientX, e.clientY);
      if (target && (target.r !== drag.r || target.c !== drag.c)) {
        if (tryAttemptMove(drag.r, drag.c, target.r, target.c, { fromDrop: true, dropClientX: e.clientX, dropClientY: e.clientY })) return;
      }
      // Dropped on an illegal chess target or off-board: return piece cleanly from drop point.
      state.selected = null;
      state.legalMoves = [];
      animateSnapBack(drag.r, drag.c, e.clientX, e.clientY);
    } else {
      renderActionStates();
    }
  };
  el.board.addEventListener('pointerup', finishDrag);
  el.board.addEventListener('pointercancel', finishDrag);

  // ---------- NAVIGATION & BUTTON WIRING ----------
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-nav]');
    if (!btn) return;
    const target = btn.dataset.nav;
    Sound.click();
    if (target === state.view) return;
    if (state.view === 'play') {
      guardLeavePlay(() => navigate(target));
    } else {
      navigate(target);
    }
  });

  document.addEventListener('keydown', (e) => {
    // Keyboard activation for non-button elements with data-nav (e.g. rank strip)
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches('[data-nav][role="button"]')) {
      e.preventDefault();
      e.target.click();
      return;
    }
    if (e.key === 'Escape') {
      if (!el.confirmModal.classList.contains('hidden')) {
        el.confirmModal.classList.add('hidden');
      } else if (!el.resetModal.classList.contains('hidden')) {
        el.resetModal.classList.add('hidden');
      } else if (!el.promoModal.classList.contains('hidden')) {
        closePromotionPicker();
      } else if (state.view === 'play' && !el.gameoverModal.classList.contains('hidden')) {
        // Keep result modal explicit via its action buttons
      } else if (state.view === 'play' && !(e.target && e.target.tagName === 'SELECT')) {
        guardLeavePlay(() => navigate(state.returnView || 'home'));
      }
    }
  });

  // Home actions
  el.homePlayBtn.addEventListener('click', () => {
    Sound.click();
    if (state.homeMode === 'online') {
      if (el.onlineClock && el.homeClock) {
        const val = el.homeClock.value;
        if ([...el.onlineClock.options].some((o) => o.value === val)) el.onlineClock.value = val;
      }
      navigate('online');
    } else if (state.homeMode === 'pvp') {
      startQuickPlay({ mode: 'pvp', clock: el.homeClock.value });
    } else {
      startQuickPlay({
        mode: 'ai',
        difficulty: el.homeDifficulty.value,
        side: el.homeSide.value,
        clock: el.homeClock.value,
      });
    }
  });

  const launchHomePvp = () => {
    Sound.click();
    setHomeMode('pvp');
    startQuickPlay({ mode: 'pvp', clock: el.homeClock.value });
  };
  el.homePvpLink.addEventListener('click', launchHomePvp);
  el.homeRowPvp.addEventListener('click', launchHomePvp);

  const launchDaily = () => {
    Sound.click();
    startPuzzleMatch(getDailyPuzzle(), 'daily');
  };
  el.homePreviewBoard.addEventListener('click', launchDaily);
  el.homeDailyBtn.addEventListener('click', launchDaily);
  el.homeRowDaily.addEventListener('click', launchDaily);

  el.homeRowRush.addEventListener('click', () => {
    Sound.click();
    startRushMode();
  });

  // Play header actions
  el.btnBackFromPlay.addEventListener('click', () => {
    Sound.click();
    guardLeavePlay(() => navigate(state.returnView || 'home'));
  });

  el.btnFlip.addEventListener('click', () => {
    if (state.animating) return;
    Sound.click();
    state.flipped = !state.flipped;
    renderAll();
  });

  el.btnNewMatch.addEventListener('click', () => {
    Sound.click();
    if (shouldConfirmRestart()) {
      requestConfirm({
        title: state.playKind === 'rush' ? 'Restart Puzzle Rush?' : 'Restart this game?',
        desc: state.playKind === 'rush'
          ? 'Your current score and streak in this run will be lost.'
          : 'The board will reset to the starting position and current match progress will be lost.',
        confirmLabel: 'Restart',
        onConfirm: () => restartCurrent(),
      });
    } else {
      restartCurrent();
    }
  });

  // Quick Setup: draft-only selects, explicit "Start new game" button
  [el.selectMode, el.selectDifficulty, el.selectSide, el.selectClock].forEach((sel) => {
    sel.addEventListener('change', () => {
      syncQuickSetupRows();
      updateQuickSetupNote();
      Sound.click();
    });
  });

  el.btnApplySetup.addEventListener('click', () => {
    Sound.click();
    if (state.playKind !== 'quick') return;
    const applyNow = () => {
      startQuickPlay({
        mode: el.selectMode.value,
        difficulty: el.selectDifficulty.value,
        side: el.selectSide.value,
        clock: el.selectClock.value,
      });
    };
    if (shouldConfirmRestart()) {
      requestConfirm({
        title: 'Start a new game?',
        desc: 'Your current match is in progress. Starting a new game will discard this position.',
        confirmLabel: 'Start new game',
        onConfirm: applyNow,
      });
    } else {
      applyNow();
    }
  });

  el.btnUndo.addEventListener('click', () => {
    if (!Store.data.settings.allowUndo || state.playKind === 'rush' || state.aiThinking || state.animating) return;

    if (isPuzzleKind()) {
      if (state.puzzleSnapshots.length === 0) return;
      clearSessionTimers();
      state.pendingPromo = null;
      el.promoModal.classList.add('hidden');
      const snap = state.puzzleSnapshots.pop();
      while (engine.history.length > snap.historyLength) engine.undo();
      state.puzzleStep = snap.puzzleStep;
      state.undosUsed++;
      state.selected = null;
      state.legalMoves = [];
      state.hintMove = null;
      state.gameOver = false;
      Sound.click();
      renderAll();
      showToast('Move taken back');
      return;
    }

    if (engine.history.length === 0) return;
    clearSessionTimers();
    state.undosUsed++;
    state.gameOver = false;
    state.endStatus = null;
    state.selected = null;
    state.legalMoves = [];
    state.hintMove = null;
    engine.undo();
    if (state.mode === 'ai' && engine.turn !== state.humanColor && engine.history.length > 0) {
      engine.undo();
    }
    Sound.click();
    renderAll();
    startClock();
    if (state.mode === 'ai' && engine.turn !== state.humanColor && !state.gameOver) {
      triggerAIMove();
    }
  });

  el.btnHint.addEventListener('click', () => {
    if (!Store.data.settings.allowHints || !isHumanTurn()) return;
    state.hintsUsed++;
    Sound.click();
    if (isPuzzleKind() && state.activePuzzle) {
      const uci = state.activePuzzle.solution[state.puzzleStep];
      if (!uci) return;
      state.hintMove = {
        fromC: FILES.indexOf(uci[0]),
        fromR: RANKS.indexOf(uci[1]),
        toC: FILES.indexOf(uci[2]),
        toR: RANKS.indexOf(uci[3]),
      };
      renderHintArrow();
      showToast(state.activePuzzle.hint || 'Try the highlighted move');
      renderActionStates();
      return;
    }
    const hint = engine.getBestMove('tactical');
    if (hint) {
      state.hintMove = hint;
      renderHintArrow();
      showToast(`Suggested move: ${FILES[hint.fromC]}${RANKS[hint.fromR]} → ${FILES[hint.toC]}${RANKS[hint.toR]}`);
    }
  });

  el.btnResign.addEventListener('click', () => {
    if (state.gameOver || isPuzzleKind() || (state.playKind !== 'online' && engine.history.length === 0)) return;
    Sound.click();
    requestConfirm({
      title: 'Resign this game?',
      desc: 'Your opponent will be credited with the win.',
      confirmLabel: 'Resign',
      danger: true,
      onConfirm: () => {
        if (state.playKind === 'online') {
          if (Online) Online.resign();
          return;
        }
        Sound.gameOver();
        handleMatchEnd({
          over: true,
          type: 'resign',
          winner: engine.turn === WHITE ? BLACK : WHITE,
          reason: 'Resignation',
        });
      },
    });
  });

  el.btnCopyPgn.addEventListener('click', () => {
    const whiteName = state.mode === 'pvp' ? 'White' : 'Player';
    const blackName = state.activeLevel
      ? state.activeLevel.opponent
      : state.mode === 'ai'
        ? `Icon AI (${DIFF_LABELS[state.difficulty] || 'Tactical'})`
        : 'Black';
    const pgn = engine.getPGN(whiteName, blackName);

    const fallbackCopy = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = pgn;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        showToast(ok ? 'PGN copied' : 'Clipboard unavailable — PGN could not be copied');
      } catch (_) {
        showToast('Clipboard unavailable — PGN could not be copied');
      }
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(pgn).then(
        () => showToast('PGN copied'),
        () => fallbackCopy()
      );
    } else {
      fallbackCopy();
    }
  });

  // ---------- ONLINE MULTIPLAYER (Stage 1 Private Rooms) ----------
  let onlinePlayers = null;
  let onlineDrawOffer = null;
  let onlineClaimableDraw = null;

  function renderOnlineView() {
    if (!Online) return;
    if (el.onlineName && !el.onlineName.value) el.onlineName.value = Store.data.settings.playerName || '';
    if (el.onlineServerUrl) el.onlineServerUrl.value = Online.getServerUrl();
    const url = Online.getServerUrl();
    if (el.onlineServerBadge) {
      el.onlineServerBadge.textContent = url ? 'Server configured' : 'Direct P2P Ready';
    }
    const sess = Online.getSession();
    const waiting = !!(sess && sess.roomCode);
    if (el.onlineLobby) el.onlineLobby.classList.toggle('hidden', waiting);
    if (el.onlineWaiting) el.onlineWaiting.classList.toggle('hidden', !waiting);
    if (waiting && el.onlineRoomCode) {
      el.onlineRoomCode.textContent = formatRoomCode(sess.roomCode);
      const modeLabel = sess.transport === 'ws' ? 'Authoritative FIDE Clock' : 'Direct P2P · FIDE Rules';
      el.onlineRoomMeta.textContent = `${sess.timeControl === '0' ? 'Untimed' : sess.timeControl} · ${modeLabel}`;
      el.onlineSeat1.textContent = `${sess.displayName || 'You'} · Ready`;
      el.onlineSeat1Sub.textContent = sess.color === BLACK ? 'Black' : 'White';
    }
  }

  function updateConnBanner(connState) {
    if (!el.onlineConnDot || !el.onlineConnText) return;
    el.onlineConnDot.className = 'online-dot';
    if (connState === 'connected') el.onlineConnText.textContent = 'Connected';
    else if (connState === 'connecting') {
      el.onlineConnDot.classList.add('reconnecting');
      el.onlineConnText.textContent = 'Connecting…';
    } else if (connState === 'reconnecting') {
      el.onlineConnDot.classList.add('reconnecting');
      el.onlineConnText.textContent = 'Reconnecting…';
    } else {
      el.onlineConnDot.classList.add('offline');
      el.onlineConnText.textContent = 'Opponent disconnected';
    }
  }

  function enterOnlineMatchFromSnapshot(msg) {
    stopClock();
    stopRushTimer();
    clearSessionTimers();
    state.playKind = 'online';
    state.returnView = 'online';
    state.mode = 'pvp';
    state.humanColor = msg.yourColor === BLACK ? BLACK : WHITE;
    state.flipped = state.humanColor === BLACK;
    state.selected = null;
    state.legalMoves = [];
    state.hintMove = null;
    state.aiThinking = false;
    state.gameOver = msg.phase === 'over';
    state.endStatus = msg.endStatus || null;
    onlinePlayers = msg.players;
    onlineDrawOffer = msg.drawOffer || null;
    onlineClaimableDraw = msg.claimableDraw || null;

    engine.reset();
    for (const u of msg.uciMoves || []) engine.moveUCI(u);

    const tc = msg.clocks || { w: 0, b: 0, baseMs: 0, incMs: 0 };
    state.clockBaseMs = tc.baseMs || 0;
    state.clockIncMs = tc.incMs || 0;
    state.clocks = { w: tc.w || 0, b: tc.b || 0 };

    el.challengeHud.classList.add('hidden');
    el.quickSetupCard.classList.add('hidden');
    el.btnNewMatch.classList.add('hidden');
    el.btnResign.classList.remove('hidden');
    el.playModeBadge.textContent = 'Online match';
    el.playTitle.textContent = formatRoomCode(msg.roomCode);
    if (el.onlineRoomPill) el.onlineRoomPill.textContent = formatRoomCode(msg.roomCode);

    navigate('play');
    renderAll();
    if (!state.gameOver && state.clockBaseMs > 0) startClock();
    if (msg.phase === 'over' && msg.endStatus) handleMatchEnd(msg.endStatus);
  }

  function handleOnlineEvent(msg) {
    if (msg.type === 'conn') {
      updateConnBanner(msg.state);
      return;
    }
    if (msg.type === 'snapshot') {
      if (msg.phase === 'waiting') {
        if (el.onlineLobby) el.onlineLobby.classList.add('hidden');
        if (el.onlineWaiting) el.onlineWaiting.classList.remove('hidden');
        if (el.onlineRoomCode) el.onlineRoomCode.textContent = formatRoomCode(msg.roomCode);
        el.onlineSeat1.textContent = `${msg.players?.[msg.yourColor]?.name || 'You'} · Ready`;
        el.onlineSeat1Sub.textContent = msg.yourColor === BLACK ? 'Black' : 'White';
        el.onlineSeat2.textContent = 'Waiting…';
        el.onlineSeat2Sub.textContent = msg.yourColor === BLACK ? 'White' : 'Black';
        return;
      }
      enterOnlineMatchFromSnapshot(msg);
      return;
    }
    if (msg.type === 'move_applied' && state.playKind === 'online') {
      const rec = engine.moveUCI(msg.uci);
      if (msg.clocks) {
        state.clocks.w = msg.clocks.w;
        state.clocks.b = msg.clocks.b;
        state.lastTickTs = performance.now();
      }
      onlineDrawOffer = null;
      onlineClaimableDraw = msg.claimableDraw || null;
      if (rec) playMoveSound(rec);
      renderAll();
      if (msg.endStatus) handleMatchEnd(msg.endStatus);
      return;
    }
    if (msg.type === 'opponent_status' && state.playKind === 'online' && onlinePlayers) {
      const prevConn = onlinePlayers[msg.color]?.connected;
      onlinePlayers[msg.color] = { name: msg.name, connected: msg.connected };
      renderPlayerBars();
      if (msg.color !== state.humanColor) {
        if (msg.connected && prevConn === false && Sound.opponentReconnect) Sound.opponentReconnect();
        else if (msg.connected && prevConn === undefined && Sound.opponentJoin) Sound.opponentJoin();
        else if (!msg.connected && prevConn !== false && Sound.opponentDisconnect) Sound.opponentDisconnect();
      }
      showToast(msg.connected ? `${msg.name} connected` : `${msg.name} disconnected — waiting to reconnect`);
      return;
    }
    if (msg.type === 'draw_offered' && state.playKind === 'online') {
      onlineDrawOffer = msg.by;
      renderActionStates();
      if (msg.by !== state.humanColor) {
        if (Sound.drawOffer) Sound.drawOffer();
        showToast('Opponent offered a draw');
      } else showToast('Draw offer sent');
      return;
    }
    if (msg.type === 'draw_declined' && state.playKind === 'online') {
      onlineDrawOffer = null;
      renderActionStates();
      showToast('Draw offer declined');
      return;
    }
    if (msg.type === 'game_over' && state.playKind === 'online') {
      if (msg.clocks) { state.clocks.w = msg.clocks.w; state.clocks.b = msg.clocks.b; }
      onlineDrawOffer = null;
      handleMatchEnd(msg.endStatus);
      return;
    }
    if (msg.type === 'rematch_status' && state.playKind === 'online') {
      showToast('Rematch vote recorded');
      return;
    }
    if (msg.type === 'rematch_started') {
      showToast(`Rematch #${msg.gameNumber} starting — colors swapped`);
      return;
    }
    if (msg.type === 'error') {
      showToast(`Online error: ${msg.code}`);
      if (Online && msg.code === 'DUPLICATE_SEQ') Online._send({ type: 'reconnect' });
    }
  }

  function showOnlineError(err) {
    if (err && err.code === 'NO_SERVER_URL') {
      showToast('Enter your Cloudflare Worker URL or leave blank for Direct P2P');
    } else if (err && err.code === 'ROOM_FULL') {
      showToast('Room is already full');
    } else if (err && err.code === 'ROOM_NOT_FOUND') {
      showToast('Room not found — check the 6-character code');
    } else if (err && err.code === 'INVALID_CODE') {
      showToast('Enter a valid 6-character room code');
    } else if (err && err.code === 'PEERJS_MISSING') {
      showToast('WebRTC library failed to load — refresh the page');
    } else {
      showToast(`Online error: ${err?.code || 'connection failed'}`);
    }
  }

  if (el.btnOnlineSaveUrl) {
    el.btnOnlineSaveUrl.addEventListener('click', () => {
      Sound.click();
      const saved = Online.setServerUrl(el.onlineServerUrl.value);
      el.onlineServerUrl.value = saved;
      renderOnlineView();
      showToast(saved ? 'Server URL saved' : 'Server URL cleared');
    });
  }
  if (el.btnOnlineCreate) {
    el.btnOnlineCreate.addEventListener('click', async () => {
      Sound.click();
      if (el.onlineServerUrl && el.onlineServerUrl.value.trim()) Online.setServerUrl(el.onlineServerUrl.value);
      const name = (el.onlineName.value || '').trim() || 'Player';
      Store.data.settings.playerName = name;
      Store.save();
      el.btnOnlineCreate.disabled = true;
      const origLabel = el.btnOnlineCreate.textContent;
      el.btnOnlineCreate.textContent = 'Creating room…';
      try {
        await Online.createRoom({
          displayName: name,
          colorPref: el.onlineColor.value,
          timeControl: el.onlineClock.value,
        });
        renderOnlineView();
        Online.connect(handleOnlineEvent);
      } catch (err) {
        showOnlineError(err);
      } finally {
        el.btnOnlineCreate.disabled = false;
        el.btnOnlineCreate.textContent = origLabel;
      }
    });
  }
  if (el.btnOnlineJoin) {
    el.btnOnlineJoin.addEventListener('click', async () => {
      Sound.click();
      if (el.onlineServerUrl && el.onlineServerUrl.value.trim()) Online.setServerUrl(el.onlineServerUrl.value);
      const name = (el.onlineName.value || '').trim() || 'Player';
      Store.data.settings.playerName = name;
      Store.save();
      el.btnOnlineJoin.disabled = true;
      const origLabel = el.btnOnlineJoin.textContent;
      el.btnOnlineJoin.textContent = 'Joining…';
      try {
        await Online.joinRoom({ roomCode: el.onlineJoinCode.value, displayName: name });
        Online.connect(handleOnlineEvent);
      } catch (err) {
        showOnlineError(err);
      } finally {
        el.btnOnlineJoin.disabled = false;
        el.btnOnlineJoin.textContent = origLabel;
      }
    });
  }
  if (el.btnOnlineCopyLink) {
    el.btnOnlineCopyLink.addEventListener('click', () => {
      const sess = Online.getSession();
      if (!sess) return;
      const url = Online.buildInviteUrl(sess.roomCode);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => showToast('Invite link copied'), () => showToast(url));
      } else showToast(url);
    });
  }
  if (el.btnOnlineCopyCode) {
    el.btnOnlineCopyCode.addEventListener('click', () => {
      const sess = Online.getSession();
      if (!sess) return;
      const code = formatRoomCode(sess.roomCode);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(() => showToast(`Copied ${code}`), () => showToast(code));
      } else showToast(code);
    });
  }
  if (el.btnOnlineCancel) {
    el.btnOnlineCancel.addEventListener('click', () => {
      Sound.click();
      Online.clearSession();
      renderOnlineView();
    });
  }
  if (el.btnOfferDraw) {
    el.btnOfferDraw.addEventListener('click', () => { Sound.click(); if (Online) Online.offerDraw(); });
  }
  if (el.btnClaimDraw) {
    el.btnClaimDraw.addEventListener('click', () => { Sound.click(); if (Online) Online.claimDraw(); });
  }
  if (el.btnOnlineDrawAccept) {
    el.btnOnlineDrawAccept.addEventListener('click', () => { Sound.click(); if (Online) Online.respondDraw(true); });
  }
  if (el.btnOnlineDrawDecline) {
    el.btnOnlineDrawDecline.addEventListener('click', () => { Sound.click(); if (Online) Online.respondDraw(false); });
  }

  // ---------- BOOT ----------
  applySettings();
  syncQuickSetupRows();
  setHomeMode('ai');
  // Play original 1.1s ICON Studios Sonic Logo once on first user gesture
  const playLogoOnce = () => {
    if (Sound.sonicLogo) Sound.sonicLogo(true);
    document.removeEventListener('pointerdown', playLogoOnce);
    document.removeEventListener('keydown', playLogoOnce);
  };
  document.addEventListener('pointerdown', playLogoOnce, { once: true });
  document.addEventListener('keydown', playLogoOnce, { once: true });
  const inviteParam = new URLSearchParams(window.location.search).get('room');
  if (inviteParam) {
    if (el.onlineJoinCode) el.onlineJoinCode.value = formatRoomCode(rawRoomCode(inviteParam));
    navigate('online');
  } else {
    navigate('home');
  }
})();
