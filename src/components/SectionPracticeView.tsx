import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Star,
  XCircle,
} from "lucide-react";
import type {
  DecryptedVaultData,
  Difficulty,
  Question,
  QuestionAttempt,
  StudentProgressState,
} from "../types";
import { gradeQuestion } from "../lib/grading";
import { computeSectionMastery } from "../lib/progress";

interface SectionPracticeViewProps {
  data: DecryptedVaultData;
  progress: StudentProgressState;
  initialSectionId?: string | null;
  initialDifficulty?: Difficulty;
  missedDrillOnly?: boolean;
  onRecordAttempt: (attempt: QuestionAttempt) => void;
  onToggleBookmark: (questionId: string) => void;
  onOpenPeriodicTable: () => void;
  onOpenScratchpad: () => void;
}

export function SectionPracticeView({
  data,
  progress,
  initialSectionId = null,
  initialDifficulty = "easy",
  missedDrillOnly = false,
  onRecordAttempt,
  onToggleBookmark,
  onOpenPeriodicTable,
  onOpenScratchpad,
}: SectionPracticeViewProps) {
  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    initialSectionId || data.sections[0]?.id || "sec-1"
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty | "all">(
    initialDifficulty
  );
  const [onlyShortAnswer, setOnlyShortAnswer] = useState(false);
  const [mode, setMode] = useState<"browse" | "quiz" | "summary">(
    initialSectionId || missedDrillOnly ? "quiz" : "browse"
  );
  const [showStudyGuide, setShowStudyGuide] = useState(false);

  // Active quiz state
  const [quizQuestions, setQuizQuestions] = useState<Question[]>(() => {
    if (missedDrillOnly) {
      return data.questions.filter((q) => progress.missedIds.includes(q.id));
    }
    if (initialSectionId) {
      return data.questions.filter(
        (q) => q.sectionId === initialSectionId && q.difficulty === initialDifficulty
      );
    }
    return [];
  });
  const [quizTitle, setQuizTitle] = useState<string>(() => {
    if (missedDrillOnly) return "Missed Questions Recovery Drill";
    if (initialSectionId) {
      const s = data.sections.find((sec) => sec.id === initialSectionId);
      return s
        ? `Section ${s.roman}: ${s.title} (${initialDifficulty.toUpperCase()})`
        : "Section Practice";
    }
    return "Section Practice";
  });
  const [idx, setIdx] = useState(0);
  const [mcChoice, setMcChoice] = useState<number | null>(null);
  const [shortInput, setShortInput] = useState("");
  const [submitted, setSubmitted] = useState<{ correct: boolean; userAnswer: string } | null>(null);
  const [questionStartMs, setQuestionStartMs] = useState<number>(() => Date.now());
  const [sessionResults, setSessionResults] = useState<
    Array<{ question: Question; correct: boolean; userAnswer: string }>
  >([]);

  const mastery = useMemo(
    () => computeSectionMastery(data.sections, data.questions, progress),
    [data.sections, data.questions, progress]
  );

  const activeSection = data.sections.find((s) => s.id === selectedSectionId) || data.sections[0];
  const activeSectionStats = mastery.find((m) => m.section.id === activeSection?.id);

  function startQuiz(sectionId: string, diff: Difficulty | "all", shortOnly = false) {
    const sec = data.sections.find((s) => s.id === sectionId);
    let qs = data.questions.filter((q) => q.sectionId === sectionId);
    if (diff !== "all") {
      qs = qs.filter((q) => q.difficulty === diff);
    } else {
      // Order Easy -> Medium -> Hard for progressive ramp!
      const order: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
      qs = [...qs].sort((a, b) => order[a.difficulty] - order[b.difficulty]);
    }
    if (shortOnly) {
      qs = qs.filter((q) => q.type === "short");
    }
    if (qs.length === 0) return;

    setSelectedSectionId(sectionId);
    setSelectedDifficulty(diff);
    setQuizQuestions(qs);
    setQuizTitle(
      `Section ${sec?.roman}: ${sec?.title} — ${
        diff === "all" ? "Full Easy → Hard Ladder" : `${diff.toUpperCase()} Tier`
      }${shortOnly ? " (Written Short-Answer)" : ""}`
    );
    setIdx(0);
    setMcChoice(null);
    setShortInput("");
    setSubmitted(null);
    setSessionResults([]);
    setQuestionStartMs(Date.now());
    setMode("quiz");
  }

  function startMissedQuiz() {
    const qs = data.questions.filter((q) => progress.missedIds.includes(q.id));
    if (qs.length === 0) return;
    setQuizQuestions(qs);
    setQuizTitle(`Missed Questions Recovery Drill (${qs.length} Questions)`);
    setIdx(0);
    setMcChoice(null);
    setShortInput("");
    setSubmitted(null);
    setSessionResults([]);
    setQuestionStartMs(Date.now());
    setMode("quiz");
  }

  const currentQuestion = quizQuestions[idx];

  function handleSubmitAnswer(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!currentQuestion || submitted) return;

    const rawAnswer =
      currentQuestion.type === "mc"
        ? mcChoice === null
          ? ""
          : String(mcChoice)
        : shortInput.trim();
    if (!rawAnswer) return;

    const correct = gradeQuestion(currentQuestion, rawAnswer);
    const secondsSpent = Math.max(1, Math.round((Date.now() - questionStartMs) / 1000));
    const readableAnswer =
      currentQuestion.type === "mc" && currentQuestion.options && mcChoice !== null
        ? `${String.fromCharCode(65 + mcChoice)}. ${currentQuestion.options[mcChoice]}`
        : rawAnswer;

    onRecordAttempt({
      questionId: currentQuestion.id,
      sectionId: currentQuestion.sectionId,
      difficulty: currentQuestion.difficulty,
      correct,
      userAnswer: readableAnswer,
      timestamp: Date.now(),
      secondsSpent,
    });

    setSubmitted({ correct, userAnswer: readableAnswer });
    setSessionResults((prev) => [
      ...prev,
      { question: currentQuestion, correct, userAnswer: readableAnswer },
    ]);
  }

  function handleNextQuestion() {
    if (idx + 1 >= quizQuestions.length) {
      setMode("summary");
      return;
    }
    setIdx((i) => i + 1);
    setMcChoice(null);
    setShortInput("");
    setSubmitted(null);
    setQuestionStartMs(Date.now());
  }

  // ===== QUIZ RUNNER MODE =====
  if (mode === "quiz" && currentQuestion) {
    const isBookmarked = progress.bookmarkedIds.includes(currentQuestion.id);
    const diffBadge =
      currentQuestion.difficulty === "easy"
        ? "bg-emerald-100 text-emerald-800 border-emerald-200"
        : currentQuestion.difficulty === "medium"
          ? "bg-amber-100 text-amber-800 border-amber-200"
          : "bg-rose-100 text-rose-800 border-rose-200";

    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMode("browse")}
            className="text-xs font-semibold text-slate-600 hover:text-indigo-700 flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Sections
          </button>
          <div className="text-xs font-semibold text-slate-500">
            Question <strong className="text-slate-900">{idx + 1}</strong> of {quizQuestions.length}
          </div>
        </div>

        {/* Progress strip */}
        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-indigo-600 rounded-full"
            style={{ width: `${((idx + (submitted ? 1 : 0)) / quizQuestions.length) * 100}%` }}
          />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-indigo-700">{quizTitle}</span>
              <span className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full border ${diffBadge}`}>
                {currentQuestion.difficulty}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                {currentQuestion.type === "mc" ? "Multiple Choice" : "Written Short Answer"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenPeriodicTable}
                className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
              >
                Periodic Table
              </button>
              <button
                type="button"
                onClick={onOpenScratchpad}
                className="text-xs px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
              >
                Scrap Paper
              </button>
              <button
                type="button"
                onClick={() => onToggleBookmark(currentQuestion.id)}
                className={`p-1.5 rounded-lg border cursor-pointer ${
                  isBookmarked
                    ? "bg-amber-50 border-amber-300 text-amber-600"
                    : "bg-white border-slate-300 text-slate-400 hover:text-slate-600"
                }`}
                title="Bookmark for review"
              >
                <Bookmark className={`w-4 h-4 ${isBookmarked ? "fill-amber-400" : ""}`} />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmitAnswer} className="p-6 space-y-5">
            <h3 className="text-lg font-semibold text-slate-900 leading-relaxed">
              {currentQuestion.prompt}
            </h3>

            {currentQuestion.type === "mc" && currentQuestion.options ? (
              <div className="space-y-2.5">
                {currentQuestion.options.map((opt, oIdx) => {
                  const letter = String.fromCharCode(65 + oIdx);
                  const isSelected = mcChoice === oIdx;
                  const isCorrectOpt = oIdx === currentQuestion.correctIndex;

                  let style = "border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40";
                  if (submitted) {
                    if (isCorrectOpt) {
                      style = "border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold";
                    } else if (isSelected && !isCorrectOpt) {
                      style = "border-rose-400 bg-rose-50 text-rose-950";
                    } else {
                      style = "border-slate-200 bg-slate-50/50 text-slate-500";
                    }
                  } else if (isSelected) {
                    style = "border-indigo-600 bg-indigo-50 text-indigo-950 ring-1 ring-indigo-600";
                  }

                  return (
                    <button
                      key={oIdx}
                      type="button"
                      disabled={Boolean(submitted)}
                      onClick={() => setMcChoice(oIdx)}
                      className={`w-full text-left px-4 py-3.5 rounded-xl border flex items-start gap-3 cursor-pointer disabled:cursor-default ${style}`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                          submitted && isCorrectOpt
                            ? "bg-emerald-600 text-white"
                            : submitted && isSelected
                              ? "bg-rose-600 text-white"
                              : isSelected
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="text-sm leading-snug">{opt}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Type Your Written Regional Answer
                </label>
                <input
                  type="text"
                  value={shortInput}
                  disabled={Boolean(submitted)}
                  onChange={(e) => setShortInput(e.target.value)}
                  placeholder="Type exact term, number, or chemical formula (e.g., CaCl2, 20 C, 1, 3, 2)..."
                  autoFocus
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                />
                <p className="text-[11px] text-slate-500">
                  Auto-grader accepts standard plain-text formulas (like <code>Ca3(PO4)2</code> or <code>HCO3-</code>) and ignores capitalization.
                </p>
              </div>
            )}

            {!submitted ? (
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">
                  Target competition pace: ~{currentQuestion.timeSeconds}s
                </span>
                <button
                  type="submit"
                  disabled={currentQuestion.type === "mc" ? mcChoice === null : !shortInput.trim()}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-semibold text-sm cursor-pointer"
                >
                  Check Answer
                </button>
              </div>
            ) : (
              <div className="space-y-4 pt-2">
                <div
                  className={`rounded-xl border p-4 ${
                    submitted.correct
                      ? "bg-emerald-50 border-emerald-200"
                      : "bg-rose-50 border-rose-200"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    {submitted.correct ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        <span className="text-emerald-900">Correct!</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-5 h-5 text-rose-600" />
                        <span className="text-rose-900">
                          Not quite — Official Answer: {currentQuestion.displayAnswer}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-sm text-slate-800 mt-2 leading-relaxed">
                    {currentQuestion.explanation}
                  </p>
                  <div className="mt-2.5 text-xs font-semibold text-slate-600">
                    Study Guide Citation: {currentQuestion.reference}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    {idx + 1 >= quizQuestions.length ? "View Tier Summary" : "Next Question"}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  // ===== SUMMARY MODE =====
  if (mode === "summary") {
    const correctCount = sessionResults.filter((r) => r.correct).length;
    const pct = sessionResults.length > 0 ? Math.round((correctCount / sessionResults.length) * 100) : 0;
    const nextTier: Difficulty | null =
      selectedDifficulty === "easy" ? "medium" : selectedDifficulty === "medium" ? "hard" : null;

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-700">
            <Sparkles className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900">{quizTitle}</h2>
          <div className="text-4xl font-extrabold text-indigo-600">
            {correctCount} / {sessionResults.length}{" "}
            <span className="text-xl text-slate-500">({pct}%)</span>
          </div>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {pct >= 80
              ? "Awesome mastery! You earned a Gold Star for this tier and are ready to level up."
              : "Solid practice! Review the explanations below and retry missed questions until you hit 80%+."}
          </p>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setMode("browse")}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
            >
              All 11 Study Sections
            </button>
            <button
              type="button"
              onClick={() =>
                startQuiz(selectedSectionId, selectedDifficulty, onlyShortAnswer)
              }
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Practice Tier Again
            </button>
            {nextTier && (
              <button
                type="button"
                onClick={() => startQuiz(selectedSectionId, nextTier, onlyShortAnswer)}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                Level Up to {nextTier.toUpperCase()} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-slate-900 text-sm">Question-by-Question Review</h3>
          {sessionResults.map((r, i) => (
            <div
              key={r.question.id + i}
              className={`p-4 rounded-xl border text-sm ${
                r.correct ? "bg-emerald-50/40 border-emerald-200" : "bg-rose-50/60 border-rose-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-slate-900">
                  {i + 1}. {r.question.prompt}
                </p>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    r.correct ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {r.correct ? "Correct" : "Missed"}
                </span>
              </div>
              <div className="mt-1.5 text-xs text-slate-700">
                Your answer: <strong>{r.userAnswer}</strong> · Official Answer:{" "}
                <strong className="text-emerald-800">{r.question.displayAnswer}</strong>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">{r.question.explanation}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ===== SECTION BROWSER MODE =====
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left sidebar: All 11 Official Sections */}
      <div className="lg:col-span-4 space-y-2">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Official 11 Sections
          </h2>
          {progress.missedIds.length > 0 && (
            <button
              type="button"
              onClick={startMissedQuiz}
              className="text-xs font-bold text-amber-700 hover:text-amber-900 underline cursor-pointer"
            >
              Drill {progress.missedIds.length} Missed
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          {mastery.map((m) => {
            const active = m.section.id === activeSection?.id;
            return (
              <button
                key={m.section.id}
                type="button"
                onClick={() => {
                  setSelectedSectionId(m.section.id);
                  setShowStudyGuide(false);
                }}
                className={`w-full text-left px-3.5 py-3 rounded-xl border flex items-center justify-between gap-3 cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                    : "bg-white text-slate-800 border-slate-200 hover:border-indigo-300"
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-[10px] font-bold uppercase ${
                      active ? "text-indigo-200" : "text-indigo-600"
                    }`}
                  >
                    Section {m.section.roman} · {m.section.pages}
                  </div>
                  <div className="font-semibold text-sm truncate">{m.section.title}</div>
                </div>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {m.masteryPct}%
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right panel: Active Section Easy -> Medium -> Hard Ladder & Study Guide */}
      {activeSection && activeSectionStats && (
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  2026–2027 Study Guide · Section {activeSection.roman} ({activeSection.pages})
                </span>
                <h2 className="text-2xl font-bold text-slate-900 mt-1">{activeSection.title}</h2>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  {activeSection.summary}
                </p>
              </div>
            </div>

            {/* Collapsible Study Guide Key Topics & Quick Facts */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowStudyGuide((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left text-sm font-bold text-indigo-950 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-500" />
                  High-Yield Study Sheet &amp; Official Quick Facts ({activeSection.pages})
                </span>
                {showStudyGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showStudyGuide && (
                <div className="px-4 pb-4 space-y-3 border-t border-indigo-200/70 pt-3 text-xs text-slate-800">
                  <div>
                    <div className="font-bold text-indigo-900 uppercase tracking-wider mb-1">
                      Official Sub-Topics Covered:
                    </div>
                    <ul className="list-disc pl-5 space-y-1">
                      {activeSection.keyTopics.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-bold text-amber-900 uppercase tracking-wider mb-1">
                      Regional Competition Quick Facts &amp; Must-Know Tips:
                    </div>
                    <ul className="list-disc pl-5 space-y-1">
                      {activeSection.studyTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>

            {/* Easy -> Medium -> Hard Progressive Ladder */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  Progressive Difficulty Ladder (Easy → Medium → Hard)
                </h3>
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyShortAnswer}
                    onChange={(e) => setOnlyShortAnswer(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Written Short-Answer Questions Only
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(
                  [
                    {
                      diff: "easy" as Difficulty,
                      label: "Level 1 · Easy",
                      sub: "Core definitions, symbols & foundations",
                      cardClass: "border-emerald-200 bg-emerald-50/40",
                      btnClass: "bg-emerald-600 hover:bg-emerald-700",
                    },
                    {
                      diff: "medium" as Difficulty,
                      label: "Level 2 · Medium",
                      sub: "Regional calculations & applied concepts",
                      cardClass: "border-amber-200 bg-amber-50/40",
                      btnClass: "bg-amber-600 hover:bg-amber-700",
                    },
                    {
                      diff: "hard" as Difficulty,
                      label: "Level 3 · Hard",
                      sub: "Quick Facts, nuances & tiebreakers",
                      cardClass: "border-rose-200 bg-rose-50/40",
                      btnClass: "bg-rose-600 hover:bg-rose-700",
                    },
                  ] as const
                ).map((tier) => {
                  const stats = activeSectionStats.byDifficulty[tier.diff];
                  const matchingCount = data.questions.filter(
                    (q) =>
                      q.sectionId === activeSection.id &&
                      q.difficulty === tier.diff &&
                      (!onlyShortAnswer || q.type === "short")
                  ).length;

                  return (
                    <div
                      key={tier.diff}
                      className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${tier.cardClass}`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-slate-900">{tier.label}</span>
                          {stats.mastered && (
                            <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                          )}
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{tier.sub}</p>
                        <div className="mt-2.5 text-xs font-semibold text-slate-700">
                          Mastered: {stats.correct} / {stats.total}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={matchingCount === 0}
                        onClick={() => startQuiz(activeSection.id, tier.diff, onlyShortAnswer)}
                        className={`w-full py-2 px-3 rounded-lg text-white text-xs font-bold cursor-pointer disabled:opacity-40 ${tier.btnClass}`}
                      >
                        Start ({matchingCount} Qs)
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => startQuiz(activeSection.id, "all", onlyShortAnswer)}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                Run Full Section {activeSection.roman} Ramp (Easy → Medium → Hard Sequentially)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
