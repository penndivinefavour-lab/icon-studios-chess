/* ============================================================
   ICON STUDIOS CHESS — Persistent Store (localStorage)
   Saves XP, level stars, puzzle progress, daily streak,
   rush high score, stats, unlocked themes, and settings.
   ============================================================ */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'icon_studios_chess_v2';

  function defaultState() {
    return {
      xp: 0,
      levelStars: {},         // { [levelId]: 1..3 }
      solvedPuzzles: [],      // ['p1', 'p2', ...]
      daily: {
        lastDate: null,       // 'YYYY-MM-DD'
        streak: 0,
        bestStreak: 0,
      },
      rushBest: 0,
      stats: {
        gamesPlayed: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        puzzlesSolved: 0,
        fastestMateMoves: null,
        winStreak: 0,
        bestWinStreak: 0,
      },
      settings: {
        boardTheme: 'violet',
        showCoords: true,
        showDots: true,
        highlightLast: true,
        animSpeed: 'smooth',    // 'fast' | 'smooth' | 'cinematic'
        soundEnabled: true,
        soundVolume: 0.75,
        autoPromote: false,
        allowUndo: true,
        allowHints: true,
        defaultClock: '0',
        qualityMode: 'cinematic',  // 'cinematic' | 'balanced' | 'perf'
        cameraPreset: 'broadcast', // 'broadcast' | 'showcase' | 'overhead'
        playerName: 'Player',
      },
    };
  }

  function mergeDeep(base, saved) {
    const out = { ...base };
    for (const k of Object.keys(base)) {
      if (saved && typeof saved[k] === 'object' && saved[k] !== null && !Array.isArray(saved[k]) && typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k]) && Object.keys(base[k]).length > 0) {
        out[k] = mergeDeep(base[k], saved[k]);
      } else if (saved && saved[k] !== undefined) {
        out[k] = saved[k];
      }
    }
    return out;
  }

  class IconStore {
    constructor() {
      this.data = this.load();
    }

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return defaultState();
        return mergeDeep(defaultState(), JSON.parse(raw));
      } catch (_) {
        return defaultState();
      }
    }

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      } catch (_) {}
    }

    resetAll() {
      this.data = defaultState();
      this.save();
    }

    getTotalStars() {
      return Object.values(this.data.levelStars).reduce((a, b) => a + (b || 0), 0);
    }

    addXP(amount) {
      this.data.xp += Math.max(0, amount);
      this.save();
    }

    recordLevelWin(levelId, stars, xpReward) {
      const prev = this.data.levelStars[levelId] || 0;
      if (stars > prev) {
        this.data.levelStars[levelId] = stars;
      }
      this.data.xp += xpReward;
      this.save();
    }

    recordPuzzleSolved(puzzleId, xpReward) {
      const isNew = !this.data.solvedPuzzles.includes(puzzleId);
      if (isNew) {
        this.data.solvedPuzzles.push(puzzleId);
        this.data.xp += xpReward;
      } else {
        this.data.xp += Math.round(xpReward * 0.25);
      }
      this.data.stats.puzzlesSolved++;
      this.save();
      return isNew;
    }

    todayStr() {
      return new Date().toISOString().slice(0, 10);
    }

    isDailyCompletedToday() {
      return this.data.daily.lastDate === this.todayStr();
    }

    recordDailyComplete(xpReward = 100) {
      const today = this.todayStr();
      if (this.data.daily.lastDate === today) return false;

      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      if (this.data.daily.lastDate === yesterday) {
        this.data.daily.streak += 1;
      } else {
        this.data.daily.streak = 1;
      }
      this.data.daily.lastDate = today;
      if (this.data.daily.streak > this.data.daily.bestStreak) {
        this.data.daily.bestStreak = this.data.daily.streak;
      }
      this.data.xp += xpReward;
      this.save();
      return true;
    }

    recordRushScore(score) {
      const isRecord = score > this.data.rushBest;
      if (isRecord) this.data.rushBest = score;
      this.data.xp += score * 15;
      this.save();
      return isRecord;
    }

    recordMatchResult(result, movesCount) {
      this.data.stats.gamesPlayed++;
      if (result === 'win') {
        this.data.stats.wins++;
        this.data.stats.winStreak++;
        if (this.data.stats.winStreak > this.data.stats.bestWinStreak) {
          this.data.stats.bestWinStreak = this.data.stats.winStreak;
        }
        if (
          this.data.stats.fastestMateMoves === null ||
          movesCount < this.data.stats.fastestMateMoves
        ) {
          this.data.stats.fastestMateMoves = movesCount;
        }
      } else if (result === 'loss') {
        this.data.stats.losses++;
        this.data.stats.winStreak = 0;
      } else {
        this.data.stats.draws++;
      }
      this.save();
    }
  }

  global.IconStore = new IconStore();
})(window);
