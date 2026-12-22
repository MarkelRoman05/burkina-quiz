export type TeamId = 'A' | 'B';
export type GamePhase = 'home' | 'lobby' | 'countdown' | 'question' | 'reveal' | 'transition' | 'finished';
export type Difficulty = 'facil' | 'media' | 'dificil';
export type DifficultyFilter = 'todas' | Difficulty;

export type IconName =
  | 'bolt'
  | 'user'
  | 'help'
  | 'play'
  | 'copy'
  | 'shuffle'
  | 'lock'
  | 'trophy'
  | 'ball'
  | 'globe'
  | 'columns'
  | 'star'
  | 'logout'
  | 'soundOn'
  | 'soundOff'
  | 'share'
  | 'edit'
  | 'games'
  | 'cross'
  | 'check'
  | 'alert'
  | 'info'
  | 'plug'
  | 'users'
  | 'crown'
  | 'film'
  | 'music'
  | 'flask'
  | 'book'
  | 'gamepad'
  | 'half'
  | 'list'
  | 'clock'
  | 'gauge'
  | 'fastForward'
  | 'tag'
  | 'arrowRight'
  | 'more'
  | 'swap'
  | 'download';

export interface TeamState {
  id: TeamId;
  name: string;
  color?: string;
  score: number;
  streak: number;
  bestStreak: number;
  correctCount: number;
}

export interface PlayerState {
  id: string;
  name: string;
  team: TeamId;
  connected: boolean;
  isHost: boolean;
  correctAnswers: number;
  totalAnswers: number;
  answered: boolean;
}

export interface TopicSummary {
  key: string;
  label: string;
  icon: string;
  questionCount: number;
}

export interface RoomConfig {
  topics: string[];
  questionCount: number;
  timePerQuestion: number;
  difficulty: DifficultyFilter;
  autoAdvance: boolean;
  lifelineFifty: boolean;
  lifelineDouble: boolean;
}

export interface RoundState {
  index: number;
  total: number;
  topicKey: string;
  topicLabel: string;
  difficulty: Difficulty;
  question: string;
  options: string[];
  startedAt: number;
  endsAt: number;
  timePerQuestion: number;
}

export interface LifelinesState {
  fiftyAvailable: boolean;
  doubleAvailable: boolean;
  eliminatedOptions: number[];
  doubleActive: boolean;
  lastUsedBy: { type: 'fifty' | 'double'; name: string } | null;
}

export interface TeammateVote {
  id: string;
  name: string;
  optionIndex: number;
}

export interface TeamRevealOutcome {
  teamId: TeamId;
  choice: number | null;
  correct: boolean;
  points: number;
  speedBonus: number;
  streakBonus: number;
  doubleUsed?: boolean;
  votes: number[];
  members: Array<{ id: string; name: string; optionIndex: number; correct: boolean }>;
}

export interface RevealState {
  correctIndex: number;
  explanation: string;
  teamA: TeamRevealOutcome;
  teamB: TeamRevealOutcome;
  isLastQuestion: boolean;
}

export interface HistoryItem {
  question: string;
  topicLabel: string;
  correctText: string;
  correctIndex: number;
  teamACorrect: boolean;
  teamBCorrect: boolean;
}

export interface PlayerRanking {
  id: string;
  name: string;
  team: TeamId;
  correctAnswers: number;
  totalAnswers: number;
  avgMs: number | null;
}

export interface GameSummary {
  winner: TeamId | 'tie';
  totalQuestions: number;
  mvp: PlayerRanking | null;
  ranking: PlayerRanking[];
  history: HistoryItem[];
}

export interface RoomState {
  code: string;
  phase: Exclude<GamePhase, 'home'>;
  hostId: string;
  meId: string;
  teams: { A: TeamState; B: TeamState };
  players: PlayerState[];
  config: RoomConfig;
  availableTopics: TopicSummary[];
  serverNow: number;
  round?: RoundState;
  myAnswer?: number | null;
  teamVotes?: number[];
  teammatesAnswered?: TeammateVote[];
  answeredCount?: number;
  connectedCount?: number;
  lifelines?: LifelinesState;
  reveal?: RevealState;
  revealEndsAt?: number | null;
  countdownEndsAt?: number | null;
  countdownTotal?: number;
  transition?: TransitionState | null;
  summary?: GameSummary;
}

export interface TransitionState {
  kind: 'next-question' | 'results';
  by: string;
  nextNumber: number | null;
  total: number;
  durationMs: number;
  endsAt: number;
}

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: number;
  text: string;
  lead?: string;
  tone: ToastTone;
  icon: IconName;
  durationMs: number;
  closing: boolean;
  paused: boolean;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  okText?: string;
  cancelText?: string;
}

export interface AdminQuestion {
  id: string;
  question: string;
  options: string[];
  correct: number;
  difficulty: Difficulty;
  explanation: string;
}

export interface AdminTopic {
  key: string;
  label: string;
  icon: string;
  builtIn: boolean;
  disabled: boolean;
  questions: AdminQuestion[];
}

export interface AdminRoom {
  code: string;
  phase: string;
  players: number;
  connected: number;
  teamACount: number;
  teamBCount: number;
  scoreA: number;
  scoreB: number;
  topics: string[];
  createdAt: number;
}
