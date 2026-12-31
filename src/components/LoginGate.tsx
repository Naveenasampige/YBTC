import React, { useEffect, useState } from "react";
import { Clock, Eye, EyeOff, KeyRound, Lock, ShieldCheck, User } from "lucide-react";
import { fetchEncryptedVault, unlockVaultWithCredentials, type UnlockedSession } from "../lib/crypto";

interface LoginGateProps {
  onUnlocked: (session: UnlockedSession) => void;
  lockedReason?: string | null;
}

const MAX_FREE_ATTEMPTS = 3;

export function LoginGate({ onUnlocked, lockedReason = null }: LoginGateProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // Default OFF for maximum security on shared devices (pure in-memory session)
  const [rememberInTab, setRememberInTab] = useState(false);
  const [loading, setLoading] = useState(false);
  const [vaultReady, setVaultReady] = useState(false);
  const [error, setError] = useState<string | null>(lockedReason);

  // Exponential client-side cooldown against casual/shared-device guessing
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  useEffect(() => {
    fetchEncryptedVault()
      .then(() => setVaultReady(true))
      .catch(() => {
        setError("Unable to load encrypted vault. Please contact your Team Coordinator.");
      });
  }, []);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownLeft(rem);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (cooldownLeft > 0) return;

    setError(null);
    setLoading(true);
    try {
      const session = await unlockVaultWithCredentials(username, password, rememberInTab);
      setFailedAttempts(0);
      setPassword("");
      onUnlocked(session);
    } catch (err) {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= MAX_FREE_ATTEMPTS) {
        const delaySec = Math.min(60, 5 * Math.pow(3, nextFails - MAX_FREE_ATTEMPTS));
        setCooldownUntil(Date.now() + delaySec * 1000);
        setError(
          `Invalid username or password. Too many failed attempts — please wait ${delaySec}s before trying again.`
        );
      } else {
        setError(err instanceof Error ? err.message : "Invalid username or password.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 mb-3 shadow-lg">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Private Study Portal
          </h1>
          <p className="text-sm text-indigo-200/80 mt-1">
            Authorized Team Access Only
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
          <div className="bg-slate-900 px-6 py-4 flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              <span>AES-256-GCM · 600k PBKDF2</span>
            </div>
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              Zero-Knowledge Gate
            </span>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <p className="text-sm text-slate-600">
              Enter your assigned username and passphrase to decrypt your workspace locally in memory.
            </p>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800 font-medium flex items-start gap-2"
              >
                {cooldownLeft > 0 && <Clock className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />}
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="portal-username" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="portal-username"
                  type="text"
                  autoComplete="username"
                  spellCheck={false}
                  required
                  disabled={loading || cooldownLeft > 0}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm disabled:bg-slate-100"
                />
              </div>
            </div>

            <div>
              <label htmlFor="portal-password" className="block text-sm font-semibold text-slate-700 mb-1.5">
                Passphrase
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="portal-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={loading || cooldownLeft > 0}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter passphrase"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm disabled:bg-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label={showPassword ? "Hide passphrase" : "Show passphrase"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-600 select-none cursor-pointer">
              <input
                type="checkbox"
                checked={rememberInTab}
                onChange={(e) => setRememberInTab(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 mt-0.5"
              />
              <span>
                Keep unlocked across refreshes in this tab (leave unchecked on shared computers)
              </span>
            </label>

            <button
              type="submit"
              disabled={loading || !vaultReady || cooldownLeft > 0}
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold text-sm shadow-md cursor-pointer flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {cooldownLeft > 0
                ? `Locked — Wait ${cooldownLeft}s`
                : loading
                  ? "Verifying Credentials..."
                  : "Unlock Portal"}
            </button>
          </form>

          <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 text-xs text-slate-500 space-y-1">
            <p className="font-medium text-slate-700">Security Controls</p>
            <p>
              Constant-time PBKDF2-HMAC-SHA256 (600,000 iterations), dual-key AES-256-GCM role isolation, strict Content Security Policy, automatic 30-minute idle lock, and zero search-engine indexing.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
