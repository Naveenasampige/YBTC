export type Difficulty = "easy" | "medium" | "hard";
export type QuestionType = "mc" | "short";
export type UserRole = "student" | "coach";

export interface RevisionTerm {
  term: string;
  definition: string;
}

export interface RevisionTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface StudySection {
  id: string;
  roman: string;
  title: string;
  shortTitle: string;
  pages: string;
  summary: string;
  keyTopics: string[];
  studyTips: string[];
  coreDefinitions: RevisionTerm[];
  formulasAndRules: string[];
  referenceTables?: RevisionTable[];
  quickFacts: string[];
  examTraps: string[];
}

export interface Question {
  id: string;
  sectionId: string;
  difficulty: Difficulty;
  type: QuestionType;
  bank?: "section" | "mock";
  prompt: string;
  options?: [string, string, string, string];
  correctIndex?: number;
  acceptedAnswers?: string[];
  displayAnswer: string;
  explanation: string;
  reference: string;
  timeSeconds: number;
  tags?: string[];
}

export interface RegionalRound {
  roundNumber: 1 | 2 | 3 | 4;
  title: string;
  description: string;
  questionIds: string[];
}

export interface RegionalExam {
  id: string;
  examNumber: number;
  title: string;
  subtitle: string;
  focusTheme: string;
  recommendedMinutes: number;
  rounds: RegionalRound[];
  tiebreakerQuestionIds: string[];
}

export interface UserProfile {
  userId: string;
  username: string;
  displayName: string;
  role: UserRole;
  grade?: string;
  teamName: string;
}

export interface RosterSummaryEntry {
  userId: string;
  username: string;
  displayName: string;
  role: UserRole;
  grade?: string;
}

export interface DecryptedVaultData {
  season: string;
  eventInfo: {
    name: string;
    dateISO: string;
    dateDisplay: string;
    timeDisplay: string;
    location: string;
    address: string;
    presenter: string;
    organizer: string;
    videoDueDate: string;
    videoTheme: string;
    nationalDate: string;
  };
  sections: StudySection[];
  questions: Question[]; // 550 section-practice questions (50 per section)
  mockQuestions: Question[]; // 450 dedicated mock-exam & tiebreaker questions (zero overlap with section questions)
  exams: RegionalExam[]; // 10 distinct 4-round Regional Mock Exams
  rosterSummary: RosterSummaryEntry[];
}

export interface EncryptedSlot {
  userHash: string;
  salt: string;
  keyIv: string;
  wrappedKey: string;
  profileIv: string;
  profileCiphertext: string;
}

export interface EncryptedVaultFile {
  version: number;
  generatedAt: string;
  siteSalt: string;
  iterations: number;
  meta: {
    teamName: string;
    season: string;
    accountCount: number;
  };
  slots: EncryptedSlot[];
  vault: {
    iv: string;
    ciphertext: string;
  };
}

export interface QuestionAttempt {
  questionId: string;
  sectionId: string;
  difficulty: Difficulty;
  correct: boolean;
  userAnswer: string;
  timestamp: number;
  secondsSpent: number;
}

export interface ExamRunRecord {
  id: string;
  examId: string;
  examTitle: string;
  mode: "competition" | "practice";
  completedAt: number;
  totalScore: number;
  totalQuestions: number;
  roundScores: [number, number, number, number];
  tiebreakerScore?: number;
  tiebreakerTotal?: number;
  avgSecondsPerQuestion: number;
  sectionBreakdown: Record<string, { correct: number; total: number }>;
  answers: Array<{
    questionId: string;
    roundNumber: number;
    userAnswer: string;
    correct: boolean;
    secondsSpent: number;
  }>;
}

export interface StudentProgressState {
  userId: string;
  displayName: string;
  updatedAt: number;
  attempts: Record<string, QuestionAttempt>;
  history: QuestionAttempt[];
  examRuns: ExamRunRecord[];
  missedIds: string[];
  bookmarkedIds: string[];
  streakDays: number;
  lastActiveDate: string;
}
