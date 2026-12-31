import { useState } from "react";
import { Search, Shield, Sparkles, X } from "lucide-react";
import { CATEGORY_LABELS, PERIODIC_ELEMENTS, type ElementInfo } from "../data/periodicTable";

interface PeriodicTableModalProps {
  open: boolean;
  onClose: () => void;
  forceCompetitionMode?: boolean;
}

export function PeriodicTableModal({
  open,
  onClose,
  forceCompetitionMode = false,
}: PeriodicTableModalProps) {
  const [mode, setMode] = useState<"competition" | "study">(
    forceCompetitionMode ? "competition" : "study"
  );
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ElementInfo | null>(null);

  if (!open) return null;

  const activeMode = forceCompetitionMode ? "competition" : mode;
  const query = search.trim().toLowerCase();

  const matches = (el: ElementInfo) => {
    if (!query) return true;
    return (
      el.symbol.toLowerCase() === query ||
      el.name.toLowerCase().includes(query) ||
      String(el.z) === query
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-[1220px] max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
              Official CEF Periodic Table of Elements
              {activeMode === "competition" ? (
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 font-semibold">
                  Competition Mode
                </span>
              ) : (
                <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/25 text-indigo-200 border border-indigo-400/30 font-semibold">
                  Study Mode
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-300">
              {activeMode === "competition"
                ? "Mirrors the official CEF Competition Periodic Table allowed at Seattle Regionals (Atomic #, Symbol, Name, Mass only)."
                : "Color-coded by chemical family with physical state at room temperature — click any element to inspect."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!forceCompetitionMode && (
              <div className="inline-flex rounded-lg bg-slate-800 p-0.5 border border-slate-700 text-xs">
                <button
                  type="button"
                  onClick={() => setMode("competition")}
                  className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 cursor-pointer ${
                    activeMode === "competition"
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" /> Competition
                </button>
                <button
                  type="button"
                  onClick={() => setMode("study")}
                  className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 cursor-pointer ${
                    activeMode === "study"
                      ? "bg-indigo-500 text-white"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" /> Study
                </button>
              </div>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find symbol, name, #..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-400 w-44"
              />
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close Periodic Table"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-auto flex-1">
          {activeMode === "study" && (
            <div className="flex flex-wrap gap-1.5 mb-3 text-[11px]">
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <span
                  key={k}
                  className={`px-2 py-0.5 rounded border font-medium ${v.bg} ${v.border} ${v.text}`}
                >
                  {v.label}
                </span>
              ))}
              <span className="ml-auto text-slate-500 self-center">
                Liquids at RT: <strong className="text-blue-700">Br, Hg</strong> · Gases: <strong className="text-rose-700">H, N, O, F, Cl, Noble Gases</strong>
              </span>
            </div>
          )}

          <div className="min-w-[960px]">
            {/* Group numbers header */}
            <div className="grid grid-cols-18 gap-1 mb-1 text-center text-[10px] font-bold text-slate-400">
              {Array.from({ length: 18 }, (_, i) => (
                <div key={i + 1}>{i + 1}</div>
              ))}
            </div>

            <div className="grid grid-cols-18 gap-1">
              {Array.from({ length: 9 }, (_, rIdx) => {
                const row = rIdx + 1;
                return Array.from({ length: 18 }, (_, cIdx) => {
                  const col = cIdx + 1;
                  const el = PERIODIC_ELEMENTS.find((e) => e.row === row && e.col === col);

                  if (!el) {
                    if (row === 6 && col === 3) {
                      return (
                        <div
                          key={`${row}-${col}`}
                          className="h-14 rounded border border-dashed border-orange-300 bg-orange-50/40 flex items-center justify-center text-[9px] font-semibold text-orange-700"
                        >
                          57–71
                        </div>
                      );
                    }
                    if (row === 7 && col === 3) {
                      return (
                        <div
                          key={`${row}-${col}`}
                          className="h-14 rounded border border-dashed border-pink-300 bg-pink-50/40 flex items-center justify-center text-[9px] font-semibold text-pink-700"
                        >
                          89–103
                        </div>
                      );
                    }
                    return <div key={`${row}-${col}`} className={row === 8 ? "h-14 mt-2" : "h-14"} />;
                  }

                  const cat = CATEGORY_LABELS[el.category];
                  const isMatch = matches(el);
                  const isSelected = selected?.z === el.z;
                  const tileColors =
                    activeMode === "competition"
                      ? "bg-white border-slate-300 text-slate-900 hover:bg-slate-50"
                      : `${cat.bg} ${cat.border} ${cat.text} hover:brightness-95`;

                  return (
                    <button
                      key={el.z}
                      type="button"
                      onClick={() => setSelected(el)}
                      className={`h-14 p-0.5 rounded border flex flex-col justify-between text-left cursor-pointer transition-none ${tileColors} ${
                        row === 8 ? "mt-2" : ""
                      } ${!isMatch ? "opacity-20" : ""} ${
                        isSelected ? "ring-2 ring-indigo-600 ring-offset-1" : ""
                      }`}
                    >
                      <div className="flex justify-between items-start w-full px-0.5">
                        <span className="text-[9px] font-bold leading-none">{el.z}</span>
                        {activeMode === "study" && el.state !== "Solid" && (
                          <span
                            className={`text-[8px] font-extrabold leading-none ${
                              el.state === "Liquid" ? "text-blue-700" : "text-rose-700"
                            }`}
                          >
                            {el.state === "Liquid" ? "L" : "G"}
                          </span>
                        )}
                      </div>
                      <div className="text-center font-bold text-sm leading-none">{el.symbol}</div>
                      <div className="text-center text-[8px] truncate w-full leading-tight opacity-85">
                        {el.name}
                      </div>
                      <div className="text-center text-[7.5px] leading-none opacity-70">{el.mass}</div>
                    </button>
                  );
                });
              })}
            </div>
          </div>

          {selected && (
            <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex flex-col items-center justify-center font-bold">
                  <span className="text-[10px] text-indigo-300 leading-none">{selected.z}</span>
                  <span className="text-lg leading-tight">{selected.symbol}</span>
                </div>
                <div>
                  <div className="font-bold text-slate-900">
                    {selected.name} ({selected.symbol})
                  </div>
                  <div className="text-xs text-slate-600">
                    Atomic Number: <strong>{selected.z}</strong> · Atomic Mass: <strong>{selected.mass} amu</strong> ·
                    Period: <strong>{selected.row <= 7 ? selected.row : selected.row === 8 ? 6 : 7}</strong> ·
                    Group: <strong>{selected.row <= 7 ? selected.col : "f-block"}</strong>
                  </div>
                </div>
              </div>
              {activeMode === "study" && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 font-semibold text-slate-700">
                    Family: {CATEGORY_LABELS[selected.category].label}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 font-semibold text-slate-700">
                    Room Temp: {selected.state}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
