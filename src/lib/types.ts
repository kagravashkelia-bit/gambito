export type Platform = 'lichess' | 'chess.com';
export type Color = 'w' | 'b';

export interface OpeningsEntry {
  name: string;
  san: string;
  count: number;
  wins: number;
  draws: number;
  losses: number;
  color: Color;
}

export interface BookLine {
  /** SAN moves from the start, space separated, both sides. */
  line: string;
  /** Next SAN move played by the user. */
  next: string;
  count: number;
}

export interface StyleScores {
  aggression: number;
  tactics: number;
  opening: number;
  endgame: number;
  risk: number;
  solidity: number;
}

export interface StyleProfile {
  username: string;
  displayName: string;
  platform: Platform;
  gamesAnalyzed: number;
  ratings: Record<string, number>;
  rating: number;
  scores: StyleScores;
  labels: string[];
  summary: string;
  quirks: string[];
  blunderPerGame: number;
  accuracyApprox: number;
  avgGameLength: number;
  castlingRate: number;
  checkRate: number;
  captureRate: number;
  avgQueenMove: number;
  openings: OpeningsEntry[];
  book: BookLine[];
  wins: number;
  draws: number;
  losses: number;
  createdAt: number;
  source: 'live' | 'demo';
}

export interface GameSummary {
  id: string;
  url: string;
  pgn: string;
  color: Color;
  opponent: string;
  opponentRating?: number;
  userRating?: number;
  result: 'win' | 'draw' | 'loss';
  timeControl?: string;
  date?: number;
}

export interface Tactic {
  id: string;
  title: string;
  fen: string;
  solution: string[];
  motif: Motif;
  minElo: number;
  maxElo: number;
  prompt: string;
  why: string;
  realGames: string;
}

export type Motif =
  | 'tenedor'
  | 'clavada'
  | 'descubierta'
  | 'mate-en-dos'
  | 'mate'
  | 'sobrecarga'
  | 'pieza-colgada'
  | 'promocion'
  | 'desviacion';

export interface LessonStep {
  san: string;
  text: string;
}

export interface Lesson {
  id: string;
  title: string;
  category: 'Aperturas' | 'Estrategia' | 'Finales' | 'Cálculo';
  minElo: number;
  fen: string;
  intro: string;
  steps: LessonStep[];
  takeaway: string;
}

export interface Progress {
  tacticsSolved: string[];
  tacticsFailed: string[];
  lessonsDone: string[];
  cloneGames: number;
  cloneWins: number;
  cloneDraws: number;
  cloneLosses: number;
  streak: number;
  bestStreak: number;
  lastPlayed?: number;
}
