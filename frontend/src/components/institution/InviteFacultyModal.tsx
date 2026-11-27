import React, { useState } from "react";
import { api } from "../../lib/api";
import {
  GraduationCap,
  Mail,
  ShieldCheck,
  Copy,
  Check,
  X,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";

interface InviteFacultyModalProps {
  isOpen: boolean;
  onClose: () => void;
  institutionId?: string;
  institutionName?: string;
  onSuccess: () => Promise<void> | void;
}

interface InviteResult {
  activationPath: string;
  activationUrl: string;
  email: string;
  name?: string;
  emailSent?: boolean;
  emailStatus?: string;
  message: string;
}

export const InviteFacultyModal: React.FC<InviteFacultyModalProps> = ({
  isOpen,
  onClose,
  institutionId,
  institutionName,
  onSuccess,
}) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"teacher" | "admin">("teacher");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InviteResult | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleClose = async () => {
    if (result) {
      await onSuccess();
    }
    setName("");
    setEmail("");
    setRole("teacher");
    setError(null);
    setResult(null);
    setCopied(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!institutionId) {
      setError("Target institution ID is not available.");
      return;
    }
    if (!email.trim()) {
      setError("Please provide a valid work email address.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await api<InviteResult>("/staff-access", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim() || undefined,
          email: email.trim(),
          role,
          institutionId,
        }),
      });
      setResult(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolveActivationUrl = (rawUrl?: string): string => {
    if (!rawUrl) return "";
    if (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      try {
        const u = new URL(rawUrl, window.location.origin);
        if (u.hostname === "localhost" || u.hostname === "127.0.0.1") {
          return `${window.location.origin}${u.pathname}${u.search}`;
        }
      } catch {}
    }
    return rawUrl;
  };

  const handleCopyLink = async () => {
    if (!result?.activationUrl) return;
    try {
      const url = resolveActivationUrl(result.activationUrl);
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-xl rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121216] border border-outline-variant/30 dark:border-white/10 shadow-2xl overflow-hidden font-sans">
        {/* Modal Header */}
        <div className="p-6 sm:p-7 border-b border-outline-variant/20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-500/15 text-purple-700 dark:text-purple-300 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-headline font-bold text-lg text-on-surface">
                Invite Faculty Member
              </h2>
              <p className="text-xs text-on-surface-variant font-medium">
                {institutionName || "Institution Academic Staff"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-7 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Faculty Provisioned Successfully</span>
                </div>
                <p className="leading-relaxed">{result.message}</p>
                {result.emailSent && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-mono">
                    ✓ Invitation email dispatched to {result.email}
                  </p>
                )}
              </div>

              {/* Personalized Link Display */}
              <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 space-y-2">
                <label className="text-xs font-bold text-on-surface block font-mono uppercase tracking-wider">
                  Personalized Activation Redirect Link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={resolveActivationUrl(result.activationUrl)}
                    className="w-full h-10 px-3 rounded-xl bg-surface-container-lowest border border-outline-variant/40 text-xs font-mono text-on-surface select-all"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className={`h-10 px-4 rounded-xl flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 ${
                      copied
                        ? "bg-emerald-600 text-white"
                        : "bg-purple-600 hover:bg-purple-500 text-white"
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-on-surface-variant font-medium">
                  {result.name
                    ? `Pre-filled for ${result.name} in the redirect query.`
                    : "The faculty member will configure their name and credentials upon opening."}
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-6 py-2.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-xs border border-outline-variant/30 transition-all cursor-pointer"
                >
                  Done & Refresh Directory
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-on-surface block">
                  Faculty Member Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Dr. Priya Sharma, Prof. Alex Morgan"
                  className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-medium placeholder:text-on-surface-variant/40"
                />
                <p className="text-[11px] text-on-surface-variant font-medium">
                  This academic name will be pre-filled in the invitation redirect link and assigned to course milestones.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-on-surface block">
                  Faculty Work Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="faculty@university.edu"
                  className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-mono placeholder:text-on-surface-variant/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-on-surface block">
                  Assigned Platform Role
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as "teacher" | "admin")}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors cursor-pointer"
                >
                  <option value="teacher">Faculty / Instructor (Assigned cohorts & grading)</option>
                  <option value="admin">Campus Administrator (Institution settings & policies)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-xs border border-outline-variant/30 transition-all cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting || !email.trim() || !name.trim()}
                  className="px-6 py-2.5 rounded-full bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-purple-600/30 transition-all cursor-pointer flex items-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      <span>Provisioning...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Send Invite & Generate Link</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

