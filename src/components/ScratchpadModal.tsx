import { useState } from "react";
import { Eraser, NotebookPen, X } from "lucide-react";

interface ScratchpadModalProps {
  open: boolean;
  onClose: () => void;
  competitionMode?: boolean;
}

export function ScratchpadModal({
  open,
  onClose,
  competitionMode = false,
}: ScratchpadModalProps) {
  const [notes, setNotes] = useState("");

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <NotebookPen className="w-4 h-4 text-amber-300" />
            <h2 className="font-bold text-sm">Digital Scrap Paper</h2>
            {competitionMode && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                Competition Rule: Blank Paper Only
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotes("")}
              className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" /> Clear
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close Scrap Paper"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          {!competitionMode && (
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 text-xs text-indigo-900">
              <strong>Practice Formula Strip (hidden during Competition Exams):</strong> D = m / V · K = °C + 273.15 · °C = 5/9(°F − 32) · Neutrons = A − Z · Half-life: N = N₀(1/2)ⁿ
            </div>
          )}
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={12}
            placeholder="Work out density, balancing equations, half-life steps, ionic charge criss-cross, or unit conversions here..."
            className="w-full rounded-xl border border-slate-300 bg-amber-50/30 p-3.5 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <p className="text-[11px] text-slate-500">
            At the Seattle in-person Regional Challenge, Challenge Organizers provide blank scrap paper and the CEF Competition Periodic Table (no calculators or study notes).
          </p>
        </div>
      </div>
    </div>
  );
}
