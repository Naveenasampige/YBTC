import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Star,
  Table2,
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

type RevisionTab = "definitions" | "formulas" | "quickfacts" | "traps";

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
  const allSearchableQuestions = useMemo(
    () => [...data.questions, ...data.mockQuestions],
    [data.questions, data.mockQuestions]
  );

  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    initialSectionId || data.sections[0]?.id || "sec-1"
  );
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty | "all">(
    initialDifficulty
  );
  const [onlyShortAnswer, setOnlyShortAnswer] = useState(false);
  const [onlyUnmastered, setOnlyUnmastered] = useState(false);
  const [mode, setMode] = useState<"browse" | "quiz" | "summary">(
    initialSectionId || missedDrillOnly ? "quiz" : "browse"
  );
  // High-Yield Revision Studio expanded by default so kids revise before testing!
  const [showStudyGuide, setShowStudyGuide] = useState(true);
  const [revisionTab, setRevisionTab] = useState<RevisionTab>("definitions");

  const [quizQuestions, setQuizQuestions] = useState<Question[]>(() => {
    if (missedDrillOnly) {
      return allSearchableQuestions.filter((q) => progress.missedIds.includes(q.id));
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

  function filterTierQuestions(sectionId: string, diff: Difficulty | "all") {
    let qs = data.questions.filter((q) => q.sectionId === sectionId);
    if (diff !== "all") {
      qs = qs.filter((q) => q.difficulty === diff);
    } else {
      const order: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
      qs = [...qs].sort((a, b) => order[a.difficulty] - order[b.difficulty]);
    }
    if (onlyShortAnswer) {
      qs = qs.filter((q) => q.type === "short");
    }
    if (onlyUnmastered) {
      qs = qs.filter((q) => !progress.attempts[q.id]?.correct);
    }
    return qs;
  }

  function startQuiz(sectionId: string, diff: Difficulty | "all") {
    const sec = data.sections.find((s) => s.id === sectionId);
    const qs = filterTierQuestions(sectionId, diff);
    if (qs.length === 0) return;

    setSelectedSectionId(sectionId);
    setSelectedDifficulty(diff);
    setQuizQuestions(qs);
    setQuizTitle(
      `Section ${sec?.roman}: ${sec?.title} — ${
        diff === "all" ? "Full 50-Question Easy → Hard Ramp" : `${diff.toUpperCase()} Tier`
      }${onlyShortAnswer ? " (Short Answer)" : ""}${onlyUnmastered ? " (Unmastered)" : ""}`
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
    const qs = allSearchableQuestions.filter((q) => progress.missedIds.includes(q.id));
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
            <ArrowLeft className="w-4 h-4" /> Back to Revision &amp; Sections
          </button>
          <div className="text-xs font-semibold text-slate-500">
            Question <strong className="text-slate-900">{idx + 1}</strong> of {quizQuestions.length}
          </div>
        </div>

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
                  Auto-grader accepts plain-text formulas (like <code>Ca3(PO4)2</code> or <code>HCO3-</code>) and ignores capitalization.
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
              onClick={() => startQuiz(selectedSectionId, selectedDifficulty)}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Practice Tier Again
            </button>
            {nextTier && (
              <button
                type="button"
                onClick={() => startQuiz(selectedSectionId, nextTier)}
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

  // ===== SECTION BROWSER + RICH PRE-TEST REVISION STUDIO =====
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left sidebar: All 11 Official Sections */}
      <div className="lg:col-span-4 space-y-2">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Official 11 Sections (50 Qs each)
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
                  setShowStudyGuide(true);
                  setRevisionTab("definitions");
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
                    Section {m.section.roman} · {m.section.pages} · {m.correctCount}/{m.totalQuestions}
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

      {/* Right panel: Rich Pre-Test High-Yield Revision + Easy -> Medium -> Hard 50-Q Ladder */}
      {activeSection && activeSectionStats && (
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                2026–2027 Study Guide · Section {activeSection.roman} ({activeSection.pages}) · 50 Practice Questions
              </span>
              <h2 className="text-2xl font-bold text-slate-900 mt-1">{activeSection.title}</h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                {activeSection.summary}
              </p>
            </div>

            {/* COMPREHENSIVE PRE-TEST HIGH-YIELD REVISION STUDIO */}
            <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/35 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowStudyGuide((v) => !v)}
                className="w-full px-5 py-3.5 bg-indigo-950 text-white flex items-center justify-between text-left cursor-pointer"
              >
                <span className="flex items-center gap-2 font-bold text-sm">
                  <Lightbulb className="w-4 h-4 text-amber-300" />
                  High-Yield Pre-Test Revision Guide — Section {activeSection.roman} ({activeSection.pages})
                </span>
                <span className="text-xs text-indigo-200 flex items-center gap-1">
                  {showStudyGuide ? "Hide Revision Sheet" : "Open Revision Sheet"}
                  {showStudyGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </span>
              </button>

              {showStudyGuide && (
                <div className="p-4 sm:p-5 space-y-4">
                  {/* Revision Sub-Tabs */}
                  <div className="flex flex-wrap gap-1.5 border-b border-indigo-200 pb-3 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setRevisionTab("definitions")}
                      className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                        revisionTab === "definitions"
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50"
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" /> Key Terms ({activeSection.coreDefinitions.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevisionTab("formulas")}
                      className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                        revisionTab === "formulas"
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50"
                      }`}
                    >
                      <Table2 className="w-3.5 h-3.5" /> Rules, Formulas &amp; Tables
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevisionTab("quickfacts")}
                      className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                        revisionTab === "quickfacts"
                          ? "bg-amber-500 text-slate-950"
                          : "bg-white text-slate-700 border border-slate-200 hover:bg-amber-50"
                      }`}
                    >
                      <FlaskConical className="w-3.5 h-3.5" /> CEF Quick Facts ({activeSection.quickFacts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevisionTab("traps")}
                      className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                        revisionTab === "traps"
                          ? "bg-rose-600 text-white"
                          : "bg-white text-slate-700 border border-slate-200 hover:bg-rose-50"
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" /> Exam Traps ({activeSection.examTraps.length})
                    </button>
                  </div>

                  {/* Tab 1: Core Definitions */}
                  {revisionTab === "definitions" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {activeSection.coreDefinitions.map((item, i) => (
                        <div
                          key={i}
                          className="rounded-xl bg-white border border-indigo-100 p-3 shadow-2xs"
                        >
                          <div className="font-bold text-xs text-indigo-900">{item.term}</div>
                          <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                            {item.definition}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tab 2: Formulas, Rules & Reference Tables */}
                  {revisionTab === "formulas" && (
                    <div className="space-y-4">
                      <div className="rounded-xl bg-white border border-indigo-100 p-4 space-y-2">
                        <div className="text-xs font-bold uppercase tracking-wider text-indigo-800">
                          Must-Know Rules, Formulas &amp; Patterns
                        </div>
                        <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-800 leading-relaxed">
                          {activeSection.formulasAndRules.map((rule, i) => (
                            <li key={i}>{rule}</li>
                          ))}
                        </ul>
                      </div>

                      {activeSection.referenceTables?.map((tbl, tIdx) => (
                        <div
                          key={tIdx}
                          className="rounded-xl bg-white border border-slate-200 overflow-hidden"
                        >
                          <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 font-bold text-xs text-slate-800">
                            {tbl.title}
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                  {tbl.headers.map((h, hi) => (
                                    <th key={hi} className="px-3 py-2 font-bold">
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {tbl.rows.map((row, ri) => (
                                  <tr key={ri} className="hover:bg-slate-50/70">
                                    {row.map((cell, ci) => (
                                      <td
                                        key={ci}
                                        className={`px-3 py-2 ${
                                          ci === 0 ? "font-semibold text-slate-900" : "text-slate-700"
                                        }`}
                                      >
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tab 3: Official CEF Quick Facts */}
                  {revisionTab === "quickfacts" && (
                    <div className="space-y-2">
                      {activeSection.quickFacts.map((fact, i) => (
                        <div
                          key={i}
                          className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-950 leading-relaxed flex items-start gap-2.5"
                        >
                          <span className="font-extrabold text-amber-700 shrink-0">#{i + 1}</span>
                          <span>{fact}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Tab 4: Regional Exam Traps & Confusing Pairs */}
                  {revisionTab === "traps" && (
                    <div className="space-y-2">
                      {activeSection.examTraps.map((trap, i) => (
                        <div
                          key={i}
                          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-950 leading-relaxed flex items-start gap-2.5"
                        >
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          <span>{trap}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Easy -> Medium -> Hard Progressive 50-Question Ladder */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  50-Question Practice Ladder (Easy → Medium → Hard)
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyUnmastered}
                      onChange={(e) => setOnlyUnmastered(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    Unmastered Only
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyShortAnswer}
                      onChange={(e) => setOnlyShortAnswer(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    Short-Answer Only
                  </label>
                </div>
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
                  const matchingCount = filterTierQuestions(activeSection.id, tier.diff).length;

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
                        onClick={() => startQuiz(activeSection.id, tier.diff)}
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
                disabled={filterTierQuestions(activeSection.id, "all").length === 0}
                onClick={() => startQuiz(activeSection.id, "all")}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                Run Full Section {activeSection.roman} Ramp ({filterTierQuestions(activeSection.id, "all").length} Questions: Easy → Medium → Hard)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
