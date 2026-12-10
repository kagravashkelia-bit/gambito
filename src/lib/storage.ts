import type { Progress, StyleProfile } from './types';

const PROFILE_KEY = 'gambito.profile.v1';
const PROGRESS_KEY = 'gambito.progress.v1';

const emptyProgress: Progress = {
  tacticsSolved: [],
  tacticsFailed: [],
  lessonsDone: [],
  cloneGames: 0,
  cloneWins: 0,
  cloneDraws: 0,
  cloneLosses: 0,
  streak: 0,
  bestStreak: 0,
};

export function loadProfile(): StyleProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as StyleProfile) : null;
  } catch {
    return null;
  }
}

export function saveProfile(profile: StyleProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    /* cuota llena o almacenamiento bloqueado */
  }
}

export function clearProfile(): void {
  try {
    localStorage.removeItem(PROFILE_KEY);
  } catch {
    /* noop */
  }
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return { ...emptyProgress };
    return { ...emptyProgress, ...(JSON.parse(raw) as Progress) };
  } catch {
    return { ...emptyProgress };
  }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  } catch {
    /* noop */
  }
}

export function recordTactic(id: string, solved: boolean): Progress {
  const p = loadProgress();
  p.tacticsSolved = p.tacticsSolved.filter((x) => x !== id);
  p.tacticsFailed = p.tacticsFailed.filter((x) => x !== id);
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

export function recordLesson(id: string): Progress {
  const p = loadProgress();
  if (!p.lessonsDone.includes(id)) p.lessonsDone.push(id);
  p.lastPlayed = Date.now();
  saveProgress(p);
  return p;
}

export function recordCloneGame(result: 'win' | 'draw' | 'loss'): Progress {
  const p = loadProgress();
  p.cloneGames += 1;
  if (result === 'win') p.cloneWins += 1;
  else if (result === 'draw') p.cloneDraws += 1;
  else p.cloneLosses += 1;
  p.lastPlayed = Date.now();
  saveProgress(p);
  return p;
}
