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

export interface CoachOnlyData {
  rosterSummary: RosterSummaryEntry[];
  coachToken: string;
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
  questions: Question[];
  mockQuestions: Question[];
  exams: RegionalExam[];
  /** Only populated when cryptographically decrypted by a Coach key slot; empty for students */
  rosterSummary: RosterSummaryEntry[];
}

/**
 * Security-hardened v3 encrypted slot:
 * - NO plaintext username, NO fast SHA-256 userHash (eliminates offline username enumeration)
 * - Single AES-256-GCM envelope holds { profile, studentKeyB64, coachKeyB64? }
 * - Tampering with role or ciphertext fails GCM tag verification
 */
export interface EncryptedSlot {
  salt: string;
  iv: string;
  envelope: string;
}

export interface EncryptedVaultFile {
  version: number;
  generatedAt: string;
  iterations: number;
  slots: EncryptedSlot[];
  studentVault: {
    iv: string;
    ciphertext: string;
  };
  coachVault: {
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
