import type { Question, RegionalExam, RegionalRound } from "../types";

const SUBSCRIPT_MAP: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁺": "+",
  "⁻": "-",
  "−": "-",
  "×": "x",
  "·": "x",
  "°": "",
};

export function normalizeShortAnswer(raw: string): string {
  let out = raw.trim().toLowerCase();
  for (const [k, v] of Object.entries(SUBSCRIPT_MAP)) {
    out = out.split(k).join(v);
  }
  // Remove leading articles ("a ", "an ", "the ")
  out = out.replace(/^(a|an|the)\s+/i, "");
  // Collapse internal whitespace
  out = out.replace(/\s+/g, " ").trim();
  return out;
}

function compactFormula(raw: string): string {
  return normalizeShortAnswer(raw).replace(/[\s,]+/g, "");
}

export function gradeQuestion(question: Question, userAnswer: string): boolean {
  if (question.type === "mc") {
    const idx = Number(userAnswer);
    return Number.isInteger(idx) && idx === question.correctIndex;
  }

  const trimmed = userAnswer.trim();
  if (!trimmed) return false;

  const normUser = normalizeShortAnswer(trimmed);
  const compactUser = compactFormula(trimmed);
  const accepted = question.acceptedAnswers || [];

  for (const candidate of accepted) {
    const normCand = normalizeShortAnswer(candidate);
    if (normUser === normCand) return true;
    if (compactUser === compactFormula(candidate)) return true;

    // Numeric equivalence (e.g., "20.0" === "20" or "2.50" === "2.5")
    const numUser = Number(normUser.replace(/,/g, ""));
    const numCand = Number(normCand.replace(/,/g, ""));
    if (
      !Number.isNaN(numUser) &&
      !Number.isNaN(numCand) &&
      normUser !== "" &&
      normCand !== "" &&
      Math.abs(numUser - numCand) < 1e-6
    ) {
      return true;
    }
  }
  return false;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Dynamically generates a balanced 4-Round × 10-Question (40 total) Official Regional Mock Exam
 * ascending in difficulty from Round 1 (Easy) -> Round 2 (Easy/Medium) -> Round 3 (Medium/Hard) -> Round 4 (Hard Tiebreaker).
 */
export function generateDynamicRegionalExam(questions: Question[]): RegionalExam {
  const easy = shuffle(questions.filter((q) => q.difficulty === "easy"));
  const medium = shuffle(questions.filter((q) => q.difficulty === "medium"));
  const hard = shuffle(questions.filter((q) => q.difficulty === "hard"));

  const used = new Set<string>();
  const pick = (pool: Question[], count: number): string[] => {
    const picked: string[] = [];
    // Spread across distinct sections first for realistic Regional balance
    const seenSections = new Set<string>();
    for (const q of pool) {
      if (picked.length >= count) break;
      if (!used.has(q.id) && !seenSections.has(q.sectionId)) {
        used.add(q.id);
        seenSections.add(q.sectionId);
        picked.push(q.id);
      }
    }
    for (const q of pool) {
      if (picked.length >= count) break;
      if (!used.has(q.id)) {
        used.add(q.id);
        picked.push(q.id);
      }
    }
    return picked;
  };

  const r1 = pick(easy, 10);
  const r2 = [...pick(easy, 3), ...pick(medium, 7)];
  const r3 = [...pick(medium, 6), ...pick(hard, 4)];
  const r4 = pick(hard, 10);
  const tiebreakers = pick(hard, 5);

  const rounds: RegionalRound[] = [
    {
      roundNumber: 1,
      title: "Round 1 — Core Foundations",
      description: "10 randomly drawn foundational questions across the 11 official Study Guide sections.",
      questionIds: r1,
    },
    {
      roundNumber: 2,
      title: "Round 2 — Regional Core Concepts",
      description: "10 mixed foundational & intermediate questions testing definitions, units, and concepts.",
      questionIds: r2,
    },
    {
      roundNumber: 3,
      title: "Round 3 — Applied Problem Solving",
      description: "10 intermediate-to-hard calculations, naming, reactions, and lab scenarios.",
      questionIds: r3,
    },
    {
      roundNumber: 4,
      title: "Round 4 — Championship & Tiebreaker Round",
      description: "10 hard Regional Finals questions (Quick Facts, multi-step calculations & written short answers).",
      questionIds: r4,
    },
  ];

  return {
    id: `dynamic-${Date.now()}`,
    title: "Fresh Randomized Seattle Regional Exam (40 Questions)",
    subtitle: "Freshly balanced 4-Round × 10-Question test drawn across all 11 official Study Guide sections with ascending difficulty.",
    recommendedMinutes: 35,
    rounds,
    tiebreakerQuestionIds: tiebreakers,
  };
}
