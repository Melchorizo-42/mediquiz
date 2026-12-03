export interface LevelInfo {
  number: number;
  name: string;
  xp: number;
  currentFloor: number;
  nextXp: number;
  progress: number;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
  xp: number;
  createdAt: string;
  level: LevelInfo;
}

export interface MedicationProgress {
  status: "nuevo" | "aprendiendo" | "dominado";
  dueAt: string | null;
  due: boolean;
  reps: number;
  intervalDays: number;
  errors: number;
  lastReviewedAt: string | null;
}

export interface DataIssue {
  code: string;
  label: string;
  severity: "warning" | "error";
}

export interface Medication {
  id: number;
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
  presentacionOriginal: string;
  fuente: string;
  fuenteUrl: string;
  verificado: boolean;
  notaDatos: string;
  createdAt: string;
  updatedAt: string;
  progress: MedicationProgress;
  warnings: DataIssue[];
}

export interface CatalogResponse {
  items: Medication[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  counts: {
    todos: number;
    dominado: number;
    aprendiendo: number;
    nuevo: number;
    pendiente: number;
  };
}

export interface WeeklyPoint {
  day: string;
  label: string;
  reviews: number;
  correct: number;
  xp: number;
  seconds: number;
}

export interface ErrorRow {
  medicationId: number;
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
  errors: number;
  lastError: string;
}

export interface Badge {
  id: string;
  title: string;
  description: string;
  icon: string;
  tone: "blue" | "green" | "amber" | "violet" | "rose";
  earnedAt: string | null;
}

export interface Stats {
  user: User;
  level: LevelInfo;
  metrics: {
    totalMeds: number;
    mastered: number;
    learning: number;
    untracked: number;
    started: number;
    due: number;
    new: number;
    accuracy: number;
    totalAttempts: number;
    correctAttempts: number;
    reviews: number;
    timeSeconds: number;
    streak: number;
    longestStreak: number;
    activeDays: number;
    dailyResults: number;
    bestTimeAttack: number;
    xpWeek: number;
    xpTotal: number;
    reviewedToday: number;
  };
  weekly: WeeklyPoint[];
  errors: ErrorRow[];
  badges: Badge[];
  ranks: { week: number; all: number };
  weeklyChallenge: { target: number; progress: number; weekStart: string };
}

export type CardMode = "clave" | "producto" | "experto_presentacion" | "experto_concentracion";
export type DeckSource = "smart" | "due" | "weak" | "nuevo" | "todos";

export interface DeckCard {
  mode: CardMode;
  med: Medication;
  reason: "repaso" | "nuevo" | "confuso" | "practica";
}

export interface DeckResponse {
  cards: DeckCard[];
  counts: { available: number; due: number; new: number; weak: number };
}

export interface ReviewResponse {
  state: {
    dueAt: string;
    intervalDays: number;
    reps: number;
    lapses: number;
    ease: number;
  };
  mastered: boolean;
  xp: number;
  nextDueAt: string;
  newBadges: Badge[];
}

export type QuizMode = "quiz" | "daily" | "timeattack" | "survival";
export type QuestionType = "producto_clave" | "clave_producto" | "clave_presentacion" | "clave_concentracion";

export interface PublicQuestion {
  idx: number;
  type: QuestionType;
  eyebrow: string;
  prompt: string;
  context: string;
  contextKind: "clave" | "ficha" | "texto";
  options: string[];
  medId: number;
}

export interface QuizStart {
  completed: false;
  sessionId: string;
  mode: QuizMode;
  expert: boolean;
  questions: PublicQuestion[];
  total: number;
  seconds: number;
  startedAt: string;
  resumed: boolean;
}

export interface ReviewQuestion extends PublicQuestion {
  selected: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
  medication: Medication | null;
}

export interface QuizResult {
  sessionId: string;
  mode: QuizMode;
  score: number;
  total: number;
  percent: number;
  xp: number;
  bonus: number;
  review: ReviewQuestion[];
  newBadges: Badge[];
  bestTimeAttack?: number;
  completedAt: string;
}

export interface DailyStatus {
  completed: boolean;
  result?: QuizResult;
  nextDay: string;
}

export interface AnswerResponse {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  selected: number;
  answeredCount: number;
  total: number;
  score: number;
  xpGained: number;
  medication: Medication | null;
  newBadges: Badge[];
  sessionCompleted: boolean;
}

export interface CommunityEntry {
  rank: number;
  id: string;
  name: string;
  role: "admin" | "user";
  xp: number;
  weekXp: number;
  mastered: number;
  level: LevelInfo;
  isMe: boolean;
}

export interface CommunityResponse {
  range: "week" | "all";
  weekStart: string;
  leaderboard: CommunityEntry[];
  me?: CommunityEntry;
  totalParticipants: number;
  weeklyChallenge: { target: number; progress: number };
}

export interface Invite {
  code: string;
  note: string;
  max_uses: number;
  uses: number;
  expires_at: string | null;
  revoked: number;
  created_at: string;
  creator?: string | null;
}

export interface AdminOverview {
  users: number;
  medications: number;
  incomplete: number;
  activeToday: number;
  attemptsToday: number;
  invites: { total: number; active: number };
  imports: Array<{
    id: number;
    filename: string;
    kind: string;
    total: number;
    created: number;
    updated: number;
    skipped: number;
    created_at: string;
    user_name: string;
  }>;
  topUsers: Array<{ id: string; name: string; xp: number }>;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  xp: number;
  created_at: string;
  attempts: number;
  mastered: number;
  last_activity: string | null;
}

export interface ImportRow {
  rowId: string;
  line: number;
  clave: string;
  nombre: string;
  concentracion: string;
  presentacion: string;
  cantidad: string;
  presentacionOriginal: string;
  issues: DataIssue[];
  duplicateInFile: boolean;
  existing: {
    id: number;
    clave: string;
    nombre: string;
    concentracion: string;
    presentacion: string;
    cantidad: string;
  } | null;
}

export interface ImportParseResponse {
  filename: string;
  kind: string;
  sheet?: string;
  rows: ImportRow[];
  warnings: string[];
  stats: {
    total: number;
    ready: number;
    withWarnings: number;
    missingConcentration: number;
    missingPresentation: number;
    missingQuantity: number;
    newRecords: number;
    existingRecords: number;
    duplicateInFile: number;
  };
  preview: string;
}
