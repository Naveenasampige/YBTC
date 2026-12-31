import type {
  Difficulty,
  ExamRunRecord,
  Question,
  QuestionAttempt,
  StudentProgressState,
  StudySection,
} from "../types";

function storageKey(userId: string): string {
  return `cef_prep_progress_v1_${userId}`;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createEmptyProgress(userId: string, displayName: string): StudentProgressState {
  return {
    userId,
    displayName,
    updatedAt: Date.now(),
    attempts: {},
    history: [],
    examRuns: [],
    missedIds: [],
    bookmarkedIds: [],
    streakDays: 0,
    lastActiveDate: "",
  };
}

export function loadProgress(userId: string, displayName: string): StudentProgressState {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return createEmptyProgress(userId, displayName);
    const parsed = JSON.parse(raw) as StudentProgressState;
    return {
      ...createEmptyProgress(userId, displayName),
      ...parsed,
      userId,
      displayName,
    };
  } catch {
    return createEmptyProgress(userId, displayName);
  }
}

export function saveProgress(state: StudentProgressState): void {
  try {
    localStorage.setItem(storageKey(state.userId), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function updateStreak(state: StudentProgressState): { streakDays: number; lastActiveDate: string } {
  const today = todayISO();
  if (state.lastActiveDate === today) {
    return { streakDays: Math.max(1, state.streakDays), lastActiveDate: today };
  }
  if (state.lastActiveDate) {
    const prev = new Date(`${state.lastActiveDate}T00:00:00Z`).getTime();
    const curr = new Date(`${today}T00:00:00Z`).getTime();
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) {
      return { streakDays: state.streakDays + 1, lastActiveDate: today };
    }
  }
  return { streakDays: 1, lastActiveDate: today };
}

export function recordQuestionAttempt(
  state: StudentProgressState,
  attempt: QuestionAttempt
): StudentProgressState {
  const { streakDays, lastActiveDate } = updateStreak(state);
  const nextMissed = new Set(state.missedIds);
  if (attempt.correct) {
    nextMissed.delete(attempt.questionId);
  } else {
    nextMissed.add(attempt.questionId);
  }

  const next: StudentProgressState = {
    ...state,
    updatedAt: Date.now(),
    attempts: {
      ...state.attempts,
      [attempt.questionId]: attempt,
    },
    history: [attempt, ...state.history].slice(0, 500),
    missedIds: Array.from(nextMissed),
    streakDays,
    lastActiveDate,
  };
  saveProgress(next);
  return next;
}

export function recordExamRun(
  state: StudentProgressState,
  run: ExamRunRecord,
  questionMap: Map<string, Question>
): StudentProgressState {
  const { streakDays, lastActiveDate } = updateStreak(state);
  const nextAttempts = { ...state.attempts };
  const nextMissed = new Set(state.missedIds);
  const newHist: QuestionAttempt[] = [];

  for (const ans of run.answers) {
    const q = questionMap.get(ans.questionId);
    if (!q) continue;
    const att: QuestionAttempt = {
      questionId: q.id,
      sectionId: q.sectionId,
      difficulty: q.difficulty,
      correct: ans.correct,
      userAnswer: ans.userAnswer,
      timestamp: run.completedAt,
      secondsSpent: ans.secondsSpent,
    };
    nextAttempts[q.id] = att;
    newHist.push(att);
    if (ans.correct) {
      nextMissed.delete(q.id);
    } else {
      nextMissed.add(q.id);
    }
  }

  const next: StudentProgressState = {
    ...state,
    updatedAt: Date.now(),
    attempts: nextAttempts,
    history: [...newHist, ...state.history].slice(0, 500),
    examRuns: [run, ...state.examRuns].slice(0, 50),
    missedIds: Array.from(nextMissed),
    streakDays,
    lastActiveDate,
  };
  saveProgress(next);
  return next;
}

export function toggleBookmark(state: StudentProgressState, questionId: string): StudentProgressState {
  const set = new Set(state.bookmarkedIds);
  if (set.has(questionId)) set.delete(questionId);
  else set.add(questionId);
  const next = { ...state, updatedAt: Date.now(), bookmarkedIds: Array.from(set) };
  saveProgress(next);
  return next;
}

export interface SectionMasteryStats {
  section: StudySection;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  masteryPct: number;
  byDifficulty: Record<Difficulty, { total: number; answered: number; correct: number; mastered: boolean }>;
}

export function computeSectionMastery(
  sections: StudySection[],
  questions: Question[],
  progress: StudentProgressState
): SectionMasteryStats[] {
  return sections.map((section) => {
    const secQs = questions.filter((q) => q.sectionId === section.id);
    const byDiff: Record<Difficulty, { total: number; answered: number; correct: number; mastered: boolean }> = {
      easy: { total: 0, answered: 0, correct: 0, mastered: false },
      medium: { total: 0, answered: 0, correct: 0, mastered: false },
      hard: { total: 0, answered: 0, correct: 0, mastered: false },
    };
    let answeredCount = 0;
    let correctCount = 0;

    for (const q of secQs) {
      byDiff[q.difficulty].total++;
      const att = progress.attempts[q.id];
      if (att) {
        answeredCount++;
        byDiff[q.difficulty].answered++;
        if (att.correct) {
          correctCount++;
          byDiff[q.difficulty].correct++;
        }
      }
    }

    (["easy", "medium", "hard"] as Difficulty[]).forEach((d) => {
      const b = byDiff[d];
      b.mastered = b.total > 0 && b.correct / b.total >= 0.8;
    });

    const masteryPct = secQs.length > 0 ? Math.round((correctCount / secQs.length) * 100) : 0;

    return {
      section,
      totalQuestions: secQs.length,
      answeredCount,
      correctCount,
      masteryPct,
      byDifficulty: byDiff,
    };
  });
}
