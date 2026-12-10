/* Almacenamiento local: perfil y progreso, en JavaScript puro.
   Mismas claves y misma semántica que storage.ts. */
(function (global) {
  'use strict';

  var PROFILE_KEY = 'gambito.profile.v1';
  var PROGRESS_KEY = 'gambito.progress.v1';

  /* Datos por cuenta: si el módulo de cuentas está cargado, las claves
     pasan a ser gambito.profile.<userId> / gambito.progress.<userId>.
     Las claves v1 se conservan como respaldo (migración en accounts.js). */
  function currentUserId() {
    try {
      if (global.Gambito && global.Gambito.accounts) {
        return global.Gambito.accounts.currentUser().id;
      }
    } catch (e) {}
    return null;
  }
  function profileKeyFor() {
    var uid = currentUserId();
    return uid ? 'gambito.profile.' + uid : PROFILE_KEY;
  }
  function progressKeyFor() {
    var uid = currentUserId();
    return uid ? 'gambito.progress.' + uid : PROGRESS_KEY;
  }

  var emptyProgress = {
    tacticsSolved: [],
    tacticsFailed: [],
    lessonsDone: [],
    cloneGames: 0,
    cloneWins: 0,
    cloneDraws: 0,
    cloneLosses: 0,
    streak: 0,
    bestStreak: 0
  };

  function cloneEmpty() {
    return {
      tacticsSolved: [], tacticsFailed: [], lessonsDone: [],
      cloneGames: 0, cloneWins: 0, cloneDraws: 0, cloneLosses: 0,
      streak: 0, bestStreak: 0
    };
  }

  /* Un perfil corrupto en localStorage (otra versión, edición manual,
     JSON truncado) no debe tumbar la app con un TypeError al pintar:
     si no tiene la forma mínima esperada, se trata como «sin perfil». */
  function isValidProfile(p) {
    return !!p && typeof p === 'object' &&
      typeof p.displayName === 'string' && p.displayName.length > 0 &&
      !!p.scores && typeof p.scores === 'object' &&
      typeof p.scores.aggression === 'number' &&
      Array.isArray(p.quirks) && Array.isArray(p.openings);
  }
  function loadProfile() {
    try {
      var raw = localStorage.getItem(profileKeyFor());
      if (!raw && currentUserId()) raw = localStorage.getItem(PROFILE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return isValidProfile(parsed) ? parsed : null;
    } catch (e) { return null; }
  }

  function saveProfile(profile) {
    try { localStorage.setItem(profileKeyFor(), JSON.stringify(profile)); }
    catch (e) { /* cuota llena o almacenamiento bloqueado: no rompas la app */ }
  }

  function clearProfile() {
    try { localStorage.removeItem(profileKeyFor()); } catch (e) {}
  }

  function loadProgress() {
    try {
      var raw = localStorage.getItem(progressKeyFor());
      if (!raw && currentUserId()) raw = localStorage.getItem(PROGRESS_KEY);
      if (!raw) return cloneEmpty();
      var defaults = cloneEmpty();
      var parsed = JSON.parse(raw);
      for (var k in defaults) {
        if (Object.prototype.hasOwnProperty.call(parsed, k)) defaults[k] = parsed[k];
      }
      return defaults;
    } catch (e) { return cloneEmpty(); }
  }

  function saveProgress(p) {
    try { localStorage.setItem(progressKeyFor(), JSON.stringify(p)); } catch (e) {}
  }

  function recordTactic(id, solved) {
    var p = loadProgress();
    p.tacticsSolved = p.tacticsSolved.filter(function (x) { return x !== id; });
    p.tacticsFailed = p.tacticsFailed.filter(function (x) { return x !== id; });
    if (solved) {
      p.tacticsSolved.push(id);
      p.streak += 1;
      p.bestStreak = Math.max(p.bestStreak, p.streak);
    } else {
      p.tacticsFailed.push(id);
      p.streak = 0;
    }
    p.lastPlayed = Date.now();
    saveProgress(p);
    return p;
  }

  function recordLesson(id) {
    var p = loadProgress();
    if (p.lessonsDone.indexOf(id) < 0) p.lessonsDone.push(id);
    p.lastPlayed = Date.now();
    saveProgress(p);
    return p;
  }

  function recordCloneGame(result) {
    var p = loadProgress();
    p.cloneGames += 1;
    if (result === 'win') p.cloneWins += 1;
    else if (result === 'draw') p.cloneDraws += 1;
    else p.cloneLosses += 1;
    p.lastPlayed = Date.now();
    saveProgress(p);
    return p;
  }

  global.Gambito = global.Gambito || {};
  global.Gambito.storage = {
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    clearProfile: clearProfile,
    loadProgress: loadProgress,
    saveProgress: saveProgress,
    recordTactic: recordTactic,
    recordLesson: recordLesson,
    recordCloneGame: recordCloneGame
  };
})(window);
