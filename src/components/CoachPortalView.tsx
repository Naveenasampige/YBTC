import React, { useMemo, useState } from "react";
import {
  FileText,
  KeyRound,
  Printer,
  Search,
  Upload,
  Users,
} from "lucide-react";
import type {
  DecryptedVaultData,
  Difficulty,
  Question,
  StudentProgressState,
} from "../types";
import { computeSectionMastery } from "../lib/progress";

interface CoachPortalViewProps {
  data: DecryptedVaultData;
}

type PrintMode = "none" | "student-packet" | "blank-sheet" | "judge-key";

export function CoachPortalView({ data }: CoachPortalViewProps) {
  const [tab, setTab] = useState<"bank" | "print" | "team" | "logistics">("bank");
  const [search, setSearch] = useState("");
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [bankFilter, setBankFilter] = useState<"all" | "section" | "mock">("all");
  const [diffFilter, setDiffFilter] = useState<Difficulty | "all">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "mc" | "short">("all");

  // Print packet state
  const [selectedPrintExamId, setSelectedPrintExamId] = useState<string>(
    data.exams[0]?.id || "regional-mock-1"
  );
  const [printMode, setPrintMode] = useState<PrintMode>("student-packet");

  // Imported student progress snapshots
  const [importedStudents, setImportedStudents] = useState<StudentProgressState[]>([]);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const allQuestions = useMemo(
    () => [...data.questions, ...data.mockQuestions],
    [data.questions, data.mockQuestions]
  );

  const questionMap = useMemo(() => {
    const m = new Map<string, Question>();
    for (const q of allQuestions) m.set(q.id, q);
    return m;
  }, [allQuestions]);

  const filteredQuestions = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return allQuestions.filter((q) => {
      if (bankFilter !== "all" && q.bank !== bankFilter) return false;
      if (sectionFilter !== "all" && q.sectionId !== sectionFilter) return false;
      if (diffFilter !== "all" && q.difficulty !== diffFilter) return false;
      if (typeFilter !== "all" && q.type !== typeFilter) return false;
      if (qLower) {
        const hay = `${q.id} ${q.prompt} ${q.displayAnswer} ${q.explanation} ${q.reference}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [allQuestions, bankFilter, search, sectionFilter, diffFilter, typeFilter]);

  const selectedExam = data.exams.find((e) => e.id === selectedPrintExamId) || data.exams[0];

  function handleImportFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImportMsg(null);

    const MAX_FILE_BYTES = 512 * 1024; // 512 KB cap to prevent memory DoS
    const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

    Array.from(files).slice(0, 20).forEach((file) => {
      if (file.size > MAX_FILE_BYTES) {
        setImportMsg(`Skipped ${file.name}: exceeds 512 KB maximum size.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result), (key, value) =>
            FORBIDDEN_KEYS.has(key) ? undefined : value
          ) as Partial<StudentProgressState>;

          const validUserId =
            typeof parsed.userId === "string" &&
            parsed.userId.trim().length > 0 &&
            parsed.userId.length <= 64;
          const validName =
            typeof parsed.displayName === "string" &&
            parsed.displayName.trim().length > 0 &&
            parsed.displayName.length <= 80;
          const validAttempts =
            parsed.attempts !== null &&
            typeof parsed.attempts === "object" &&
            !Array.isArray(parsed.attempts);
          const validExamRuns = Array.isArray(parsed.examRuns);

          if (!validUserId || !validName || !validAttempts || !validExamRuns) {
            setImportMsg(`Skipped ${file.name}: failed strict progress schema validation.`);
            return;
          }

          const sanitized: StudentProgressState = {
            userId: parsed.userId!.trim(),
            displayName: parsed.displayName!.trim().slice(0, 80),
            updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
            attempts: parsed.attempts!,
            history: Array.isArray(parsed.history) ? parsed.history.slice(0, 500) : [],
            examRuns: parsed.examRuns!.slice(0, 50),
            missedIds: Array.isArray(parsed.missedIds)
              ? parsed.missedIds.filter((id): id is string => typeof id === "string").slice(0, 1000)
              : [],
            bookmarkedIds: Array.isArray(parsed.bookmarkedIds)
              ? parsed.bookmarkedIds.filter((id): id is string => typeof id === "string").slice(0, 1000)
              : [],
            streakDays: typeof parsed.streakDays === "number" ? Math.max(0, parsed.streakDays) : 0,
            lastActiveDate: typeof parsed.lastActiveDate === "string" ? parsed.lastActiveDate.slice(0, 20) : "",
          };

          setImportedStudents((prev) => {
            const without = prev.filter((p) => p.userId !== sanitized.userId);
            return [...without, sanitized];
          });
          setImportMsg(`Loaded verified progress report for ${sanitized.displayName}.`);
        } catch {
          setImportMsg(`Error reading ${file.name}: invalid JSON.`);
        }
      };
      reader.readAsText(file);
    });
  }

  function triggerPrint(mode: PrintMode) {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
    }, 100);
  }

  return (
    <div className="space-y-6">
      {/* Coach Sub-Nav (hidden when printing) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Coordinator-Only Workspace
          </span>
          <h2 className="text-xl font-bold text-slate-900">Coach &amp; Team Coordinator Suite</h2>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-bold">
          {(
            [
              { id: "bank", label: `Answer Key (${allQuestions.length})`, icon: KeyRound },
              { id: "print", label: "Printable Paper Tests", icon: Printer },
              { id: "team", label: "Team Progress Matrix", icon: Users },
              { id: "logistics", label: "Seattle Rules & Accounts", icon: FileText },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer ${
                  tab === item.id
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: MASTER ANSWER KEY */}
      {tab === "bank" && (
        <div className="no-print bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search question, answer, page..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <select
              value={bankFilter}
              onChange={(e) => setBankFilter(e.target.value as "all" | "section" | "mock")}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
            >
              <option value="all">Both Banks ({allQuestions.length})</option>
              <option value="section">Section Practice ({data.questions.length})</option>
              <option value="mock">10 Mock Exams ({data.mockQuestions.length})</option>
            </select>

            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
            >
              <option value="all">All 11 Official Sections</option>
              {data.sections.map((s) => (
                <option key={s.id} value={s.id}>
                  Sec {s.roman}: {s.title}
                </option>
              ))}
            </select>

            <select
              value={diffFilter}
              onChange={(e) => setDiffFilter(e.target.value as Difficulty | "all")}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Difficulties</option>
              <option value="easy">Easy (Foundations)</option>
              <option value="medium">Medium (Regional Core)</option>
              <option value="hard">Hard (Championship/Tiebreaker)</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "all" | "mc" | "short")}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Question Types</option>
              <option value="mc">Multiple Choice</option>
              <option value="short">Written Short Answer</option>
            </select>
          </div>

          <div className="text-xs text-slate-500">
            Showing <strong>{filteredQuestions.length}</strong> of {allQuestions.length} encrypted questions
          </div>

          <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
            {filteredQuestions.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5 bg-slate-50/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-indigo-700">{q.id}</span>
                    <span className="uppercase font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px]">
                      {q.difficulty}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold text-[10px]">
                      {q.type === "mc" ? "MC" : "Short Answer"}
                    </span>
                    <span className="text-slate-500">{q.reference}</span>
                  </div>
                  <span className="text-slate-500">{q.timeSeconds}s target</span>
                </div>
                <p className="text-sm font-semibold text-slate-900">{q.prompt}</p>
                {q.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-slate-700 pt-1">
                    {q.options.map((opt, idx) => (
                      <div
                        key={idx}
                        className={idx === q.correctIndex ? "font-bold text-emerald-700" : ""}
                      >
                        {String.fromCharCode(65 + idx)}. {opt}
                      </div>
                    ))}
                  </div>
                )}
                <div className="pt-1 text-emerald-800 font-bold">
                  Official Answer: {q.displayAnswer}
                </div>
                <p className="text-slate-600">{q.explanation}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: PRINTABLE PAPER TESTS FOR IN-PERSON SEATTLE PRACTICE */}
      {tab === "print" && selectedExam && (
        <div className="space-y-4">
          <div className="no-print bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              In-Person Paper &amp; Pencil Practice Pack Generator
            </h3>
            <p className="text-xs text-slate-600">
              Because the {data.eventInfo.dateDisplay} Regional Challenge is an <strong>in-person written event</strong> using paper answer sheets, use these buttons to print clean packets for live table drills with your 3–4 teammates!
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedPrintExamId}
                onChange={(e) => setSelectedPrintExamId(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
              >
                {data.exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => triggerPrint("student-packet")}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Student Question Packet (4 Rounds)
              </button>

              <button
                type="button"
                onClick={() => triggerPrint("blank-sheet")}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Blank Official Team Answer Sheet
              </button>

              <button
                type="button"
                onClick={() => triggerPrint("judge-key")}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Judge Answer Key &amp; Explanations
              </button>
            </div>
          </div>

          {/* Printable Preview Container */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
            <div className="border-b-2 border-slate-900 pb-3 mb-5 flex justify-between items-end">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  2026–2027 Seattle / Puget Sound Regional Challenge Practice
                </div>
                <h1 className="text-xl font-bold text-slate-900">{selectedExam.title}</h1>
              </div>
              <div className="text-right text-xs font-bold uppercase text-indigo-700">
                {printMode === "student-packet"
                  ? "Student Question Packet"
                  : printMode === "blank-sheet"
                    ? "Official-Style Team Answer Sheet"
                    : "Confidential Judge Answer Key"}
              </div>
            </div>

            {printMode === "blank-sheet" && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4 text-xs border border-slate-400 p-3 rounded">
                  <div>Team Name: _______________________________</div>
                  <div>Date: ______________________</div>
                  <div className="col-span-2">
                    Teammates (3–4): 1. ______________ 2. ______________ 3. ______________ 4. ______________
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-6">
                  {selectedExam.rounds.map((r) => (
                    <div key={r.roundNumber} className="border border-slate-400 rounded p-3 print-avoid-break">
                      <div className="font-bold text-sm border-b border-slate-300 pb-1 mb-2 flex justify-between">
                        <span>Round {r.roundNumber} {r.roundNumber === 4 ? "(Tiebreaker)" : ""}</span>
                        <span>Score: ___ / 10</span>
                      </div>
                      <div className="space-y-2.5 text-xs">
                        {Array.from({ length: 10 }, (_, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <span className="font-bold w-6">{i + 1}.</span>
                            <div className="flex-1 border-b border-slate-400 h-5" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="border border-slate-400 rounded p-3 text-xs flex justify-between font-bold">
                  <span>Sudden-Death Tiebreaker Cards: TB1: _______ | TB2: _______ | TB3: _______</span>
                  <span>CUMULATIVE TOTAL: _____ / 40</span>
                </div>
              </div>
            )}

            {printMode === "student-packet" && (
              <div className="space-y-8">
                {selectedExam.rounds.map((r, rIdx) => (
                  <div key={r.roundNumber} className={rIdx > 0 ? "print-page-break space-y-4" : "space-y-4"}>
                    <div className="border-b border-slate-300 pb-1.5">
                      <h2 className="text-base font-bold text-slate-900">{r.title}</h2>
                      <p className="text-xs text-slate-600">{r.description}</p>
                    </div>
                    <ol className="space-y-4 text-sm">
                      {r.questionIds.map((qid, i) => {
                        const q = questionMap.get(qid);
                        if (!q) return null;
                        return (
                          <li key={qid} className="print-avoid-break space-y-1.5">
                            <div className="font-semibold text-slate-900">
                              {i + 1}. {q.prompt}{" "}
                              <span className="text-[11px] font-normal text-slate-500">
                                ({q.type === "mc" ? "MC" : "Short Answer"} · {q.timeSeconds}s)
                              </span>
                            </div>
                            {q.options ? (
                              <div className="grid grid-cols-2 gap-1 pl-5 text-xs text-slate-800">
                                {q.options.map((opt, oi) => (
                                  <div key={oi}>
                                    <strong>{String.fromCharCode(65 + oi)}.</strong> {opt}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="pl-5 pt-2 text-xs text-slate-500">
                                Written Answer: ____________________________________________________
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                ))}
              </div>
            )}

            {printMode === "judge-key" && (
              <div className="space-y-6">
                {selectedExam.rounds.map((r) => (
                  <div key={r.roundNumber} className="space-y-2 print-avoid-break">
                    <h2 className="text-sm font-bold bg-slate-100 px-3 py-1.5 rounded">
                      {r.title}
                    </h2>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-300 text-left text-slate-500">
                          <th className="py-1 w-8">#</th>
                          <th className="py-1 w-1/4">Official Answer</th>
                          <th className="py-1">Explanation &amp; Reference</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {r.questionIds.map((qid, i) => {
                          const q = questionMap.get(qid);
                          if (!q) return null;
                          return (
                            <tr key={qid}>
                              <td className="py-1.5 font-bold align-top">{i + 1}</td>
                              <td className="py-1.5 font-bold text-emerald-800 align-top pr-2">
                                {q.type === "mc" && typeof q.correctIndex === "number"
                                  ? `${String.fromCharCode(65 + q.correctIndex)} — `
                                  : ""}
                                {q.displayAnswer}
                              </td>
                              <td className="py-1.5 text-slate-700 align-top">
                                {q.explanation} <em>({q.reference})</em>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TEAM PROGRESS MATRIX */}
      {tab === "team" && (
        <div className="no-print bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Team Readiness Matrix</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Have each kid click <strong>&ldquo;Export Progress for Coach&rdquo;</strong> on their Dashboard and send you their `.json` file. Upload multiple files here to compare mastery side-by-side across all 11 Study Guide sections!
              </p>
            </div>
            <label className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4" /> Import Student JSON Files
              <input
                type="file"
                accept=".json,application/json"
                multiple
                onChange={handleImportFiles}
                className="hidden"
              />
            </label>
          </div>

          {importMsg && (
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-2.5 text-xs font-semibold text-indigo-900">
              {importMsg}
            </div>
          )}

          {importedStudents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              No student progress snapshots imported yet. Because this site is 100% static and privacy-first (no cloud database tracking children), progress stays on each student&apos;s device until exported for the Coach.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Section</th>
                    {importedStudents.map((st) => (
                      <th key={st.userId} className="py-2 px-3 text-center">
                        <div className="font-bold text-slate-900">{st.displayName}</div>
                        <div className="text-[10px] font-normal">
                          Best Sim:{" "}
                          {st.examRuns.length > 0
                            ? `${Math.max(...st.examRuns.map((r) => r.totalScore))}/40`
                            : "—"}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.sections.map((sec) => (
                    <tr key={sec.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-800">
                        Sec {sec.roman}: {sec.shortTitle}
                      </td>
                      {importedStudents.map((st) => {
                        const m = computeSectionMastery([sec], data.questions, st)[0];
                        return (
                          <td key={st.userId} className="py-2.5 px-3 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full font-bold ${
                                m.masteryPct >= 80
                                  ? "bg-emerald-100 text-emerald-800"
                                  : m.masteryPct >= 40
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {m.masteryPct}%
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SEATTLE EVENT LOGISTICS & ACCOUNT MANAGEMENT */}
      {tab === "logistics" && (
        <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs text-slate-700">
            <h3 className="text-base font-bold text-slate-900">
              2026–2027 Seattle / Puget Sound Regional Logistics
            </h3>
            <ul className="space-y-2">
              <li>
                <strong>Event:</strong> {data.eventInfo.name}
              </li>
              <li>
                <strong>Date &amp; Time:</strong> {data.eventInfo.dateDisplay} ({data.eventInfo.timeDisplay})
              </li>
              <li>
                <strong>Venue:</strong> {data.eventInfo.location}, {data.eventInfo.address}
              </li>
              <li>
                <strong>Presenter / Organizer:</strong> {data.eventInfo.presenter} · {data.eventInfo.organizer}
              </li>
              <li>
                <strong>Video Submission Deadline:</strong> {data.eventInfo.videoDueDate}
              </li>
              <li>
                <strong>2026–27 Video Theme (60% of State Score):</strong> {data.eventInfo.videoTheme}
              </li>
              <li>
                <strong>National Challenge (Top 5 State Winners):</strong> {data.eventInfo.nationalDate}
              </li>
            </ul>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-950">
              <strong>In-Person Event Conduct Checklist (Official Rules p. 4):</strong>
              <ul className="list-disc pl-4 mt-1 space-y-0.5">
                <li>Teams of 3–4 students (Grades 5–8, under age 15 before July 1, 2026).</li>
                <li>NO cell phones, smartwatches, or study guides during rounds or breaks.</li>
                <li>ONLY CEF-distributed Competition Periodic Table &amp; Organizer scrap paper allowed.</li>
                <li>Audience members may NOT record questions or approach judges during/after scoring.</li>
              </ul>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs text-slate-700">
            <h3 className="text-base font-bold text-slate-900">
              Configured Team Accounts ({data.rosterSummary.length})
            </h3>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {data.rosterSummary.map((acc) => (
                <div key={acc.userId} className="px-3.5 py-2.5 flex items-center justify-between bg-slate-50/40">
                  <div>
                    <span className="font-mono font-bold text-slate-900">{acc.username}</span>{" "}
                    <span className="text-slate-500">· {acc.displayName}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                      acc.role === "coach"
                        ? "bg-indigo-100 text-indigo-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {acc.role}
                  </span>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-slate-900 text-slate-200 p-3.5 font-mono text-[11px] space-y-1.5">
              <div className="text-indigo-300 font-bold"># Add/change passwords locally &amp; re-encrypt:</div>
              <div>npm run vault:accounts -- passwd &lt;username&gt; &lt;NewStrongPassword&gt;</div>
              <div>npm run vault:accounts -- add &lt;username&gt; &lt;StrongPassword&gt; student &quot;Student Name&quot; &quot;Grade 7&quot;</div>
              <div>git add public/vault.enc.json &amp;&amp; git commit -m &quot;Update vault&quot; &amp;&amp; git push</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
