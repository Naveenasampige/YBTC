import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Atom,
  Award,
  BookOpen,
  ClipboardCheck,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  NotebookPen,
} from "lucide-react";
import type { Difficulty, ExamRunRecord, Question, QuestionAttempt, StudentProgressState } from "./types";
import { clearTabSession, restoreTabSession, type UnlockedSession } from "./lib/crypto";
import {
  loadProgress,
  recordExamRun,
  recordQuestionAttempt,
  toggleBookmark,
} from "./lib/progress";
import { LoginGate } from "./components/LoginGate";
import { DashboardView } from "./components/DashboardView";
import { SectionPracticeView } from "./components/SectionPracticeView";
import { RegionalExamView } from "./components/RegionalExamView";
import { CoachPortalView } from "./components/CoachPortalView";
import { PeriodicTableModal } from "./components/PeriodicTableModal";
import { ScratchpadModal } from "./components/ScratchpadModal";

type ActiveTab = "dashboard" | "practice" | "exams" | "coach";

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // Auto-lock after 30 minutes of inactivity

export default function App() {
  const [session, setSession] = useState<UnlockedSession | null>(null);
  const [lockedReason, setLockedReason] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");
  const [progress, setProgress] = useState<StudentProgressState | null>(null);

  // Practice deep-link triggers from Dashboard
  const [practiceLaunchKey, setPracticeLaunchKey] = useState(0);
  const [launchSectionId, setLaunchSectionId] = useState<string | null>(null);
  const [launchDifficulty, setLaunchDifficulty] = useState<Difficulty>("easy");
  const [launchMissedOnly, setLaunchMissedOnly] = useState(false);

  // Tool Modals
  const [periodicOpen, setPeriodicOpen] = useState(false);
  const [periodicCompMode, setPeriodicCompMode] = useState(false);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [examRunning, setExamRunning] = useState(false);

  useEffect(() => {
    restoreTabSession()
      .then((restored) => {
        if (restored) {
          setSession(restored);
          setProgress(loadProgress(restored.profile.userId, restored.profile.displayName));
        }
      })
      .finally(() => setCheckingSession(false));
  }, []);

  const questionMap = useMemo(() => {
    const m = new Map<string, Question>();
    if (session) {
      for (const q of session.data.questions) m.set(q.id, q);
      for (const q of session.data.mockQuestions) m.set(q.id, q);
    }
    return m;
  }, [session]);

  const handleSignOut = useCallback((reason?: string) => {
    clearTabSession();
    setSession(null);
    setProgress(null);
    setActiveTab("dashboard");
    setExamRunning(false);
    setLockedReason(reason || null);
    document.title = "Private Study Portal";
  }, []);

  // Update browser tab title only after cryptographic unlock
  useEffect(() => {
    if (session) {
      document.title = "Puget Sound Team Portal — CEF Challenge Prep";
    } else {
      document.title = "Private Study Portal";
    }
  }, [session]);

  // 30-minute idle auto-lock so unattended laptops automatically wipe in-memory keys
  useEffect(() => {
    if (!session) return;
    let timer = window.setTimeout(() => {
      handleSignOut("Portal automatically locked after 30 minutes of inactivity.");
    }, IDLE_TIMEOUT_MS);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        handleSignOut("Portal automatically locked after 30 minutes of inactivity.");
      }, IDLE_TIMEOUT_MS);
    };

    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "scroll"];
    for (const ev of events) window.addEventListener(ev, resetTimer, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const ev of events) window.removeEventListener(ev, resetTimer);
    };
  }, [session, handleSignOut]);

  function handleUnlocked(unlocked: UnlockedSession) {
    setLockedReason(null);
    setSession(unlocked);
    setProgress(loadProgress(unlocked.profile.userId, unlocked.profile.displayName));
    setActiveTab("dashboard");
  }

  const handleRecordAttempt = useCallback((attempt: QuestionAttempt) => {
    setProgress((prev) => (prev ? recordQuestionAttempt(prev, attempt) : prev));
  }, []);

  const handleToggleBookmark = useCallback((questionId: string) => {
    setProgress((prev) => (prev ? toggleBookmark(prev, questionId) : prev));
  }, []);

  const handleCompleteExam = useCallback(
    (run: ExamRunRecord) => {
      setProgress((prev) => (prev ? recordExamRun(prev, run, questionMap) : prev));
    },
    [questionMap]
  );

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-indigo-200 text-sm font-medium">
        Loading encrypted portal...
      </div>
    );
  }

  if (!session || !progress) {
    return <LoginGate onUnlocked={handleUnlocked} lockedReason={lockedReason} />;
  }

  const isCoach = session.isCryptographicallyVerifiedCoach && session.profile.role === "coach";

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Navigation Shell */}
      <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-slate-900 text-sm sm:text-base truncate">
                Puget Sound CEF Challenge Prep
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {session.profile.displayName} ·{" "}
                <span className="uppercase font-semibold text-indigo-600">
                  {session.profile.role}
                </span>
              </div>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setActiveTab("dashboard")}
              className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                activeTab === "dashboard"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" /> Dashboard
            </button>
            <button
              type="button"
              onClick={() => {
                setLaunchSectionId(null);
                setLaunchMissedOnly(false);
                setPracticeLaunchKey((k) => k + 1);
                setActiveTab("practice");
              }}
              className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                activeTab === "practice"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" /> Section Practice
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("exams")}
              className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                activeTab === "exams"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" /> Regional Mock Exam
            </button>
            {isCoach && (
              <button
                type="button"
                onClick={() => setActiveTab("coach")}
                className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "coach"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Award className="w-3.5 h-3.5" /> Coach Suite
              </button>
            )}
          </nav>

          {/* Tools & Sign Out */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setPeriodicCompMode(examRunning);
                setPeriodicOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Open Official CEF Periodic Table"
            >
              <Atom className="w-4 h-4 text-indigo-600" />
              <span className="hidden sm:inline">Periodic Table</span>
            </button>
            <button
              type="button"
              onClick={() => setScratchOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Open Digital Scrap Paper"
            >
              <NotebookPen className="w-4 h-4 text-amber-600" />
              <span className="hidden lg:inline">Scrap Paper</span>
            </button>
            <button
              type="button"
              onClick={() => handleSignOut()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Lock & Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>

        {/* Mobile Bottom Tab Row inside Header */}
        <div className="md:hidden border-t border-slate-200 px-3 py-1.5 flex items-center justify-around gap-1 bg-slate-50 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setActiveTab("dashboard")}
            className={`px-2.5 py-1.5 rounded-lg ${activeTab === "dashboard" ? "bg-indigo-600 text-white" : "text-slate-600"}`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => {
              setLaunchSectionId(null);
              setLaunchMissedOnly(false);
              setPracticeLaunchKey((k) => k + 1);
              setActiveTab("practice");
            }}
            className={`px-2.5 py-1.5 rounded-lg ${activeTab === "practice" ? "bg-indigo-600 text-white" : "text-slate-600"}`}
          >
            Sections
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("exams")}
            className={`px-2.5 py-1.5 rounded-lg ${activeTab === "exams" ? "bg-indigo-600 text-white" : "text-slate-600"}`}
          >
            Mock Exam
          </button>
          {isCoach && (
            <button
              type="button"
              onClick={() => setActiveTab("coach")}
              className={`px-2.5 py-1.5 rounded-lg ${activeTab === "coach" ? "bg-indigo-600 text-white" : "text-slate-600"}`}
            >
              Coach
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "dashboard" && (
          <DashboardView
            profile={session.profile}
            data={session.data}
            progress={progress}
            onStartSection={(secId, diff) => {
              setLaunchSectionId(secId);
              setLaunchDifficulty(diff);
              setLaunchMissedOnly(false);
              setPracticeLaunchKey((k) => k + 1);
              setActiveTab("practice");
            }}
            onStartMissedDrill={() => {
              setLaunchSectionId(null);
              setLaunchMissedOnly(true);
              setPracticeLaunchKey((k) => k + 1);
              setActiveTab("practice");
            }}
            onGoToExams={() => setActiveTab("exams")}
            onGoToCoach={isCoach ? () => setActiveTab("coach") : undefined}
          />
        )}

        {activeTab === "practice" && (
          <SectionPracticeView
            key={practiceLaunchKey}
            data={session.data}
            progress={progress}
            initialSectionId={launchSectionId}
            initialDifficulty={launchDifficulty}
            missedDrillOnly={launchMissedOnly}
            onRecordAttempt={handleRecordAttempt}
            onToggleBookmark={handleToggleBookmark}
            onOpenPeriodicTable={() => {
              setPeriodicCompMode(false);
              setPeriodicOpen(true);
            }}
            onOpenScratchpad={() => setScratchOpen(true)}
          />
        )}

        {activeTab === "exams" && (
          <RegionalExamView
            data={session.data}
            progress={progress}
            onCompleteExam={handleCompleteExam}
            onOpenCompetitionPeriodicTable={() => {
              setPeriodicCompMode(true);
              setPeriodicOpen(true);
            }}
            onOpenCompetitionScratchpad={() => setScratchOpen(true)}
            onExamActiveChange={setExamRunning}
          />
        )}

        {activeTab === "coach" && isCoach && <CoachPortalView data={session.data} />}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        Private Team Study Portal · Grounded in the Official 2026–2027 CEF You Be The Solution Challenge™ Study Materials &amp; Rules · Not affiliated with or endorsed by CEF.
      </footer>

      {/* Modals */}
      <PeriodicTableModal
        open={periodicOpen}
        onClose={() => setPeriodicOpen(false)}
        forceCompetitionMode={periodicCompMode}
      />
      <ScratchpadModal
        open={scratchOpen}
        onClose={() => setScratchOpen(false)}
        competitionMode={examRunning}
      />
    </div>
  );
}
