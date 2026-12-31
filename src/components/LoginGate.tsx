import React, { useEffect, useState } from "react";
import { Eye, EyeOff, FlaskConical, KeyRound, Lock, ShieldCheck, User } from "lucide-react";
import { fetchEncryptedVault, unlockVaultWithCredentials, type UnlockedSession } from "../lib/crypto";

interface LoginGateProps {
  onUnlocked: (session: UnlockedSession) => void;
}

export function LoginGate({ onUnlocked }: LoginGateProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberInTab, setRememberInTab] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vaultMeta, setVaultMeta] = useState<{ teamName: string; season: string; accountCount: number } | null>(null);

  useEffect(() => {
    fetchEncryptedVault()
      .then((v) => setVaultMeta(v.meta))
      .catch(() => {
        setError("Unable to locate the encrypted team vault. Please contact your Team Coordinator.");
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await unlockVaultWithCredentials(username, password, rememberInTab);
      onUnlocked(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid username or password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 mb-3 shadow-lg">
            <FlaskConical className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            {vaultMeta?.teamName || "Private Team Study Portal"}
          </h1>
          <p className="text-sm text-indigo-200/80 mt-1">
            {vaultMeta ? `${vaultMeta.season} Regional Written Challenge Prep` : "Authorized Team Access Only"}
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
          <div className="bg-slate-900 px-6 py-4 flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              <span>AES-256-GCM Encrypted Vault</span>
            </div>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              Private Access
            </span>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <p className="text-sm text-slate-600">
              Sign in with your assigned team username and password to decrypt the study sections, Easy-to-Hard drills, and Seattle Regional Mock Exams.
            </p>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800 font-medium"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="cef-username" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="cef-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your team username"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cef-password" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="cef-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your team password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 select-none cursor-pointer">
              <input
                type="checkbox"
                checked={rememberInTab}
                onChange={(e) => setRememberInTab(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Keep unlocked in this browser tab until closed (recommended for practice)
            </label>

            <button
              type="submit"
              disabled={loading || !vaultMeta}
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold text-sm shadow-md cursor-pointer flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {loading ? "Verifying & Decrypting Vault..." : "Unlock Team Portal"}
            </button>
          </form>

          <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 text-xs text-slate-500 space-y-1">
            <p className="font-medium text-slate-700">Privacy & Security Notice</p>
            <p>
              All quiz questions, answer keys, and team rosters are encrypted with PBKDF2-SHA256 (310,000 iterations) + AES-256-GCM and never exposed publicly or indexed by search engines.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
