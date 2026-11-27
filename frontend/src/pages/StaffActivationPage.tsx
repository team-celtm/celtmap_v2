import React, { useState, useMemo } from "react";
import { api } from "../lib/api";
import CeltmLogo from "../components/CeltmLogo";
import {
  GraduationCap,
  ShieldCheck,
  UserCheck,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Sparkles,
} from "lucide-react";

export function StaffActivationPage() {
  const searchParams = useMemo(() => new URLSearchParams(location.search), []);
  const token = searchParams.get("token") || "";
  const initialName = searchParams.get("name") || "";

  const [name, setName] = useState(initialName);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const passwordValid = password.length >= 12;
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const formValid = name.trim().length >= 2 && passwordValid && passwordsMatch && Boolean(token);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setIsError(true);
      setMessage("Activation token is missing. Please click the full link received in your invitation email.");
      return;
    }
    if (!passwordsMatch) {
      setIsError(true);
      setMessage("Passwords do not match. Please re-enter.");
      return;
    }
    if (!passwordValid) {
      setIsError(true);
      setMessage("Password must be at least 12 characters long.");
      return;
    }

    setBusy(true);
    setIsError(false);
    setMessage("");

    try {
      const response = await api<{ message: string }>("/staff/activate", {
        method: "POST",
        body: JSON.stringify({ token, name: name.trim(), password }),
      });
      setMessage(response.message || "Your faculty credentials have been initialized successfully.");
      setPassword("");
      setConfirmPassword("");
      setDone(true);
    } catch (err) {
      setIsError(true);
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-background text-on-surface p-4 sm:p-6 lg:p-8 flex items-center justify-center relative overflow-hidden font-sans">
      {/* Ambient background glow blooms */}
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-purple-600/15 dark:bg-purple-900/20 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-indigo-600/15 dark:bg-indigo-900/20 blur-3xl pointer-events-none" />

      <div className="w-full max-w-xl relative z-10">
        <div className="rounded-[2.5rem] p-8 sm:p-10 bg-surface-container-lowest/90 dark:bg-[#121216]/95 backdrop-blur-2xl border border-outline-variant/30 dark:border-white/10 shadow-2xl space-y-6">
          {/* Header Brand & Badge */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="flex items-center gap-3">
              <CeltmLogo compact className="h-9 w-9" />
              <span className="font-headline font-bold text-xl tracking-tight text-on-surface">
                CELTM Academic Platform
              </span>
            </div>

            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 text-xs font-semibold border border-purple-500/25">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Faculty Access Activation</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-on-surface tracking-tight">
              {done ? "Account Activated" : "Setup Faculty Credentials"}
            </h1>

            <p className="text-xs sm:text-sm text-on-surface-variant max-w-md font-medium">
              {done
                ? "Your faculty profile is ready. Follow the confirmation steps below to log in."
                : "You have been invited to join your institution's academic team. Configure your faculty identity and sovereign credentials below."}
            </p>
          </div>

          {!token && !done && (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs space-y-1">
              <div className="flex items-center gap-2 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>Missing Activation Token</span>
              </div>
              <p>
                The security token is missing from your link. Please open the exact invitation URL sent to your institution email.
              </p>
            </div>
          )}

          {message && (
            <div
              className={`p-4 rounded-2xl border text-xs flex items-start gap-3 ${
                isError
                  ? "bg-red-500/15 border-red-500/30 text-red-700 dark:text-red-300"
                  : "bg-emerald-500/15 border-emerald-500/30 text-emerald-800 dark:text-emerald-200"
              }`}
            >
              {isError ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              )}
              <div className="space-y-1 leading-relaxed">
                <p className="font-semibold">{isError ? "Activation Notice" : "Success"}</p>
                <p>{message}</p>
              </div>
            </div>
          )}

          {done ? (
            <div className="space-y-4 pt-2">
              <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
                  <UserCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>Profile Provisioned as: {name}</span>
                </div>
                <p className="text-xs text-on-surface-variant">
                  If your institutional domain requires email confirmation, a verification link or code has been dispatched. You can confirm your email or sign directly into the faculty portal.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <a
                  href="/staff"
                  className="flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md transition-all text-center"
                >
                  <span>Go to Staff Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </a>

                <a
                  href="/auth/verify?type=signup&portal=staff"
                  className="flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-xs border border-outline-variant/30 transition-all text-center"
                >
                  <span>Enter Code / Resend</span>
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* SECTION: Faculty Identity */}
              <div className="p-4 sm:p-5 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-3">
                <div className="flex items-center gap-2 pb-1.5 border-b border-outline-variant/20">
                  <GraduationCap className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-on-surface font-mono">
                    Faculty Identity & Profile
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-on-surface block">
                    Full Academic Name & Title
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Dr. Priya Sharma, Prof. Alex Morgan"
                    className="w-full h-11 px-4 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-medium"
                  />
                  <p className="text-[11px] text-on-surface-variant leading-relaxed">
                    This name will appear to students on course assignments, rubric evaluations, feedback returns, and the official faculty directory.
                  </p>
                </div>
              </div>

              {/* SECTION: Password & Security */}
              <div className="p-4 sm:p-5 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-4">
                <div className="flex items-center gap-2 pb-1.5 border-b border-outline-variant/20">
                  <Lock className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-on-surface font-mono">
                    Security Credentials
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-on-surface block">
                      Choose Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={12}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 12 secure characters..."
                        className="w-full h-11 pl-4 pr-11 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface transition-colors p-1"
                        title={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-on-surface block">
                      Confirm Password
                    </label>
                    <input
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={12}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password to verify..."
                      className={`w-full h-11 px-4 rounded-xl bg-surface-container-lowest border text-xs text-on-surface focus:outline-none transition-colors font-mono ${
                        confirmPassword.length > 0 && !passwordsMatch
                          ? "border-red-500 focus:border-red-600"
                          : "border-outline-variant/40 focus:border-purple-600"
                      }`}
                    />
                  </div>

                  {/* Password validation indicators */}
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono">
                    <span
                      className={`flex items-center gap-1 ${
                        passwordValid ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-on-surface-variant"
                      }`}
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 ${passwordValid ? "text-emerald-500" : "opacity-40"}`} />
                      <span>12+ characters</span>
                    </span>

                    <span
                      className={`flex items-center gap-1 ${
                        passwordsMatch ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-on-surface-variant"
                      }`}
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 ${passwordsMatch ? "text-emerald-500" : "opacity-40"}`} />
                      <span>Passwords match</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Submit CTA */}
              <button
                type="submit"
                disabled={busy || !formValid}
                className="w-full h-12 rounded-full bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:pointer-events-none text-white font-bold text-xs sm:text-sm shadow-lg shadow-purple-600/30 hover:shadow-purple-600/50 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy ? (
                  <>
                    <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    <span>Activating Account...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Complete Faculty Activation</span>
                  </>
                )}
              </button>

              <div className="pt-2 text-center">
                <a
                  href="/staff"
                  className="text-xs text-purple-700 dark:text-purple-300 hover:underline font-semibold"
                >
                  Already activated? Go to staff sign in &rarr;
                </a>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
