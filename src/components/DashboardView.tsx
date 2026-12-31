import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  Flame,
  MapPin,
  Play,
  RotateCcw,
  Star,
  Target,
  Trophy,
} from "lucide-react";
import type { DecryptedVaultData, Difficulty, StudentProgressState, UserProfile } from "../types";
import { computeSectionMastery } from "../lib/progress";

interface DashboardViewProps {
  profile: UserProfile;
  data: DecryptedVaultData;
  progress: StudentProgressState;
  onStartSection: (sectionId: string, difficulty: Difficulty) => void;
  onStartMissedDrill: () => void;
  onGoToExams: () => void;
  onGoToCoach?: () => void;
}

function getDaysUntil(isoDate: string): number {
  const diff = new Date(isoDate).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / 86400000));
}

export function DashboardView({
  profile,
  data,
  progress,
  onStartSection,
  onStartMissedDrill,
  onGoToExams,
  onGoToCoach,
}: DashboardViewProps) {
  const mastery = computeSectionMastery(data.sections, data.questions, progress);
  const totalQs = data.questions.length;
  const sectionQIds = new Set(data.questions.map((q) => q.id));
  const sectionAttempts = Object.values(progress.attempts).filter((a) => sectionQIds.has(a.questionId));
  const totalAttempted = sectionAttempts.length;
  const totalCorrect = sectionAttempts.filter((a) => a.correct).length;
  const readinessPct = totalQs > 0 ? Math.round((totalCorrect / totalQs) * 100) : 0;
  const accuracyPct = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
  const completedMockCount = new Set(progress.examRuns.map((r) => r.examId)).size;

  const daysLeft = getDaysUntil(data.eventInfo.dateISO);

  // Recommend lowest-mastery section to focus on next
  const weakest = [...mastery].sort((a, b) => a.masteryPct - b.masteryPct)[0];
  const recommendedDiff: Difficulty = !weakest
    ? "easy"
    : !weakest.byDifficulty.easy.mastered
      ? "easy"
      : !weakest.byDifficulty.medium.mastered
        ? "medium"
        : "hard";

  function handleExportProgress() {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cef-progress-${profile.username}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Seattle Puget Sound Event Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 shadow-lg border border-indigo-900/50">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-semibold">
              <MapPin className="w-3.5 h-3.5" />
              Inaugural Seattle / Puget Sound In-Person Regional Challenge
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {profile.displayName}
            </h2>
            <p className="text-sm text-indigo-100/85">
              <strong>{data.eventInfo.dateDisplay}</strong> · {data.eventInfo.timeDisplay} ·{" "}
              {data.eventInfo.location} ({data.eventInfo.address})
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-xs text-slate-300">
              <span className="px-2.5 py-1 rounded-lg bg-white/10">
                Format: 4 Rounds × 10 Questions (40 Total, Cumulative)
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/10">
                Written: Multiple Choice + Short Answer
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/10">
                State Score: 40% Regional + 60% Force &amp; Motion Video
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-4 text-center min-w-[120px]">
              <div className="text-3xl font-extrabold text-amber-300">{daysLeft}</div>
              <div className="text-[11px] uppercase tracking-wider text-indigo-200 font-semibold mt-0.5 flex items-center justify-center gap-1">
                <Calendar className="w-3 h-3" /> Days to Seattle
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/30 px-5 py-4 text-center min-w-[120px]">
              <div className="text-3xl font-extrabold text-emerald-300">{readinessPct}%</div>
              <div className="text-[11px] uppercase tracking-wider text-emerald-200 font-semibold mt-0.5">
                Bank Mastery
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip + Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Questions Mastered</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{totalCorrect}</span>
            <span className="text-sm text-slate-500">/ {totalQs} total</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Attempted: {totalAttempted} ({accuracyPct}% accuracy)
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Mock Exams Taken</span>
            <Trophy className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{completedMockCount}</span>
            <span className="text-sm text-slate-500">/ {data.exams.length} mock exams</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {progress.examRuns.length > 0
              ? `Best: ${Math.max(...progress.examRuns.map((r) => r.totalScore))}/40 (${progress.examRuns.length} run${progress.examRuns.length === 1 ? "" : "s"})`
              : "10 unseen 40-Q exams ready!"}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Study Streak</span>
            <Flame className="w-4 h-4 text-orange-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{progress.streakDays}</span>
            <span className="text-sm text-slate-500">day{progress.streakDays === 1 ? "" : "s"}</span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {progress.missedIds.length > 0
              ? `${progress.missedIds.length} missed question${progress.missedIds.length === 1 ? "" : "s"} queued`
              : "Zero missed questions in queue!"}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Quick Actions</span>
            <Target className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="flex flex-col gap-1.5 mt-1">
            <button
              type="button"
              onClick={onGoToExams}
              className="w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" /> Start 4-Round Regional Exam
            </button>
            <button
              type="button"
              onClick={handleExportProgress}
              className="w-full py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export Progress for Coach
            </button>
          </div>
        </div>
      </div>

      {/* Recommended Next Step + Missed Review Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {weakest && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                Recommended Next Drill
              </div>
              <h3 className="text-base font-bold text-slate-900 mt-1">
                Section {weakest.section.roman}: {weakest.section.title}
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Current mastery: <strong>{weakest.masteryPct}%</strong> — start with{" "}
                <strong className="capitalize">{recommendedDiff}</strong> level to climb to Gold!
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStartSection(weakest.section.id, recommendedDiff)}
              className="shrink-0 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <Play className="w-3.5 h-3.5" /> Practice Now
            </button>
          </div>
        )}

        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
              Mistake Recovery Queue
            </div>
            <h3 className="text-base font-bold text-slate-900 mt-1">
              {progress.missedIds.length > 0
                ? `${progress.missedIds.length} Questions to Re-Master`
                : "All Caught Up!"}
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              {progress.missedIds.length > 0
                ? "Automatically drills every question you missed in practice or Regional Mock Exams."
                : "Missed questions from any quiz or exam appear here for targeted review."}
            </p>
          </div>
          {progress.missedIds.length > 0 ? (
            <button
              type="button"
              onClick={onStartMissedDrill}
              className="shrink-0 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Drill Missed
            </button>
          ) : onGoToCoach ? (
            <button
              type="button"
              onClick={onGoToCoach}
              className="shrink-0 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <Award className="w-3.5 h-3.5" /> Open Coach Suite
            </button>
          ) : null}
        </div>
      </div>

      {/* 11-Section Easy -> Medium -> Hard Mastery Ladder */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600" />
              Official 2026–2027 Study Guide Mastery (Sections I–XI)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click Easy, Medium, or Hard inside any section to climb from fundamentals to Seattle Regional Championship level. Earn 80%+ in a tier for a gold star!
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {mastery.map((m) => (
            <div
              key={m.section.id}
              className="rounded-xl border border-slate-200 p-4 hover:border-indigo-300 bg-slate-50/40 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                      Section {m.section.roman} · {m.section.pages}
                    </span>
                    <h4 className="font-bold text-slate-900 text-sm leading-snug mt-0.5">
                      {m.section.title}
                    </h4>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                    {m.masteryPct}%
                  </span>
                </div>

                {/* Progress bar */}
                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden mt-2.5">
                  <div
                    className="h-full bg-indigo-600 rounded-full"
                    style={{ width: `${m.masteryPct}%` }}
                  />
                </div>
              </div>

              {/* Easy / Medium / Hard direct launch pills */}
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {(["easy", "medium", "hard"] as Difficulty[]).map((diff) => {
                  const d = m.byDifficulty[diff];
                  const colors =
                    diff === "easy"
                      ? "bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-900"
                      : diff === "medium"
                        ? "bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900"
                        : "bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-900";
                  return (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => onStartSection(m.section.id, diff)}
                      className={`px-2 py-1.5 rounded-lg border text-center cursor-pointer ${colors}`}
                    >
                      <div className="text-[11px] font-bold capitalize flex items-center justify-center gap-0.5">
                        {d.mastered && <Star className="w-3 h-3 fill-amber-400 text-amber-500" />}
                        {diff}
                      </div>
                      <div className="text-[10px] opacity-80">
                        {d.correct}/{d.total}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Regional Mock Exam Runs */}
      {progress.examRuns.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            Recent 4-Round Regional Mock Exam History
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Exam</th>
                  <th className="py-2 pr-3">Mode</th>
                  <th className="py-2 pr-3">R1 / R2 / R3 / R4</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2">Avg Pace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {progress.examRuns.slice(0, 8).map((run) => (
                  <tr key={run.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 text-slate-600">
                      {new Date(run.completedAt).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{run.examTitle}</td>
                    <td className="py-2.5 pr-3 capitalize text-slate-600">{run.mode}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-700">
                      {run.roundScores.join(" · ")}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-indigo-700">
                      {run.totalScore}/{run.totalQuestions} ({Math.round((run.totalScore / run.totalQuestions) * 100)}%)
                    </td>
                    <td className="py-2.5 text-slate-600">{run.avgSecondsPerQuestion}s/q</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
