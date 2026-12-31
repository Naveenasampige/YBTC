import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Coffee,
  Play,
  Shield,
  Trophy,
  Volume2,
  XCircle,
} from "lucide-react";
import type {
  DecryptedVaultData,
  ExamRunRecord,
  Question,
  RegionalExam,
  StudentProgressState,
} from "../types";
import { gradeQuestion } from "../lib/grading";

interface RegionalExamViewProps {
  data: DecryptedVaultData;
  progress: StudentProgressState;
  onCompleteExam: (run: ExamRunRecord) => void;
  onOpenCompetitionPeriodicTable: () => void;
  onOpenCompetitionScratchpad: () => void;
  onExamActiveChange: (active: boolean) => void;
}

type ExamPhase =
  | "select"
  | "round-active"
  | "round-break"
  | "tiebreaker-prompt"
  | "tiebreaker-active"
  | "results";

interface RecordedAnswer {
  questionId: string;
  roundNumber: number;
  rawAnswer: string;
  displayUserAnswer: string;
  correct: boolean;
  secondsSpent: number;
}

export function RegionalExamView({
  data,
  progress,
  onCompleteExam,
  onOpenCompetitionPeriodicTable,
  onOpenCompetitionScratchpad,
  onExamActiveChange,
}: RegionalExamViewProps) {
  const questionMap = useMemo(() => {
    const m = new Map<string, Question>();
    for (const q of data.mockQuestions) m.set(q.id, q);
    return m;
  }, [data.mockQuestions]);

  const bestScoreByExam = useMemo(() => {
    const best = new Map<string, { score: number; total: number; runs: number }>();
    for (const run of progress.examRuns) {
      const prev = best.get(run.examId);
      if (!prev) {
        best.set(run.examId, { score: run.totalScore, total: run.totalQuestions, runs: 1 });
      } else {
        best.set(run.examId, {
          score: Math.max(prev.score, run.totalScore),
          total: run.totalQuestions,
          runs: prev.runs + 1,
        });
      }
    }
    return best;
  }, [progress.examRuns]);

  const [examMode, setExamMode] = useState<"competition" | "practice">("competition");
  const [activeExam, setActiveExam] = useState<RegionalExam | null>(null);
  const [phase, setPhase] = useState<ExamPhase>("select");
  const [roundIdx, setRoundIdx] = useState(0);
  const [qIdx, setQIdx] = useState(0);
  const [tbIdx, setTbIdx] = useState(0);

  const [mcChoice, setMcChoice] = useState<number | null>(null);
  const [shortInput, setShortInput] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [questionStartMs, setQuestionStartMs] = useState(Date.now());
  const [hasSpokenCurrent, setHasSpokenCurrent] = useState(false);

  const [answers, setAnswers] = useState<RecordedAnswer[]>([]);
  const [tiebreakerAnswers, setTiebreakerAnswers] = useState<RecordedAnswer[]>([]);
  const [finalRun, setFinalRun] = useState<ExamRunRecord | null>(null);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    onExamActiveChange(
      phase === "round-active" || phase === "round-break" || phase === "tiebreaker-active"
    );
    return () => onExamActiveChange(false);
  }, [phase, onExamActiveChange]);

  const currentRound = activeExam?.rounds[roundIdx];
  const currentQuestion: Question | undefined =
    phase === "round-active" && currentRound
      ? questionMap.get(currentRound.questionIds[qIdx])
      : phase === "tiebreaker-active" && activeExam
        ? questionMap.get(activeExam.tiebreakerQuestionIds[tbIdx])
        : undefined;

  useEffect(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if ((phase !== "round-active" && phase !== "tiebreaker-active") || examMode !== "competition") {
      return;
    }
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [phase, roundIdx, qIdx, tbIdx, examMode]);

  useEffect(() => {
    if (
      examMode === "competition" &&
      secondsLeft === 0 &&
      (phase === "round-active" || phase === "tiebreaker-active") &&
      currentQuestion
    ) {
      commitCurrentAnswer(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  function startExam(exam: RegionalExam) {
    setActiveExam(exam);
    setRoundIdx(0);
    setQIdx(0);
    setTbIdx(0);
    setAnswers([]);
    setTiebreakerAnswers([]);
    setFinalRun(null);
    setMcChoice(null);
    setShortInput("");
    setHasSpokenCurrent(false);
    const firstQ = questionMap.get(exam.rounds[0].questionIds[0]);
    setSecondsLeft(firstQ?.timeSeconds ?? 35);
    setQuestionStartMs(Date.now());
    setPhase("round-active");
  }

  function speakOnce(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (examMode === "competition" && hasSpokenCurrent) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
    setHasSpokenCurrent(true);
  }

  function finalizeExam(allMainAnswers: RecordedAnswer[], allTbAnswers: RecordedAnswer[]) {
    if (!activeExam) return;
    const roundScores: [number, number, number, number] = [0, 0, 0, 0];
    const sectionBreakdown: Record<string, { correct: number; total: number }> = {};
    let totalSec = 0;

    for (const a of allMainAnswers) {
      if (a.correct) roundScores[a.roundNumber - 1]++;
      totalSec += a.secondsSpent;
      const q = questionMap.get(a.questionId);
      if (q) {
        if (!sectionBreakdown[q.sectionId]) {
          sectionBreakdown[q.sectionId] = { correct: 0, total: 0 };
        }
        sectionBreakdown[q.sectionId].total++;
        if (a.correct) sectionBreakdown[q.sectionId].correct++;
      }
    }

    const totalScore = roundScores[0] + roundScores[1] + roundScores[2] + roundScores[3];
    const tbScore = allTbAnswers.filter((a) => a.correct).length;

    const record: ExamRunRecord = {
      id: `run-${Date.now()}`,
      examId: activeExam.id,
      examTitle: activeExam.title,
      mode: examMode,
      completedAt: Date.now(),
      totalScore,
      totalQuestions: allMainAnswers.length,
      roundScores,
      tiebreakerScore: allTbAnswers.length > 0 ? tbScore : undefined,
      tiebreakerTotal: allTbAnswers.length > 0 ? allTbAnswers.length : undefined,
      avgSecondsPerQuestion:
        allMainAnswers.length > 0 ? Math.round(totalSec / allMainAnswers.length) : 0,
      sectionBreakdown,
      answers: allMainAnswers.map((a) => ({
        questionId: a.questionId,
        roundNumber: a.roundNumber,
        userAnswer: a.displayUserAnswer,
        correct: a.correct,
        secondsSpent: a.secondsSpent,
      })),
    };

    setFinalRun(record);
    onCompleteExam(record);
    setPhase("results");
  }

  function commitCurrentAnswer(timedOut = false) {
    if (!currentQuestion || !activeExam) return;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    const rawAnswer =
      currentQuestion.type === "mc"
        ? mcChoice === null
          ? ""
          : String(mcChoice)
        : shortInput.trim();

    const displayUserAnswer =
      !rawAnswer
        ? timedOut
          ? "(Time expired — blank)"
          : "(Skipped)"
        : currentQuestion.type === "mc" && currentQuestion.options && mcChoice !== null
          ? `${String.fromCharCode(65 + mcChoice)}. ${currentQuestion.options[mcChoice]}`
          : rawAnswer;

    const correct = rawAnswer ? gradeQuestion(currentQuestion, rawAnswer) : false;
    const secondsSpent = Math.max(1, Math.round((Date.now() - questionStartMs) / 1000));

    const rec: RecordedAnswer = {
      questionId: currentQuestion.id,
      roundNumber: phase === "tiebreaker-active" ? 5 : roundIdx + 1,
      rawAnswer,
      displayUserAnswer,
      correct,
      secondsSpent,
    };

    setMcChoice(null);
    setShortInput("");
    setHasSpokenCurrent(false);

    if (phase === "tiebreaker-active") {
      const nextTb = [...tiebreakerAnswers, rec];
      setTiebreakerAnswers(nextTb);
      if (tbIdx + 1 >= activeExam.tiebreakerQuestionIds.length) {
        finalizeExam(answers, nextTb);
      } else {
        const nextQ = questionMap.get(activeExam.tiebreakerQuestionIds[tbIdx + 1]);
        setTbIdx((i) => i + 1);
        setSecondsLeft(nextQ?.timeSeconds ?? 45);
        setQuestionStartMs(Date.now());
      }
      return;
    }

    const nextAnswers = [...answers, rec];
    setAnswers(nextAnswers);

    if (currentRound && qIdx + 1 < currentRound.questionIds.length) {
      const nextQ = questionMap.get(currentRound.questionIds[qIdx + 1]);
      setQIdx((i) => i + 1);
      setSecondsLeft(nextQ?.timeSeconds ?? 35);
      setQuestionStartMs(Date.now());
    } else if (roundIdx < 3) {
      setPhase("round-break");
    } else {
      if (activeExam.tiebreakerQuestionIds.length > 0) {
        setPhase("tiebreaker-prompt");
      } else {
        finalizeExam(nextAnswers, []);
      }
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    commitCurrentAnswer(false);
  }

  function beginNextRound() {
    if (!activeExam) return;
    const nextR = roundIdx + 1;
    const firstQ = questionMap.get(activeExam.rounds[nextR].questionIds[0]);
    setRoundIdx(nextR);
    setQIdx(0);
    setMcChoice(null);
    setShortInput("");
    setHasSpokenCurrent(false);
    setSecondsLeft(firstQ?.timeSeconds ?? 35);
    setQuestionStartMs(Date.now());
    setPhase("round-active");
  }

  function beginTiebreaker() {
    if (!activeExam) return;
    const firstTb = questionMap.get(activeExam.tiebreakerQuestionIds[0]);
    setTbIdx(0);
    setMcChoice(null);
    setShortInput("");
    setHasSpokenCurrent(false);
    setSecondsLeft(firstTb?.timeSeconds ?? 45);
    setQuestionStartMs(Date.now());
    setPhase("tiebreaker-active");
  }

  // ===== EXAM LAUNCHER (10 CURATED, 100% SEPARATE MOCK EXAMS — NO GENERATOR) =====
  if (phase === "select") {
    const completedUniqueCount = data.exams.filter((e) => bestScoreByExam.has(e.id)).length;
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                10 Dedicated Full-Length Regional Exams · 450 Unseen Questions
              </span>
              <h2 className="text-2xl font-bold text-slate-900 mt-1">
                Puget Sound Regional Written Mock Exams (#1 – #10)
              </h2>
              <p className="text-sm text-slate-600 mt-1 max-w-3xl">
                Every Mock Exam contains <strong>40 completely unique official-format questions (4 Rounds × 10 Questions) plus 5 dedicated Sudden-Death Tiebreakers</strong> that NEVER appear in Section Practice or in any other Mock Exam. Replicates the {data.eventInfo.dateDisplay} ({data.eventInfo.location}) rules.
              </p>
            </div>
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-center shrink-0">
              <div className="text-2xl font-extrabold text-indigo-700">
                {completedUniqueCount} / {data.exams.length}
              </div>
              <div className="text-[11px] font-bold uppercase text-indigo-900">
                Mock Exams Completed
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setExamMode("competition")}
              className={`text-left p-4 rounded-xl border cursor-pointer ${
                examMode === "competition"
                  ? "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600"
                  : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-indigo-600" />
                  Official In-Person Competition Pace
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                  Recommended
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1.5">
                Strict per-question countdown timer (auto-submits at 0s), Moderator reads question once, Competition Periodic Table &amp; blank scrap paper only.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setExamMode("practice")}
              className={`text-left p-4 rounded-xl border cursor-pointer ${
                examMode === "practice"
                  ? "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600"
                  : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
              }`}
            >
              <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600" />
                Team Coaching Pace (Untimed Discussion)
              </div>
              <p className="text-xs text-slate-600 mt-1.5">
                No auto-timeout so teammates can confer aloud, practice dividing tasks, and submit each written answer together.
              </p>
            </button>
          </div>
        </div>

        {/* 10 Curated Mock Exam Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {data.exams.map((exam) => {
            const best = bestScoreByExam.get(exam.id);
            return (
              <div
                key={exam.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-indigo-300 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider">
                      Mock Exam #{exam.examNumber} · 4 Rounds (40 Qs + 5 TB)
                    </span>
                    {best ? (
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Best: {best.score}/{best.total} ({Math.round((best.score / best.total) * 100)}%)
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        Unseen
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 leading-snug">{exam.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{exam.subtitle}</p>
                  <div className="grid grid-cols-2 gap-1 pt-1 text-[11px] text-slate-600">
                    {exam.rounds.map((r) => (
                      <div key={r.roundNumber} className="truncate">
                        • <strong>R{r.roundNumber}:</strong> {r.title.replace(/^Round \d\s*[—-]\s*/, "")}
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startExam(exam)}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />{" "}
                  {best ? `Retake Mock Exam #${exam.examNumber}` : `Start Mock Exam #${exam.examNumber}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ===== ROUND BREAK SCREEN =====
  if (phase === "round-break" && activeExam && currentRound) {
    const completedRoundAnswers = answers.filter((a) => a.roundNumber === roundIdx + 1);
    const roundCorrect = completedRoundAnswers.filter((a) => a.correct).length;
    const cumulativeCorrect = answers.filter((a) => a.correct).length;
    const nextRound = activeExam.rounds[roundIdx + 1];

    return (
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 shadow-sm text-center space-y-5">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-100 text-indigo-700">
          <Coffee className="w-7 h-7" />
        </div>
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Official Round Break (Rules p. 2)
          </span>
          <h2 className="text-2xl font-bold text-slate-900 mt-1">
            Round {roundIdx + 1} Complete!
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold uppercase">Round {roundIdx + 1} Score</div>
            <div className="text-3xl font-extrabold text-indigo-600 mt-1">{roundCorrect} / 10</div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
            <div className="text-xs text-slate-500 font-semibold uppercase">Cumulative Score</div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              {cumulativeCorrect} / {answers.length}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-left text-xs text-amber-950">
          <strong>Up Next — {nextRound.title}:</strong> {nextRound.description}
          {nextRound.roundNumber === 4 && (
            <p className="mt-1.5 font-semibold text-rose-800">
              Official Tiebreaker Rule: If two teams finish with the same cumulative score, Round 4 scores alone decide the winner!
            </p>
          )}
        </div>

        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={beginNextRound}
            className="px-7 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" /> Begin Round {nextRound.roundNumber}
          </button>
        </div>
      </div>
    );
  }

  // ===== TIEBREAKER PROMPT =====
  if (phase === "tiebreaker-prompt" && activeExam) {
    const cumulativeCorrect = answers.filter((a) => a.correct).length;
    const r4Correct = answers.filter((a) => a.roundNumber === 4 && a.correct).length;

    return (
      <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 shadow-sm text-center space-y-5">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-100 text-amber-700">
          <Award className="w-7 h-7" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">All 4 Official Rounds Completed!</h2>
        <p className="text-sm text-slate-600">
          Preliminary Cumulative Score: <strong className="text-indigo-700">{cumulativeCorrect} / 40</strong>{" "}
          (Round 4 Tiebreaker Score: <strong>{r4Correct} / 10</strong>).
        </p>
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 text-left">
          <strong>Optional Sudden-Death Index-Card Tiebreaker:</strong> Under Official Rules (p. 3), if a tie persists after Round 4 scores, teams answer sudden-death tiebreaker questions on index cards. Practice 5 dedicated tiebreakers for this mock exam now, or skip to your full diagnostic report.
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => finalizeExam(answers, [])}
            className="px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm cursor-pointer"
          >
            Skip &amp; View Diagnostic Report
          </button>
          <button
            type="button"
            onClick={beginTiebreaker}
            className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer"
          >
            Take 5-Question Tiebreaker Round
          </button>
        </div>
      </div>
    );
  }

  // ===== RESULTS DIAGNOSTIC REPORT =====
  if (phase === "results" && finalRun && activeExam) {
    const pct = Math.round((finalRun.totalScore / finalRun.totalQuestions) * 100);
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Official Seattle Regional Scorecard
              </span>
              <h2 className="text-2xl font-bold text-slate-900 mt-0.5">{finalRun.examTitle}</h2>
              <p className="text-xs text-slate-500 mt-1">
                Mode: <strong className="capitalize">{finalRun.mode}</strong> · Avg pace:{" "}
                <strong>{finalRun.avgSecondsPerQuestion}s / question</strong>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-indigo-600 text-white px-6 py-3 text-center">
                <div className="text-3xl font-extrabold">
                  {finalRun.totalScore}/{finalRun.totalQuestions}
                </div>
                <div className="text-[11px] font-semibold text-indigo-100">
                  {pct}% Cumulative
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPhase("select")}
                className="px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                All 10 Mock Exams
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-5">
            {finalRun.roundScores.map((s, i) => (
              <div
                key={i}
                className={`rounded-xl border p-3.5 text-center ${
                  i === 3 ? "bg-amber-50 border-amber-300" : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  Round {i + 1} {i === 3 ? "(Tiebreak)" : ""}
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">{s} / 10</div>
              </div>
            ))}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-center">
              <div className="text-[11px] font-bold uppercase text-indigo-700">Sudden Death</div>
              <div className="text-2xl font-extrabold text-indigo-900 mt-1">
                {finalRun.tiebreakerTotal
                  ? `${finalRun.tiebreakerScore}/${finalRun.tiebreakerTotal}`
                  : "—"}
              </div>
            </div>
          </div>

          <div className="mt-6">
            <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" /> Accuracy by Official Study Guide Section
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {data.sections.map((sec) => {
                const st = finalRun.sectionBreakdown[sec.id];
                if (!st) return null;
                const spct = Math.round((st.correct / st.total) * 100);
                return (
                  <div
                    key={sec.id}
                    className="rounded-xl border border-slate-200 px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-slate-800 truncate pr-2">
                      Sec {sec.roman}: {sec.shortTitle}
                    </span>
                    <span
                      className={`font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        spct >= 80
                          ? "bg-emerald-100 text-emerald-800"
                          : spct >= 50
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {st.correct}/{st.total} ({spct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <h3 className="font-bold text-slate-900">Full 4-Round Written Answer Review</h3>
          {[...answers, ...tiebreakerAnswers].map((ans, idx) => {
            const q = questionMap.get(ans.questionId);
            if (!q) return null;
            return (
              <div
                key={`${ans.questionId}-${idx}`}
                className={`rounded-xl border p-4 text-sm ${
                  ans.correct
                    ? "bg-emerald-50/40 border-emerald-200"
                    : "bg-rose-50/60 border-rose-200"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-bold uppercase text-slate-500">
                    {ans.roundNumber <= 4 ? `Round ${ans.roundNumber}` : "Sudden-Death Tiebreaker"} ·{" "}
                    {q.reference} · {ans.secondsSpent}s
                  </span>
                  <span
                    className={`text-xs font-bold flex items-center gap-1 ${
                      ans.correct ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {ans.correct ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> Correct
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4" /> Missed
                      </>
                    )}
                  </span>
                </div>
                <p className="font-semibold text-slate-900">{q.prompt}</p>
                <div className="mt-1.5 text-xs text-slate-700">
                  Team Answer: <strong>{ans.displayUserAnswer}</strong> · Official Answer:{" "}
                  <strong className="text-emerald-800">{q.displayAnswer}</strong>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{q.explanation}</p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ===== ACTIVE QUESTION SCREEN =====
  if (!currentQuestion || !activeExam) return null;

  const isTiebreaker = phase === "tiebreaker-active";
  const roundTotal = isTiebreaker ? activeExam.tiebreakerQuestionIds.length : 10;
  const displayIndex = isTiebreaker ? tbIdx + 1 : qIdx + 1;
  const lowTime = examMode === "competition" && secondsLeft <= 10;

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
            Mock #{activeExam.examNumber} ·{" "}
            {isTiebreaker
              ? "Sudden-Death Index-Card Tiebreaker"
              : `${currentRound?.title} (Round ${roundIdx + 1} of 4)`}
          </div>
          <div className="text-sm font-bold mt-0.5">
            Question {displayIndex} of {roundTotal} ·{" "}
            <span className="text-amber-300">
              {currentQuestion.type === "mc" ? "Multiple Choice" : "Written Short Answer"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => speakOnce(currentQuestion.prompt)}
            disabled={examMode === "competition" && hasSpokenCurrent}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-indigo-300" />
            {examMode === "competition" && hasSpokenCurrent
              ? "Read Once (Done)"
              : "Moderator Read Aloud"}
          </button>

          <button
            type="button"
            onClick={onOpenCompetitionPeriodicTable}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
          >
            Competition Periodic Table
          </button>

          <button
            type="button"
            onClick={onOpenCompetitionScratchpad}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
          >
            Scrap Paper
          </button>

          {examMode === "competition" ? (
            <div
              className={`px-3.5 py-1.5 rounded-lg font-mono font-bold text-sm flex items-center gap-1.5 ${
                lowTime ? "bg-rose-600 text-white" : "bg-indigo-600 text-white"
              }`}
            >
              <Clock className="w-4 h-4" />
              {secondsLeft}s
            </div>
          ) : (
            <div className="px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-200 text-xs font-semibold">
              Team Coaching Pace
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-10 gap-1.5">
        {Array.from({ length: roundTotal }, (_, i) => (
          <div
            key={i}
            className={`h-2 rounded-full ${
              i < displayIndex - 1
                ? "bg-emerald-500"
                : i === displayIndex - 1
                  ? "bg-indigo-600"
                  : "bg-slate-200"
            }`}
          />
        ))}
      </div>

      <form
        onSubmit={handleFormSubmit}
        className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6"
      >
        {lowTime && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Under 10 seconds remaining — record your team answer now!
          </div>
        )}

        <h3 className="text-xl font-bold text-slate-900 leading-relaxed">
          {displayIndex}. {currentQuestion.prompt}
        </h3>

        {currentQuestion.type === "mc" && currentQuestion.options ? (
          <div className="space-y-3">
            {currentQuestion.options.map((opt, oIdx) => {
              const letter = String.fromCharCode(65 + oIdx);
              const selected = mcChoice === oIdx;
              return (
                <button
                  key={oIdx}
                  type="button"
                  onClick={() => setMcChoice(oIdx)}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border flex items-start gap-3 cursor-pointer ${
                    selected
                      ? "border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600 text-indigo-950 font-semibold"
                      : "border-slate-200 bg-white hover:border-indigo-300"
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                      selected ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {letter}
                  </span>
                  <span className="text-sm sm:text-base leading-snug pt-0.5">{opt}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Official Team Answer Sheet Entry
            </label>
            <input
              type="text"
              value={shortInput}
              onChange={(e) => setShortInput(e.target.value)}
              placeholder="Write your team's final answer here..."
              autoFocus
              className="w-full px-4 py-3.5 rounded-xl border-2 border-slate-300 focus:border-indigo-600 focus:outline-none text-base font-medium text-slate-900"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Exit this Regional Mock Exam without saving?")) {
                setPhase("select");
              }
            }}
            className="text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
          >
            Exit Exam
          </button>

          <button
            type="submit"
            className="px-7 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm cursor-pointer shadow-xs"
          >
            {displayIndex === roundTotal
              ? isTiebreaker
                ? "Submit Final Tiebreaker"
                : `Submit & Finish Round ${roundIdx + 1}`
              : "Lock Answer & Next →"}
          </button>
        </div>
      </form>
    </div>
  );
}
