import type { Question } from "../types";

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
  out = out.replace(/^(a|an|the)\s+/i, "");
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
