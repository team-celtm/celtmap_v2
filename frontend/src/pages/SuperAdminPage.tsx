import { RecoveryForm } from "../components/auth/RecoveryForm";
import React, { useEffect, useMemo, useState } from "react";
import CeltmLogo from "../components/CeltmLogo";
import AuthBackdrop from "../components/auth/AuthBackdrop";
import AppIcon from "../components/AppIcon";
import { motion as Motion } from "framer-motion";

async function platform<T>(
  path: string,
  body?: unknown,
  retry = true,
  method?: string,
): Promise<T> {
  const httpMethod = method || (body === undefined ? "GET" : "POST");
  const response = await fetch("/api/super-admin" + path, {
    method: httpMethod,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401 && retry && !["/login", "/activate", "/recover", "/logout"].includes(path)) {
    const renewed = await fetch("/api/super-admin/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (renewed.ok) return platform<T>(path, body, false, method);
  }
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Check the form fields and try again.",
    );
  return data;
}

type Workspace = {
  email: string;
  institutions: { id: string; name: string; signup_enabled: boolean }[];
  staff: {
    email: string;
    name: string;
    role: string;
    institution_id: string;
  }[];
  pending: { email: string; role: string; institution_id: string }[];
  publications?: {
    id: string;
    institution_id: string | null;
    author_id: string | null;
    kind: "opportunity" | "briefing";
    title: string;
    body: string;
    url: string | null;
    requirements: Record<string, number>;
    dimension: string | null;
    created_at: string;
    institution_name?: string | null;
  }[];
  questions?: {
    version_id: string;
    question_id: string;
    stem: string;
    question_type: string;
    dimension: string;
    difficulty: string;
    options: string[];
    answer_key: any;
    explanation: string;
    status: string;
    created_at: string;
    is_abl_ready?: boolean;
  }[];
};

interface BulkTeacherInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  institutions: { id: string; name: string }[];
  defaultInstitutionId?: string;
  onSuccess: () => Promise<void>;
}

function BulkTeacherInviteModal({
  isOpen,
  onClose,
  institutions,
  defaultInstitutionId,
  onSuccess,
}: BulkTeacherInviteModalProps) {
  const [institutionId, setInstitutionId] = useState(defaultInstitutionId || institutions[0]?.id || "");
  const [role, setRole] = useState("teacher");
  const [rawText, setRawText] = useState("");
  const [excludedEmails, setExcludedEmails] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const [bulkResult, setBulkResult] = useState<{
    total: number;
    successful: number;
    failed: number;
    emailsSent: number;
    results: {
      email: string;
      name?: string;
      status: "success" | "error";
      activationPath?: string;
      activationUrl?: string;
      emailSent?: boolean;
      emailStatus?: string;
      message: string;
    }[];
  } | null>(null);

  useEffect(() => {
    if (defaultInstitutionId) setInstitutionId(defaultInstitutionId);
  }, [defaultInstitutionId]);

  interface DetectedStaffEntry {
    email: string;
    name?: string;
  }

  const detectedEntries = useMemo<DetectedStaffEntry[]>(() => {
    const lines = rawText.split(/[\r\n;]+/);
    const seen = new Set<string>();
    const results: DetectedStaffEntry[] = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Match "Name <email@domain.com>" or Name <email@domain.com>
      const angleMatch = trimmed.match(/^(.*?)\s*<([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})>$/);
      if (angleMatch) {
        const rawName = angleMatch[1].trim().replace(/^["']|["']$/g, "");
        const em = angleMatch[2].trim().toLowerCase();
        if (!seen.has(em)) {
          seen.add(em);
          results.push({ email: em, name: rawName || undefined });
        }
        continue;
      }

      // Match "Name, email@domain.com"
      const commaMatch = trimmed.match(/^(.*?)[,]\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/);
      if (commaMatch) {
        const rawName = commaMatch[1].trim().replace(/^["']|["']$/g, "");
        const em = commaMatch[2].trim().toLowerCase();
        if (!seen.has(em)) {
          seen.add(em);
          results.push({ email: em, name: rawName || undefined });
        }
        continue;
      }

      // Plain email matches anywhere in chunk
      const emailMatches = trimmed.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
      if (emailMatches) {
        for (const emMatch of emailMatches) {
          const em = emMatch.trim().toLowerCase();
          if (!seen.has(em)) {
            seen.add(em);
            results.push({ email: em });
          }
        }
      }
    }
    return results;
  }, [rawText]);

  const activeEntries = useMemo(() => {
    return detectedEntries.filter((e) => !excludedEmails.has(e.email));
  }, [detectedEntries, excludedEmails]);

  const detectedEmails = useMemo(() => {
    return detectedEntries.map((e) => e.email);
  }, [detectedEntries]);

  const activeEmails = useMemo(() => {
    return activeEntries.map((e) => e.email);
  }, [activeEntries]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!institutionId) {
      setError("Please select a target institution.");
      return;
    }
    if (activeEntries.length === 0) {
      setError("Please paste or enter at least one valid email address.");
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      const response = await platform<{
        total: number;
        successful: number;
        failed: number;
        emailsSent: number;
        results: any[];
      }>("/staff/bulk", {
        entries: activeEntries.map((e) => ({ email: e.email, name: e.name })),
        emails: activeEntries.map((e) => e.name ? `${e.name} <${e.email}>` : e.email),
        institutionId,
        role,
      });
      setBulkResult(response);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const sanitizeUrl = (rawUrl: string): string => {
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

  const handleCopyLink = async (url: string, index: number) => {
    await navigator.clipboard.writeText(sanitizeUrl(url));
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2500);
  };

  const handleCopyAll = async () => {
    if (!bulkResult) return;
    const successfulItems = bulkResult.results.filter((r) => r.status === "success" && r.activationUrl);
    const content = successfulItems.map((r) => `${r.email}: ${sanitizeUrl(r.activationUrl!)}`).join("\n");
    await navigator.clipboard.writeText(content);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2500);
  };

  const handleClose = async () => {
    if (bulkResult && bulkResult.successful > 0) {
      await onSuccess();
    }
    setBulkResult(null);
    setRawText("");
    setExcludedEmails(new Set());
    setError("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-[2.5rem] bg-surface dark:bg-[#121216] border border-outline-variant/30 dark:border-white/10 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="p-6 sm:p-7 border-b border-outline-variant/20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]">group_add</span>
            </div>
            <div>
              <h2 className="font-headline font-bold text-lg text-on-surface">
                Bulk Invite Teachers & Staff
              </h2>
              <p className="text-xs text-on-surface-variant">
                Auto-extracts emails and provisions access links / SMTP invites
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-7 overflow-y-auto flex-1 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium">
              {error}
            </div>
          )}

          {!bulkResult ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                    Target Institution
                  </label>
                  <select
                    required
                    value={institutionId}
                    onChange={(e) => setInstitutionId(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors cursor-pointer"
                  >
                    <option value="">Select institution...</option>
                    {institutions.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                    Assigned Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors cursor-pointer"
                  >
                    <option value="teacher">Faculty / Instructor</option>
                    <option value="admin">Campus Administrator</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                    Paste Email Addresses
                  </label>
                  {rawText && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawText("");
                        setExcludedEmails(new Set());
                      }}
                      className="text-[11px] font-mono text-purple-600 hover:text-purple-700 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <textarea
                  rows={5}
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    setExcludedEmails(new Set());
                  }}
                  placeholder="Paste teacher emails or names in any format, e.g.:&#10;Dr. Alan Turing <alan@cambridge.edu>&#10;Prof. Grace Hopper, grace@navy.mil&#10;ada.lovelace@oxford.edu"
                  className="w-full p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-xs font-mono text-on-surface focus:outline-none focus:border-purple-600 transition-colors placeholder:text-on-surface-variant/40"
                />
              </div>

              {/* Detected Entries Indicator & Chips */}
              {detectedEntries.length > 0 && (
                <div className="p-4 rounded-2xl bg-surface-container-low/70 border border-outline-variant/20 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-purple-600 text-[18px]">
                        check_circle
                      </span>
                      Found {activeEntries.length} valid recipient{activeEntries.length === 1 ? "" : "s"}
                    </span>
                    {excludedEmails.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setExcludedEmails(new Set())}
                        className="text-[10px] font-mono text-on-surface-variant hover:text-on-surface cursor-pointer"
                      >
                        Reset Exclusions ({excludedEmails.size} removed)
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {detectedEntries.map((item) => {
                      const isExcluded = excludedEmails.has(item.email);
                      return (
                        <span
                          key={item.email}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono transition-all ${
                            isExcluded
                              ? "bg-surface-container text-on-surface-variant/40 line-through"
                              : "bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/20"
                          }`}
                        >
                          <span>{item.name ? `${item.name} (${item.email})` : item.email}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = new Set(excludedEmails);
                              if (isExcluded) updated.delete(item.email);
                              else updated.add(item.email);
                              setExcludedEmails(updated);
                            }}
                            className="hover:text-red-500 transition-colors cursor-pointer"
                            title={isExcluded ? "Restore recipient" : "Exclude recipient"}
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {isExcluded ? "undo" : "close"}
                            </span>
                          </button>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || activeEmails.length === 0 || !institutionId}
                  className="px-6 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md transition-all cursor-pointer disabled:opacity-40 flex items-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Provisioning ({activeEmails.length})...</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[16px]">send</span>
                      <span>Send Invitations ({activeEmails.length})</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* Results View */
            <div className="space-y-4 animate-fadeIn">
              <div
                className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                  bulkResult.failed === 0
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300"
                }`}
              >
                <div>
                  <h3 className="font-bold text-sm">
                    {bulkResult.successful} of {bulkResult.total} Staff Accounts Provisioned
                  </h3>
                  <p className="text-xs opacity-90 mt-0.5">
                    {bulkResult.emailsSent > 0
                      ? `${bulkResult.emailsSent} invitation email(s) dispatched directly via SMTP.`
                      : "Direct activation links generated. No SMTP delivery configured."}
                  </p>
                </div>
                {bulkResult.successful > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyAll}
                    className="px-4 py-2 rounded-xl bg-white/90 dark:bg-black/40 hover:bg-white text-on-surface text-xs font-bold font-mono shadow-xs border border-outline-variant/30 transition-all flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {copiedAll ? "done" : "content_copy"}
                    </span>
                    <span>{copiedAll ? "Copied All!" : "Copy All Links"}</span>
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {bulkResult.results.map((res, idx) => (
                  <div
                    key={res.email + idx}
                    className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-on-surface truncate">
                          {res.name ? `${res.name} (${res.email})` : res.email}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase ${
                            res.status === "success"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "bg-red-500/15 text-red-600 dark:text-red-400"
                          }`}
                        >
                          {res.status}
                        </span>
                        {res.emailSent && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-600 dark:text-blue-400 text-[10px] font-mono font-semibold">
                            Email Sent
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-on-surface-variant truncate">
                        {res.message}
                      </span>
                    </div>

                    {res.activationUrl && (
                      <button
                        type="button"
                        onClick={() => handleCopyLink(res.activationUrl!, idx)}
                        className="px-3 py-1.5 rounded-xl bg-surface-container-high hover:bg-purple-600 hover:text-white text-on-surface font-mono font-semibold text-[11px] transition-colors flex items-center gap-1 shrink-0 self-start sm:self-center cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {copiedIndex === idx ? "done" : "link"}
                        </span>
                        <span>{copiedIndex === idx ? "Copied" : "Copy Link"}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-6 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md transition-all cursor-pointer"
                >
                  Done & Refresh
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SuperAdminPage() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copiedNotice, setCopiedNotice] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [institutionId, setInstitutionId] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffName, setStaffName] = useState("");
  const [role, setRole] = useState("admin");
  const [activation, setActivation] = useState("");
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [smtpStatus, setSmtpStatus] = useState<{
    configured: boolean;
    has_direct_smtp: boolean;
    has_supabase_admin: boolean;
    smtp_host: string | null;
    smtp_port: number | null;
    sender_email: string | null;
    sender_name: string | null;
  } | null>(null);
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState<{
    ok: boolean;
    message?: string;
    error?: string;
  } | null>(null);

  const [setupToken, setSetupToken] = useState(
    new URLSearchParams(location.search).get("activation") || "",
  );
  const [setupMessage, setSetupMessage] = useState("");
  const [recovery, setRecovery] = useState(() => {
    const hash = new URLSearchParams(location.hash.slice(1));
    return hash.get("type") === "recovery" ? hash.get("access_token") : null;
  });

  // Publications management state (Super Admin)
  const [pubKind, setPubKind] = useState<"opportunity" | "briefing">("opportunity");
  const [pubTitle, setPubTitle] = useState("");
  const [pubBody, setPubBody] = useState("");
  const [pubUrl, setPubUrl] = useState("");
  const [pubDimension, setPubDimension] = useState("sys");
  const [pubInstitutionId, setPubInstitutionId] = useState("");
  const [pubRequirements, setPubRequirements] = useState<Record<string, number>>({
    ai: 60,
    sys: 60,
    dat: 50,
    fra: 50,
    com: 40,
    del: 50,
  });
  const [pubActiveTab, setPubActiveTab] = useState<"create" | "list">("create");
  const [pubSuccess, setPubSuccess] = useState("");

  const handleCreatePublication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pubTitle.trim() || !pubBody.trim()) return;
    void run(async () => {
      await platform("/publications", {
        kind: pubKind,
        title: pubTitle.trim(),
        body: pubBody.trim(),
        url: pubUrl.trim() || undefined,
        dimension: pubKind === "briefing" ? pubDimension : undefined,
        requirements: pubKind === "opportunity" ? pubRequirements : {},
        institutionId: pubInstitutionId || undefined,
      });
      setPubTitle("");
      setPubBody("");
      setPubUrl("");
      setPubSuccess(
        `${pubKind === "opportunity" ? "Opportunity" : "Weekly Briefing"} published successfully!`
      );
      setTimeout(() => setPubSuccess(""), 4000);
      await reload();
    });
  };

  const handleDeletePublication = async (pid: string) => {
    if (!confirm("Are you sure you want to unpublish this item?")) return;
    void run(async () => {
      await platform(`/publications/${pid}`, {}, true, "DELETE");
      await reload();
    });
  };

  // Sovereign Question Ingestion State (Super Admin)
  const [qSectionTab, setQSectionTab] = useState<'push' | 'sql' | 'catalog'>('push');
  const [qStem, setQStem] = useState('');
  const [qType, setQType] = useState('Multiple Choice (MCQ)');
  const [qScoringMode, setQScoringMode] = useState<'options' | 'deterministic' | 'rubric'>('options');
  const [qDimension, setQDimension] = useState('Operating Systems');
  const [qDifficulty, setQDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [qTargetCareer, setQTargetCareer] = useState('Global / All Specializations');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qCorrectIndex, setQCorrectIndex] = useState(0);
  const [qShortAnswer, setQShortAnswer] = useState('');
  const [qLongAnswer, setQLongAnswer] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [qOralWrittenReady, setQOralWrittenReady] = useState(true);
  const [qReadTimeSeconds, setQReadTimeSeconds] = useState(60);
  const [qVerbalTimeSeconds, setQVerbalTimeSeconds] = useState(120);
  const [qSearchQuery, setQSearchQuery] = useState('');
  const [qFilterType, setQFilterType] = useState('all');
  const [qSuccessMessage, setQSuccessMessage] = useState('');
  const [isSubmittingQuestion, setIsSubmittingQuestion] = useState(false);

  // Raw SQL Batch Ingestion State
  const [rawSqlInput, setRawSqlInput] = useState('');
  const [isExecutingSql, setIsExecutingSql] = useState(false);
  const [sqlExecuteResult, setSqlExecuteResult] = useState<{ ok: boolean; message: string; rowCount?: number } | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  const handleQTypeChange = (newType: string) => {
    setQType(newType);
    const lower = newType.toLowerCase();
    if (lower.includes('choice') || lower.includes('mcq') || lower.includes('true') || lower.includes('false')) {
      setQScoringMode('options');
      setQOralWrittenReady(false);
      if ((lower.includes('true') || lower.includes('false')) && !qOptions[0]) {
        setQOptions(['True', 'False', '', '']);
      }
    } else if (lower.includes('short') || lower.includes('deterministic') || lower.includes('fill') || lower.includes('numeric') || lower.includes('term')) {
      setQScoringMode('deterministic');
      setQOralWrittenReady(true);
    } else {
      setQScoringMode('rubric');
      setQOralWrittenReady(true);
    }
  };

  const generatedSql = useMemo(() => {
    const isMcq = qScoringMode === 'options';
    const escapedStem = qStem.replace(/'/g, "''").trim() || 'Sample prompt';
    const escapedDim = qDimension.replace(/'/g, "''").trim() || 'Operating Systems';
    const escapedCareer = qTargetCareer.replace(/'/g, "''").trim() || 'Global / All Specializations';
    const escapedExpl = qExplanation.replace(/'/g, "''").trim() || 'Verified by Super Admin Sovereign Bank.';
    
    let answerKeyJson = '';
    let optionsJson = '[]';
    if (isMcq) {
      const opts = qOptions.map(o => o.trim()).filter(Boolean);
      optionsJson = JSON.stringify(opts.length >= 2 ? opts : ['Option A', 'Option B', 'Option C', 'Option D']);
      answerKeyJson = JSON.stringify({ index: qCorrectIndex });
    } else if (qScoringMode === 'deterministic') {
      answerKeyJson = JSON.stringify({ deterministicAnswer: qShortAnswer.trim() || 'Sample deterministic answer' });
    } else {
      answerKeyJson = JSON.stringify({ modelAnswer: qLongAnswer.trim() || 'Sample model answer & rubric criteria' });
    }

    const ablSql = !isMcq && qOralWrittenReady ? `
-- 3. Ingest into Oral Defense (verbal) & CELTM Write (written) Assessment Repository
INSERT INTO celtm.abl_scenarios (
    career_id, career_name, difficulty, dimension, scenario_title,
    scenario_context, read_time_seconds, verbal_time_seconds,
    rubric_criteria, expected_invariants, sample_solution_outline
)
VALUES (
    '${qTargetCareer.toLowerCase().includes('global') || qTargetCareer.toLowerCase().includes('all') ? 'global' : qTargetCareer.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}',
    '${escapedCareer}',
    '${qDifficulty.toLowerCase()}',
    '${escapedDim}',
    '${escapedStem.slice(0, 80).replace(/\n/g, ' ')}${escapedStem.length > 80 ? '...' : ''}',
    '${escapedStem}',
    ${qReadTimeSeconds},
    ${qVerbalTimeSeconds},
    '[{"criterion": "Demonstrated invariant understanding of ${escapedDim}", "weight": 40}, {"criterion": "Technical trade-off justification", "weight": 30}, {"criterion": "Architecture feasibility", "weight": 30}]'::jsonb,
    '["${(qScoringMode === 'deterministic' ? qShortAnswer : qLongAnswer).replace(/'/g, "''").slice(0, 100)}"]'::jsonb,
    '${(qScoringMode === 'deterministic' ? qShortAnswer : qLongAnswer).replace(/'/g, "''")}'
);` : '';

    return `-- CELTM V2 Sovereign Question Database Ingestion
-- Executable in psql, Supabase SQL Editor, or CELTM Platform Console

BEGIN;

-- 1. Create Question Invariant Record
WITH new_q AS (
    INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
    VALUES (gen_random_uuid(), NULL, NULL, 'sa_' || substr(md5(random()::text), 1, 16))
    RETURNING id
)
-- 2. Create Question Version Record
INSERT INTO celtm.question_versions (
    question_id, version, skill_id, stem, fingerprint, difficulty,
    question_type, rubric, answer_key, explanation, provenance,
    status, options, dimension
)
SELECT 
    new_q.id,
    1,
    celtm.skill_id('${escapedDim}'),
    '${escapedStem}',
    md5('${escapedStem}'),
    '${qDifficulty}',
    '${qType.replace(/'/g, "''")}',
    '{}'::jsonb,
    '${answerKeyJson.replace(/'/g, "''")}'::jsonb,
    '${escapedExpl}',
    'Super Admin Sovereign Feed',
    'approved',
    '${optionsJson.replace(/'/g, "''")}'::jsonb,
    '${escapedDim}'
FROM new_q;
${ablSql}

COMMIT;`;
  }, [qStem, qType, qDimension, qDifficulty, qTargetCareer, qScoringMode, qOptions, qCorrectIndex, qShortAnswer, qLongAnswer, qExplanation, qOralWrittenReady, qReadTimeSeconds, qVerbalTimeSeconds]);

  const handleFeedSingleQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qStem.trim()) {
      setError("Please provide a question stem.");
      return;
    }
    const isMcq = qScoringMode === 'options';
    let answerValue: any = qCorrectIndex;
    if (qScoringMode === 'deterministic') {
      if (!qShortAnswer.trim()) {
        setError("Please enter the deterministic answer key.");
        return;
      }
      answerValue = qShortAnswer.trim();
    } else if (qScoringMode === 'rubric') {
      if (!qLongAnswer.trim()) {
        setError("Please enter the model answer / rubric criteria.");
        return;
      }
      answerValue = qLongAnswer.trim();
    } else {
      const filled = qOptions.map(o => o.trim()).filter(Boolean);
      if (filled.length < 2) {
        setError("Please provide at least 2 options for multiple-choice.");
        return;
      }
    }

    setIsSubmittingQuestion(true);
    setError("");
    try {
      const res = await platform<any>("/questions", {
        stem: qStem.trim(),
        questionType: qType.trim(),
        dimension: qDimension.trim(),
        difficulty: qDifficulty,
        targetCareer: qTargetCareer.trim(),
        options: isMcq ? qOptions.map(o => o.trim()).filter(Boolean) : [],
        correctAnswer: answerValue,
        explanation: qExplanation.trim(),
        oralWrittenReady: !isMcq && qOralWrittenReady,
        readTimeSeconds: qReadTimeSeconds,
        verbalTimeSeconds: qVerbalTimeSeconds,
      });

      setQSuccessMessage(
        res.isAblReady
          ? `Question saved to database! Ingested into Question Bank AND active in Oral Defense & CELTM Write assessments.`
          : `Question saved to database successfully (CBT Benchmark mode).`
      );
      setQStem("");
      setQOptions(["", "", "", ""]);
      setQCorrectIndex(0);
      setQShortAnswer("");
      setQLongAnswer("");
      setQExplanation("");
      setTimeout(() => setQSuccessMessage(""), 5000);
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsSubmittingQuestion(false);
    }
  };

  const handleExecuteRawSql = async () => {
    if (!rawSqlInput.trim()) {
      setError("Please paste or write PostgreSQL statements to execute.");
      return;
    }
    setIsExecutingSql(true);
    setError("");
    setSqlExecuteResult(null);
    try {
      const res = await platform<any>("/questions/sql", { sqlText: rawSqlInput });
      setSqlExecuteResult({ ok: true, message: res.message || "Executed successfully.", rowCount: res.rowCount });
      await reload();
    } catch (err) {
      setSqlExecuteResult({ ok: false, message: (err as Error).message });
    } finally {
      setIsExecutingSql(false);
    }
  };

  const handleDeleteQuestion = async (qid: string) => {
    if (!confirm("Are you sure you want to delete this question from the sovereign repository?")) return;
    void run(async () => {
      await platform(`/questions/${qid}`, {}, true, "DELETE");
      await reload();
    });
  };

  const filteredQuestions = useMemo(() => {
    return (workspace?.questions || []).filter((q) => {
      if (qFilterType === 'mcq' && !q.question_type.toLowerCase().includes('choice') && !q.question_type.toLowerCase().includes('mcq')) return false;
      if (qFilterType === 'short' && !q.question_type.toLowerCase().includes('short') && !q.question_type.toLowerCase().includes('det')) return false;
      if (qFilterType === 'long' && (q.question_type.toLowerCase().includes('choice') || q.question_type.toLowerCase().includes('mcq') || q.question_type.toLowerCase().includes('short'))) return false;
      if (qSearchQuery.trim()) {
        const query = qSearchQuery.toLowerCase();
        return q.stem.toLowerCase().includes(query) || q.dimension.toLowerCase().includes(query) || q.question_type.toLowerCase().includes(query);
      }
      return true;
    });
  }, [workspace?.questions, qFilterType, qSearchQuery]);

  const reload = async () => {
    setWorkspace(await platform<Workspace>("/workspace"));
    try {
      setSmtpStatus(await platform("/smtp/status"));
    } catch {}
  };

  const handleTestSmtp = async () => {
    setSmtpTesting(true);
    setSmtpTestResult(null);
    try {
      const res = await platform<{ ok: boolean; message: string }>("/smtp/test", { email: workspace?.email });
      setSmtpTestResult({ ok: true, message: res.message });
    } catch (e) {
      setSmtpTestResult({ ok: false, error: (e as Error).message });
    } finally {
      setSmtpTesting(false);
    }
  };

  useEffect(() => {
    if (location.hash)
      history.replaceState(null, "", location.pathname + location.search);
    void reload()
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyActivation = async () => {
    if (!activation) return;
    await navigator.clipboard.writeText(activation);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 3000);
  };

  if (recovery)
    return <RecoveryForm token={recovery} onDone={() => setRecovery(null)} />;

  if (loading)
    return (
      <main className="min-h-screen bg-background text-on-surface flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 animate-pulse">
          <CeltmLogo compact className="h-10 w-10 animate-spin" />
          <p className="font-mono text-xs uppercase tracking-widest text-on-surface-variant">
            Authenticating Platform Sovereign Nexus...
          </p>
        </div>
      </main>
    );

  if (!workspace) {
    return (
      <AuthBackdrop>
        <div className="login-page-root relative z-10 flex min-h-screen items-center justify-center px-4 py-10">
          <Motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-[440px] rounded-[2.5rem] border border-white/80 bg-white/70 p-8 sm:p-10 shadow-[0_32px_90px_rgba(0,0,0,0.08)] backdrop-blur-3xl min-h-[600px] flex flex-col justify-center"
          >
            <div className="mb-7 flex items-center justify-between">
              <button
                type="button"
                onClick={() => (window.location.href = "/")}
                className="text-xs font-sans font-bold uppercase tracking-[0.18em] text-slate-400 hover:text-blue-600 transition-colors flex items-center gap-1.5 focus:outline-none cursor-pointer"
              >
                <AppIcon name="arrow_back" className="h-4 w-4" />
                Home
              </button>
              <CeltmLogo compact className="h-10 w-10 brightness-0" />
            </div>

            <div className="mb-8">
              <h1 className="text-4xl font-display font-bold tracking-tight text-[#0A1128]">
                {setupToken ? "Activate" : "Super Admin"}
              </h1>
              <p className="mt-3 text-base font-sans font-normal leading-7 text-slate-500">
                {setupToken
                  ? "Set up your sovereign credentials to activate platform ownership."
                  : "Sign in with your authorized sovereign platform account."}
              </p>
            </div>

            {error && (
              <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
                {error}
              </div>
            )}
            {setupMessage && (
              <div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700">
                {setupMessage}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  if (setupToken) {
                    const result = await platform<{ message: string }>("/activate", {
                      token: setupToken,
                      password,
                      name: "CELTM Platform Owner",
                    });
                    setSetupMessage(result.message);
                    setSetupToken("");
                    history.replaceState(null, "", "/super-admin");
                    setPassword("");
                    return;
                  }
                  await platform("/login", { email, password });
                  setPassword("");
                  await reload();
                });
              }}
              className="space-y-4"
            >
              <label className="block">
                <span className="mb-2 block text-xs font-sans font-bold uppercase tracking-[0.18em] text-slate-400">
                  Work Email
                </span>
                <input
                  autoComplete="username"
                  type="email"
                  required={!setupToken}
                  disabled={!!setupToken}
                  className="auth-input"
                  placeholder="admin@celtm.com"
                  value={setupToken ? "celtm.global@gmail.com" : email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-xs font-sans font-bold uppercase tracking-[0.18em] text-slate-400">
                  Master Password
                </span>
                <div className="relative">
                  <input
                    autoComplete={setupToken ? "new-password" : "current-password"}
                    minLength={setupToken ? 12 : 8}
                    type={showPassword ? "text" : "password"}
                    required
                    className="auth-input"
                    placeholder="Master password"
                    style={{ paddingRight: "3.5rem" }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 font-sans font-semibold text-[10px] uppercase tracking-widest transition-colors focus:outline-none cursor-pointer"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="mt-3 flex h-14 w-full items-center justify-center rounded-2xl bg-[#0A1128] text-[11px] font-sans font-bold uppercase tracking-[0.25em] text-white shadow-[0_20px_40px_rgba(10,17,40,0.2)] transition hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
              >
                {busy
                  ? "Authenticating..."
                  : setupToken
                    ? "Set password & activate"
                    : "Sign into Platform"}
              </button>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  className="text-[10px] font-sans font-semibold uppercase tracking-widest text-blue-600 transition hover:text-blue-800 cursor-pointer"
                  onClick={() =>
                    void run(async () => {
                      if (!email) throw new Error("Enter your platform email first.");
                      await platform<{ message: string }>("/recover", { email });
                      location.assign(`/auth/verify?type=recovery&portal=super-admin&email=${encodeURIComponent(email)}`);
                    })
                  }
                >
                  Forgot password?
                </button>
                <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider">
                  Sovereign Tier Access
                </span>
              </div>
            </form>
          </Motion.div>
        </div>
      </AuthBackdrop>
    );
  }

  return (
    <main className="min-h-screen bg-background text-on-surface p-4 sm:p-6 lg:p-8 animate-fadeIn font-sans">
      <div className="max-w-[1520px] mx-auto space-y-6">
        {/* TOP BENTO HERO COMMAND BANNER */}
        <section className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-primary/15 via-tertiary/10 to-secondary/15 dark:from-[#211a38] dark:via-[#161226] dark:to-[#0e0c18] p-6 sm:p-8 lg:p-10 shadow-xl border border-outline-variant/30 dark:border-white/10 backdrop-blur-2xl">
          {/* Ambient decorative blooms */}
          <div className="absolute -top-24 -left-20 w-80 h-80 rounded-full bg-primary-container/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 right-1/4 w-72 h-72 rounded-full bg-secondary/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex flex-col gap-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-surface-container-high/60 dark:bg-white/5 backdrop-blur-md w-fit border border-outline-variant/30 dark:border-white/10">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[11px] font-bold text-primary dark:text-[#adc6ff] tracking-wide uppercase font-mono">
                  Platform Sovereign Control
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-3">
                  <CeltmLogo compact className="h-8 w-8" />
                  <h1 className="text-2xl sm:text-3xl lg:text-4xl text-on-surface tracking-tight font-bold font-headline">
                    {workspace ? "Platform Administration" : "Super-Admin Access"}
                  </h1>
                </div>
                <h2 className="text-sm sm:text-base text-primary dark:text-[#adc6ff] font-medium">
                  {workspace
                    ? `Master directory for institutions, campus infrastructure, and faculty credentials.`
                    : "Authenticate to access sovereign campus provision controls."}
                </h2>
              </div>

              {workspace && (
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-on-surface-variant font-mono">
                    Signed in as:
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-700 dark:text-purple-300 font-mono text-xs font-bold border border-purple-500/20">
                    {workspace.email}
                  </span>
                </div>
              )}
            </div>

            {/* Sign Out CTA button */}
            {workspace && (
              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={() =>
                    void run(async () => {
                      await platform("/logout", {});
                      setWorkspace(null);
                    })
                  }
                  className="group flex items-center gap-2 px-5 py-2.5 rounded-full bg-surface-container-high/70 hover:bg-red-500/10 hover:border-red-500/40 text-on-surface hover:text-red-500 text-xs sm:text-sm font-semibold border border-outline-variant/30 transition-all cursor-pointer shadow-sm"
                  type="button"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    logout
                  </span>
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2 shadow-xs"
          >
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span>{error}</span>
          </div>
        )}

        {/* SIGNED IN: BENTO WORKSPACE TILES */}
        <div className="space-y-6">
            {/* 1. KEY METRIC BENTO CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm flex items-center justify-between hover:border-purple-500/50 transition-all">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-mono text-on-surface-variant uppercase font-bold tracking-wider">
                    Institutions
                  </span>
                  <span className="text-3xl font-extrabold font-mono text-purple-600 dark:text-purple-400">
                    {workspace.institutions.length}
                  </span>
                  <span className="text-[11px] text-on-surface-variant">Active tenant environments</span>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[26px]">apartment</span>
                </div>
              </div>

              <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm flex items-center justify-between hover:border-emerald-500/50 transition-all">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-mono text-on-surface-variant uppercase font-bold tracking-wider">
                    Active Staff
                  </span>
                  <span className="text-3xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                    {workspace.staff.length}
                  </span>
                  <span className="text-[11px] text-on-surface-variant">Verified campus accounts</span>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[26px]">badge</span>
                </div>
              </div>

              <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm flex items-center justify-between hover:border-amber-500/50 transition-all">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-mono text-on-surface-variant uppercase font-bold tracking-wider">
                    Awaiting Activation
                  </span>
                  <span className="text-3xl font-extrabold font-mono text-amber-500">
                    {workspace.pending.length}
                  </span>
                  <span className="text-[11px] text-on-surface-variant">Invites pending confirmation</span>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[26px]">mark_email_unread</span>
                </div>
              </div>

              <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm flex items-center justify-between hover:border-indigo-500/50 transition-all">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-mono text-on-surface-variant uppercase font-bold tracking-wider">
                    Sovereign Questions
                  </span>
                  <span className="text-3xl font-extrabold font-mono text-indigo-600 dark:text-indigo-400">
                    {workspace.questions?.length || 0}
                  </span>
                  <span className="text-[11px] text-on-surface-variant">Global benchmark bank</span>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[26px]">quiz</span>
                </div>
              </div>

              <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm flex items-center justify-between hover:border-blue-500/50 transition-all">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-mono text-on-surface-variant uppercase font-bold tracking-wider">
                    Mail & SMTP Status
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`w-2 h-2 rounded-full ${smtpStatus?.configured ? "bg-emerald-500" : "bg-blue-400"}`} />
                    <span className="font-mono text-xs font-bold text-on-surface">
                      {smtpStatus?.has_direct_smtp
                        ? `SMTP (${smtpStatus.smtp_host})`
                        : smtpStatus?.has_supabase_admin
                        ? "Supabase Auth"
                        : "Direct Links Ready"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5">
                    <button
                      type="button"
                      disabled={smtpTesting}
                      onClick={handleTestSmtp}
                      className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-blue-600 hover:text-white text-on-surface font-mono font-bold text-[10px] uppercase transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[12px]">forward_to_inbox</span>
                      <span>{smtpTesting ? "Sending..." : smtpStatus?.has_direct_smtp ? "Test SMTP" : "Send reset test"}</span>
                    </button>
                    {smtpTestResult && (
                      <span
                        className={`text-[10px] font-mono truncate max-w-[120px] ${
                          smtpTestResult.ok ? "text-emerald-500 font-bold" : "text-red-500 font-semibold"
                        }`}
                        title={smtpTestResult.message || smtpTestResult.error}
                      >
                        {smtpTestResult.ok ? "Delivered!" : smtpTestResult.error}
                      </span>
                    )}
                  </div>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[26px]">mail</span>
                </div>
              </div>
            </div>

            {/* 2. PROVISIONING BENTO GRID: Add Institution & Assign Staff */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Form 1: Add Institution */}
              <form
                className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    const result = await platform<{ id: string }>(
                      "/institutions",
                      { name },
                    );
                    setName("");
                    await reload();
                    setInstitutionId(result.id);
                  });
                }}
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                    <h2 className="font-headline font-bold text-lg text-on-surface">
                      Add New Institution
                    </h2>
                  </div>

                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Provision a segregated tenant workspace for a partner college, university, or enterprise cohort.
                  </p>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                      Institution Name
                    </label>
                    <input
                      className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors placeholder:text-on-surface-variant/50"
                      required
                      minLength={2}
                      maxLength={160}
                      aria-label="Institution name"
                      placeholder="e.g. Stanford School of Engineering"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                </div>

                <button
                  disabled={busy}
                  className="px-6 py-3 rounded-full bg-primary hover:bg-primary/90 text-white font-bold text-xs sm:text-sm shadow-[0_0_20px_rgba(139,92,246,0.4)] hover:shadow-[0_0_28px_rgba(139,92,246,0.6)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 self-start"
                >
                  <span className="material-symbols-outlined text-[18px]">add_business</span>
                  <span>Create Institution</span>
                </button>
              </form>

              {/* Form 2: Assign Institution Staff */}
              <form
                className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    const result = await platform<{ activationPath: string }>(
                      "/staff",
                      { email: staffEmail, name: staffName.trim() || undefined, institutionId, role },
                    );
                    setActivation(location.origin + result.activationPath);
                    setStaffEmail("");
                    setStaffName("");
                    await reload();
                  });
                }}
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-outline-variant/20">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <h2 className="font-headline font-bold text-lg text-on-surface">
                      Assign Institution Staff
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                        Target Institution
                      </label>
                      <select
                        required
                        className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors cursor-pointer"
                        aria-label="Target institution"
                        value={institutionId}
                        onChange={(e) => setInstitutionId(e.target.value)}
                      >
                        <option value="">Choose institution...</option>
                        {workspace.institutions.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                        Assigned Role
                      </label>
                      <select
                        className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors cursor-pointer"
                        aria-label="Assigned role"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                      >
                        <option value="admin">Campus Administrator</option>
                        <option value="teacher">Faculty / Instructor</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                        Faculty Full Name <span className="text-on-surface-variant font-normal lowercase">(optional)</span>
                      </label>
                      <input
                        type="text"
                        aria-label="Staff full name"
                        placeholder="e.g. Dr. Jane Smith"
                        className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors placeholder:text-on-surface-variant/40"
                        value={staffName}
                        onChange={(e) => setStaffName(e.target.value)}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                        Work Email
                      </label>
                      <input
                        required
                        type="email"
                        aria-label="Staff work email"
                        placeholder="prof.smith@university.edu"
                        className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-mono placeholder:text-on-surface-variant/40"
                        value={staffEmail}
                        onChange={(e) => setStaffEmail(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    disabled={busy}
                    className="px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 self-start"
                  >
                    <span className="material-symbols-outlined text-[18px]">person_add</span>
                    <span>Generate Activation Invite</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBulkModalOpen(true)}
                    className="px-5 py-3 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 self-start"
                  >
                    <span className="material-symbols-outlined text-[18px]">group_add</span>
                    <span>Bulk Invite Teachers</span>
                  </button>
                </div>
              </form>
            </div>

            {/* ACTIVATION LINK DIALOG CARD (when created) */}
            {activation && (
              <section className="rounded-[2.5rem] bg-emerald-500/10 dark:bg-emerald-950/20 border border-emerald-500/30 p-6 sm:p-8 shadow-lg flex flex-col gap-3 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-emerald-500 text-[22px]">
                      verified
                    </span>
                    <h2 className="font-headline font-bold text-base text-on-surface">
                      Share Privately with Staff Member
                    </h2>
                  </div>
                  {copiedNotice && (
                    <span className="text-xs font-bold font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/20 px-3 py-1 rounded-full animate-bounce">
                      Copied to clipboard!
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <input
                    aria-label="Staff activation link"
                    readOnly
                    value={activation}
                    className="flex-1 w-full h-11 px-4 rounded-xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/40 font-mono text-xs text-on-surface select-all"
                  />
                  <button
                    type="button"
                    className="w-full sm:w-auto px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0"
                    onClick={handleCopyActivation}
                  >
                    <span className="material-symbols-outlined text-[18px]">content_copy</span>
                    <span>Copy Link</span>
                  </button>
                </div>

                <p className="text-[11px] text-on-surface-variant font-mono">
                  Manual link expires in 7 days. The recipient sets their own password. Email delivery status is shown in the provisioning result.
                </p>
              </section>
            )}

            {/* 5. SOVEREIGN QUESTION BANK & INGESTION NODE */}
            <section className="p-6 sm:p-8 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant/20">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-purple-600 dark:text-purple-400 text-[26px]">
                      account_tree
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold font-headline text-on-surface">
                      Sovereign Question Bank & Ingestion Node
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-on-surface-variant max-w-3xl">
                    Feed sovereign benchmark questions directly into the database. Short Answer and Long Answer questions automatically feed into <strong className="text-purple-600 dark:text-purple-400">Oral Defense</strong> (verbal) and <strong className="text-purple-600 dark:text-purple-400">CELTM Write</strong> (written) assessments, while Multiple Choice (MCQ) feeds the CBT objective exam engine.
                  </p>
                </div>

                {/* Sub-tab Switcher */}
                <div className="flex items-center gap-1.5 p-1 bg-surface-container rounded-2xl shrink-0 self-start sm:self-auto border border-outline-variant/20">
                  <button
                    type="button"
                    onClick={() => setQSectionTab('push')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'push'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">add_task</span>
                    <span>Push 1 Question</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQSectionTab('sql')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'sql'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">terminal</span>
                    <span>PostgreSQL Format & SQL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQSectionTab('catalog')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'catalog'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">database</span>
                    <span>Sovereign Catalog ({workspace.questions?.length || 0})</span>
                  </button>
                </div>
              </div>

              {/* TAB 1: PUSH 1 QUESTION EACH (INTERACTIVE AUTHORING FORM) */}
              {qSectionTab === 'push' && (
                <div className="space-y-6">
                  {qSuccessMessage && (
                    <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                      <span className="material-symbols-outlined text-[20px]">check_circle</span>
                      <span>{qSuccessMessage}</span>
                    </div>
                  )}

                  {/* Mode / Capability Notice Banner */}
                  <div className={`p-4 rounded-2xl border flex items-start gap-3 transition-colors ${
                    qScoringMode === 'options'
                      ? 'bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-200'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                  }`}>
                    <span className="material-symbols-outlined text-[22px] shrink-0 mt-0.5">
                      {qScoringMode === 'options' ? 'info' : 'verified'}
                    </span>
                    <div className="text-xs space-y-1">
                      <div className="font-bold font-mono uppercase tracking-wider">
                        {qScoringMode === 'options'
                          ? 'Assessment Destination: CBT Objective Benchmark Exam Engine'
                          : 'Assessment Destination: Oral Defense (Verbal) + CELTM Write (Written) + CBT'}
                      </div>
                      <p className="leading-relaxed opacity-90">
                        {qScoringMode === 'options'
                          ? 'Multiple Choice (MCQ) questions are fed into the foundational CBT benchmark exam engine with automated option-checking. They are strictly excluded from Oral Defense & CELTM Write.'
                          : 'Short Answer and Long Answer questions automatically feed into both the CBT engine AND the Oral Defense & CELTM Write scenario repositories with architectural invariants and rubric criteria.'}
                      </p>
                    </div>
                  </div>

                  <div className="p-6 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-5">
                    {/* Row 1: Question Type & Scoring Mode */}
                    <div className="flex flex-col gap-2">
                      <label className="font-bold text-xs text-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-purple-600 text-[16px]">tune</span>
                        <span>Question Modality & Ingestion Type</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { id: 'Multiple Choice (MCQ)', label: 'MCQ (CBT Only)', icon: 'check_box', mode: 'options' },
                          { id: 'Short Answer (Deterministic)', label: 'Short Answer (Oral / Written / CBT)', icon: 'short_text', mode: 'deterministic' },
                          { id: 'Long Answer (Rubric)', label: 'Long Answer (Oral / Written / CBT)', icon: 'subject', mode: 'rubric' },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleQTypeChange(t.id)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold font-mono flex items-center gap-1.5 transition-all cursor-pointer ${
                              qType === t.id
                                ? 'bg-purple-600 text-white shadow-xs'
                                : 'bg-surface-container border border-outline-variant/30 text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
                            <span>{t.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Row 2: Subject/Dimension, Difficulty, Target Career */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Subject / Capability Dimension */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface flex items-center gap-1">
                          <span className="material-symbols-outlined text-purple-600 text-[14px]">school</span>
                          <span>Subject / Capability Dimension</span>
                        </label>
                        <input
                          type="text"
                          list="sovereign-dim-suggestions"
                          value={qDimension}
                          onChange={(e) => setQDimension(e.target.value)}
                          placeholder="e.g. Operating Systems, sys, ai, dat, fra..."
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                        />
                        <datalist id="sovereign-dim-suggestions">
                          <option value="Operating Systems">Operating Systems</option>
                          <option value="Computer Networks">Computer Networks</option>
                          <option value="Distributed Systems">Distributed Systems</option>
                          <option value="Database Engineering">Database Engineering</option>
                          <option value="Cloud Architecture">Cloud Architecture</option>
                          <option value="sys">sys · Systems & Engineering Craft</option>
                          <option value="ai">ai · Applied AI & ML</option>
                          <option value="dat">dat · Data Systems & Algorithms</option>
                          <option value="fra">fra · Architecture & Frameworks</option>
                          <option value="com">com · Communication & Synthesis</option>
                          <option value="del">del · Delivery & Resilience</option>
                        </datalist>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {['sys', 'ai', 'dat', 'fra', 'Operating Systems', 'Distributed Systems'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQDimension(preset)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-all ${
                                qDimension === preset
                                  ? 'bg-purple-600 text-white font-bold'
                                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Target Difficulty */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface">Target Difficulty</label>
                        <select
                          value={qDifficulty}
                          onChange={(e) => setQDifficulty(e.target.value as typeof qDifficulty)}
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                        >
                          <option value="Easy">Easy (Foundational Invariant)</option>
                          <option value="Medium">Medium (Application & Scale)</option>
                          <option value="Hard">Hard (Failure Modes & Architecture)</option>
                        </select>
                      </div>

                      {/* Target Career / Track */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface">Target Career / Track</label>
                        <input
                          type="text"
                          value={qTargetCareer}
                          onChange={(e) => setQTargetCareer(e.target.value)}
                          placeholder="Global / All Specializations"
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                        />
                        <div className="flex flex-wrap gap-1 pt-1">
                          {['Global / All Specializations', 'ai-systems-architect', 'backend-systems-engineer', 'fullstack-engineer'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQTargetCareer(preset)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono truncate max-w-[160px] cursor-pointer transition-all ${
                                qTargetCareer === preset
                                  ? 'bg-purple-600 text-white font-bold'
                                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Row 3: Question Stem / Prompt */}
                    <div className="flex flex-col gap-1.5">
                      <label className="font-bold text-xs text-on-surface">Question Stem / Technical Prompt</label>
                      <textarea
                        rows={3}
                        placeholder="e.g. In an event-driven architecture, what prevents dual-write anomalies between Postgres and Kafka during unexpected process crash?"
                        value={qStem}
                        onChange={(e) => setQStem(e.target.value)}
                        className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium leading-relaxed"
                      />
                    </div>

                    {/* Row 4: Answer Content Based on Modality */}
                    {qScoringMode === 'options' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-xs text-on-surface">
                            Options & Radio Selection for Correct Choice
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setQOptions(['True', 'False', '', ''])}
                              className="text-[10px] text-purple-600 hover:underline font-mono"
                            >
                              Fill True/False
                            </button>
                            <span className="text-[10px] text-on-surface-variant font-mono">
                              Click radio button for correct answer
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {qOptions.map((opt, idx) => (
                            <div
                              key={idx}
                              className={`p-2.5 rounded-xl border flex items-center gap-2 transition-all ${
                                qCorrectIndex === idx
                                  ? 'border-emerald-500 bg-emerald-500/10'
                                  : 'border-outline-variant/30 bg-surface-container'
                              }`}
                            >
                              <input
                                type="radio"
                                name="saCorrectChoice"
                                checked={qCorrectIndex === idx}
                                onChange={() => setQCorrectIndex(idx)}
                                className="cursor-pointer accent-emerald-600"
                                id={`sa-opt-${idx}`}
                              />
                              <label htmlFor={`sa-opt-${idx}`} className="font-mono font-bold text-xs cursor-pointer">
                                {String.fromCharCode(65 + idx)}.
                              </label>
                              <input
                                type="text"
                                placeholder={`Option ${String.fromCharCode(65 + idx)} text`}
                                value={opt}
                                onChange={(e) => {
                                  const next = [...qOptions];
                                  next[idx] = e.target.value;
                                  setQOptions(next);
                                }}
                                className="flex-1 bg-transparent border-0 text-on-surface text-xs focus:outline-none font-medium"
                              />
                              {qCorrectIndex === idx && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-mono text-[9px] font-bold">
                                  CORRECT
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {qScoringMode === 'deterministic' && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-xs text-on-surface">
                            Deterministic Correct Answer Key (Short Answer)
                          </label>
                          <span className="text-[10px] text-on-surface-variant font-mono">
                            Separate acceptable aliases with |
                          </span>
                        </div>
                        <input
                          type="text"
                          placeholder="e.g. Transactional Outbox|Outbox Pattern|CDC Outbox"
                          value={qShortAnswer}
                          onChange={(e) => setQShortAnswer(e.target.value)}
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:border-purple-600"
                        />
                        <span className="text-[10px] text-on-surface-variant">
                          In Oral Defense and CELTM Write sessions, this key supplies the ground-truth technical invariant for evaluation.
                        </span>
                      </div>
                    )}

                    {qScoringMode === 'rubric' && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <label className="font-bold text-xs text-on-surface">
                          Model Answer & Evaluation Rubric Criteria (Long Answer)
                        </label>
                        <textarea
                          rows={3}
                          placeholder="e.g. Must detail outbox table write within DB transaction, CDC/Debezium log polling, at-least-once message delivery, and consumer idempotency."
                          value={qLongAnswer}
                          onChange={(e) => setQLongAnswer(e.target.value)}
                          className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium leading-relaxed"
                        />
                        <span className="text-[10px] text-on-surface-variant">
                          Synthesized into oral defense rubrics and automated grading invariants across both verbal defense and written engineering sheets.
                        </span>
                      </div>
                    )}

                    {/* Pedagogical Explanation */}
                    <div className="flex flex-col gap-1.5">
                      <label className="font-bold text-xs text-on-surface">
                        Pedagogical Explanation & Academic Rationale (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. The Transactional Outbox pattern guarantees atomicity between database mutations and outbox message publishing without 2PC."
                        value={qExplanation}
                        onChange={(e) => setQExplanation(e.target.value)}
                        className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    {/* Defense Timers (For Oral & Written) */}
                    {qScoringMode !== 'options' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                        <div className="flex flex-col gap-1">
                          <label className="font-bold text-[11px] text-on-surface">Read/Prep Time (Seconds)</label>
                          <input
                            type="number"
                            value={qReadTimeSeconds}
                            onChange={(e) => setQReadTimeSeconds(parseInt(e.target.value) || 45)}
                            className="p-2 rounded-lg bg-surface-container border border-outline-variant/30 text-xs font-mono"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="font-bold text-[11px] text-on-surface">Defense / Writing Time (Seconds)</label>
                          <input
                            type="number"
                            value={qVerbalTimeSeconds}
                            onChange={(e) => setQVerbalTimeSeconds(parseInt(e.target.value) || 90)}
                            className="p-2 rounded-lg bg-surface-container border border-outline-variant/30 text-xs font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {/* Submit Button */}
                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        disabled={isSubmittingQuestion}
                        onClick={handleFeedSingleQuestion}
                        className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-xs cursor-pointer transition-all"
                      >
                        {isSubmittingQuestion ? (
                          <>
                            <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                            <span>Ingesting Question to DB...</span>
                          </>
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[16px]">cloud_upload</span>
                            <span>Push Question to Sovereign DB</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: POSTGRESQL FORMAT AVAILABILITY & SQL CONSOLE */}
              {qSectionTab === 'sql' && (
                <div className="space-y-6">
                  {/* Status Banner */}
                  {sqlExecuteResult && (
                    <div
                      className={`p-4 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                        sqlExecuteResult.ok
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {sqlExecuteResult.ok ? 'check_circle' : 'error'}
                      </span>
                      <span>
                        {sqlExecuteResult.message}{' '}
                        {sqlExecuteResult.rowCount !== undefined && `(${sqlExecuteResult.rowCount} rows affected)`}
                      </span>
                    </div>
                  )}

                  {/* Panel A: Live Generated PostgreSQL Syntax */}
                  <div className="p-5 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
                      <div>
                        <h3 className="font-bold font-mono text-sm text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-purple-600 text-[18px]">code</span>
                          <span>Live Generated PostgreSQL DDL & DML Ingestion Syntax</span>
                        </h3>
                        <p className="text-[11px] text-on-surface-variant">
                          Dynamically compiled from your current authoring inputs. Ready for execution in psql, Supabase SQL Editor, or the console below.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(generatedSql);
                            setCopiedSql(true);
                            setTimeout(() => setCopiedSql(false), 2000);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {copiedSql ? 'check' : 'content_copy'}
                          </span>
                          <span>{copiedSql ? 'Copied!' : 'Copy SQL'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([generatedSql], { type: 'text/sql' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `celtm_sovereign_question_${Date.now()}.sql`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">download</span>
                          <span>Download .sql</span>
                        </button>
                      </div>
                    </div>

                    <pre className="p-4 rounded-xl bg-slate-950 text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-72 border border-slate-800 leading-relaxed">
                      <code>{generatedSql}</code>
                    </pre>
                  </div>

                  {/* Panel B: Raw PostgreSQL Batch Execution Console */}
                  <div className="p-5 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
                      <div>
                        <h3 className="font-bold font-mono text-sm text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-purple-600 text-[18px]">terminal</span>
                          <span>Raw PostgreSQL Batch Execution Console</span>
                        </h3>
                        <p className="text-[11px] text-on-surface-variant">
                          Execute arbitrary transaction-wrapped SQL statements directly into the sovereign database.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRawSqlInput(`-- Sample Sovereign Batch Question Ingestion
DO $$
DECLARE
    v_qid UUID := gen_random_uuid();
BEGIN
    INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
    VALUES (v_qid, NULL, NULL, 'sa_' || substr(md5(random()::text), 1, 16));

    INSERT INTO celtm.question_versions (
        id, question_id, version, skill_id, stem, fingerprint, difficulty,
        question_type, rubric, answer_key, explanation, provenance, status, options, dimension
    ) VALUES (
        gen_random_uuid(), v_qid, 1, celtm.skill_id('sys'),
        'Explain the Byzantine Fault Tolerance algorithm mechanics under partial network partition.',
        md5('explain the byzantine fault tolerance algorithm mechanics'),
        'Hard', 'Long Answer (Rubric)', '{}'::jsonb,
        '{"modelAnswer": "PBFT requires 3f + 1 nodes to tolerate f faulty or malicious nodes across pre-prepare, prepare, and commit phases."}'::jsonb,
        'PBFT guarantees safety and liveness provided at most (n-1)/3 nodes are Byzantine.',
        'Super Admin Sovereign Bank', 'approved', '[]'::jsonb, 'sys'
    );

    INSERT INTO celtm.abl_scenarios (
        career_id, career_name, difficulty, dimension, scenario_title,
        scenario_context, read_time_seconds, verbal_time_seconds,
        rubric_criteria, expected_invariants, sample_solution_outline
    ) VALUES (
        'global', 'Global Academic Cohort', 'hard', 'sys',
        'Byzantine Fault Tolerance Defense',
        'Explain the Byzantine Fault Tolerance algorithm mechanics under partial network partition.',
        45, 90,
        '[{"criterion": "3f+1 Proof", "weight": 50}, {"criterion": "Quorum Commit Phase", "weight": 50}]'::jsonb,
        '["3f + 1 node requirement", "pre-prepare prepare commit phases"]'::jsonb,
        'State proof of 3f+1 and walk through two-phase message quorum'
    );
END $$;`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer self-start sm:self-auto"
                      >
                        <span className="material-symbols-outlined text-[14px]">auto_fix_high</span>
                        <span>Load Sample Script</span>
                      </button>
                    </div>

                    <textarea
                      rows={8}
                      placeholder="Paste your PostgreSQL SQL statements here (e.g. INSERT INTO celtm.questions...)..."
                      value={rawSqlInput}
                      onChange={(e) => setRawSqlInput(e.target.value)}
                      className="w-full p-3.5 rounded-xl bg-slate-950 text-slate-100 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-purple-500 border border-slate-800 leading-relaxed"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-mono text-on-surface-variant">
                        Atomic execution inside transaction block with safety validation.
                      </span>
                      <button
                        type="button"
                        disabled={isExecutingSql}
                        onClick={handleExecuteRawSql}
                        className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs font-mono flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                      >
                        {isExecutingSql ? (
                          <>
                            <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                            <span>Executing SQL...</span>
                          </>
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[16px]">play_arrow</span>
                            <span>Execute PostgreSQL Batch</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SOVEREIGN QUESTION CATALOG */}
              {qSectionTab === 'catalog' && (
                <div className="space-y-4">
                  {/* Search and Filters */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant">
                        search
                      </span>
                      <input
                        type="text"
                        value={qSearchQuery}
                        onChange={(e) => setQSearchQuery(e.target.value)}
                        placeholder="Search stem, dimension, or question type..."
                        className="w-full pl-9 pr-4 py-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 p-1 bg-surface-container rounded-xl self-start sm:self-auto border border-outline-variant/20">
                      {[
                        { id: 'all', label: `All (${workspace.questions?.length || 0})` },
                        { id: 'mcq', label: 'MCQ' },
                        { id: 'short', label: 'Short Answer' },
                        { id: 'long', label: 'Long Answer' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setQFilterType(f.id)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold font-mono transition-all cursor-pointer ${
                            qFilterType === f.id
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Catalog List */}
                  {filteredQuestions.length === 0 ? (
                    <div className="p-12 text-center rounded-2xl bg-surface-container/20 border border-outline-variant/20 space-y-2">
                      <span className="material-symbols-outlined text-[36px] text-on-surface-variant opacity-50">
                        quiz
                      </span>
                      <p className="text-xs text-on-surface-variant">
                        No sovereign questions found matching your filter criteria.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {filteredQuestions.map((q) => (
                        <div
                          key={q.version_id || q.question_id}
                          className="p-4 rounded-2xl bg-surface-container/30 border border-outline-variant/30 hover:border-purple-500/40 transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                        >
                          <div className="space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {/* Dimension Badge */}
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400">
                                {q.dimension}
                              </span>

                              {/* Question Type Badge */}
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-surface-container-high text-on-surface">
                                {q.question_type}
                              </span>

                              {/* Difficulty Badge */}
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  q.difficulty === 'Easy'
                                    ? 'bg-emerald-500/15 text-emerald-600'
                                    : q.difficulty === 'Hard'
                                    ? 'bg-rose-500/15 text-rose-600'
                                    : 'bg-amber-500/15 text-amber-600'
                                }`}
                              >
                                {q.difficulty}
                              </span>

                              {/* ABL Modality Ready Badge */}
                              {q.is_abl_ready ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[13px]">record_voice_over</span>
                                  <span>Oral Defense & CELTM Write Active</span>
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[13px]">desktop_windows</span>
                                  <span>CBT Benchmark Only</span>
                                </span>
                              )}
                            </div>

                            {/* Stem */}
                            <p className="text-xs text-on-surface font-medium leading-relaxed">
                              {q.stem}
                            </p>

                            {/* Explanation / Model Answer preview */}
                            {q.explanation && (
                              <p className="text-[11px] text-on-surface-variant font-mono line-clamp-2">
                                <span className="text-purple-600 font-bold">Rationale:</span> {q.explanation}
                              </p>
                            )}
                          </div>

                          {/* Delete Button */}
                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q.question_id)}
                              className="px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-mono text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title="Delete from sovereign question bank"
                            >
                              <span className="material-symbols-outlined text-[14px]">delete</span>
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 3. INSTITUTION DIRECTORY BENTO */}
            <section className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col gap-5">
              <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
                  <h2 className="font-headline font-bold text-xl text-on-surface">
                    Registered Institutions & Campuses
                  </h2>
                </div>
                <span className="text-xs font-mono font-bold text-on-surface-variant">
                  {workspace.institutions.length} Campuses Active
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {workspace.institutions.map((i) => {
                  const assignedStaff = [...workspace.staff, ...workspace.pending].filter(
                    (s) => s.institution_id === i.id,
                  );

                  return (
                    <article
                      key={i.id}
                      className="rounded-2xl bg-surface-container-low dark:bg-[#16161b] border border-outline-variant/20 dark:border-white/5 p-5 flex flex-col justify-between gap-4 hover:border-purple-500/40 transition-all shadow-xs"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-headline font-bold text-base text-on-surface">
                            {i.name}
                          </h3>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase shrink-0 ${
                              i.signup_enabled
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                : "bg-surface-container text-on-surface-variant border border-outline-variant/30"
                            }`}
                          >
                            {i.signup_enabled ? "Open Signup" : "Restricted"}
                          </span>
                        </div>

                        <p className="text-[11px] text-on-surface-variant font-mono mt-1">
                          ID: {i.id}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-outline-variant/20 space-y-2">
                        <span className="text-[10px] font-mono uppercase font-bold text-on-surface-variant block">
                          Assigned Staff ({assignedStaff.length}):
                        </span>

                        {assignedStaff.length === 0 ? (
                          <span className="text-xs text-on-surface-variant italic">
                            No faculty assigned yet.
                          </span>
                        ) : (
                          <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                            {assignedStaff.map((s, index) => (
                              <div
                                key={s.email + index}
                                className="p-2 rounded-xl bg-surface-container-lowest dark:bg-[#111114] border border-outline-variant/20 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="font-mono text-[11px] text-on-surface truncate">
                                  {s.email}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-300 font-mono text-[10px] font-bold uppercase shrink-0">
                                  {s.role}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* 5. SOVEREIGN QUESTION BANK & INGESTION NODE */}
            <section className="p-6 sm:p-8 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant/20">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-purple-600 dark:text-purple-400 text-[26px]">
                      account_tree
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold font-headline text-on-surface">
                      Sovereign Question Bank & Ingestion Node
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-on-surface-variant max-w-3xl">
                    Feed sovereign benchmark questions directly into the database. Short Answer and Long Answer questions automatically feed into <strong className="text-purple-600 dark:text-purple-400">Oral Defense</strong> (verbal) and <strong className="text-purple-600 dark:text-purple-400">CELTM Write</strong> (written) assessments, while Multiple Choice (MCQ) feeds the CBT objective exam engine.
                  </p>
                </div>

                {/* Sub-tab Switcher */}
                <div className="flex items-center gap-1.5 p-1 bg-surface-container rounded-2xl shrink-0 self-start sm:self-auto border border-outline-variant/20">
                  <button
                    type="button"
                    onClick={() => setQSectionTab('push')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'push'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">add_task</span>
                    <span>Push 1 Question</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQSectionTab('sql')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'sql'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">terminal</span>
                    <span>PostgreSQL Format & SQL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQSectionTab('catalog')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'catalog'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">database</span>
                    <span>Sovereign Catalog ({workspace.questions?.length || 0})</span>
                  </button>
                </div>
              </div>

              {/* TAB 1: PUSH 1 QUESTION EACH (INTERACTIVE AUTHORING FORM) */}
              {qSectionTab === 'push' && (
                <div className="space-y-6">
                  {qSuccessMessage && (
                    <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                      <span className="material-symbols-outlined text-[20px]">check_circle</span>
                      <span>{qSuccessMessage}</span>
                    </div>
                  )}

                  {/* Mode / Capability Notice Banner */}
                  <div className={`p-4 rounded-2xl border flex items-start gap-3 transition-colors ${
                    qScoringMode === 'options'
                      ? 'bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-200'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                  }`}>
                    <span className="material-symbols-outlined text-[22px] shrink-0 mt-0.5">
                      {qScoringMode === 'options' ? 'info' : 'verified'}
                    </span>
                    <div className="text-xs space-y-1">
                      <div className="font-bold font-mono uppercase tracking-wider">
                        {qScoringMode === 'options'
                          ? 'Assessment Destination: CBT Objective Benchmark Exam Engine'
                          : 'Assessment Destination: Oral Defense (Verbal) + CELTM Write (Written) + CBT'}
                      </div>
                      <p className="leading-relaxed opacity-90">
                        {qScoringMode === 'options'
                          ? 'Multiple Choice (MCQ) questions are fed into the foundational CBT benchmark exam engine with automated option-checking. They are strictly excluded from Oral Defense & CELTM Write.'
                          : 'Short Answer and Long Answer questions automatically feed into both the CBT engine AND the Oral Defense & CELTM Write scenario repositories with architectural invariants and rubric criteria.'}
                      </p>
                    </div>
                  </div>

                  <div className="p-6 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-5">
                    {/* Row 1: Question Type & Scoring Mode */}
                    <div className="flex flex-col gap-2">
                      <label className="font-bold text-xs text-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-purple-600 text-[16px]">tune</span>
                        <span>Question Modality & Ingestion Type</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { id: 'Multiple Choice (MCQ)', label: 'MCQ (CBT Only)', icon: 'check_box', mode: 'options' },
                          { id: 'Short Answer (Deterministic)', label: 'Short Answer (Oral / Written / CBT)', icon: 'short_text', mode: 'deterministic' },
                          { id: 'Long Answer (Rubric)', label: 'Long Answer (Oral / Written / CBT)', icon: 'subject', mode: 'rubric' },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleQTypeChange(t.id)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold font-mono flex items-center gap-1.5 transition-all cursor-pointer ${
                              qType === t.id
                                ? 'bg-purple-600 text-white shadow-xs'
                                : 'bg-surface-container border border-outline-variant/30 text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
                            <span>{t.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Row 2: Subject/Dimension, Difficulty, Target Career */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Subject / Capability Dimension */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface flex items-center gap-1">
                          <span className="material-symbols-outlined text-purple-600 text-[14px]">school</span>
                          <span>Subject / Capability Dimension</span>
                        </label>
                        <input
                          type="text"
                          list="sovereign-dim-suggestions"
                          value={qDimension}
                          onChange={(e) => setQDimension(e.target.value)}
                          placeholder="e.g. Operating Systems, sys, ai, dat, fra..."
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                        />
                        <datalist id="sovereign-dim-suggestions">
                          <option value="Operating Systems">Operating Systems</option>
                          <option value="Computer Networks">Computer Networks</option>
                          <option value="Distributed Systems">Distributed Systems</option>
                          <option value="Database Engineering">Database Engineering</option>
                          <option value="Cloud Architecture">Cloud Architecture</option>
                          <option value="sys">sys · Systems & Engineering Craft</option>
                          <option value="ai">ai · Applied AI & ML</option>
                          <option value="dat">dat · Data Systems & Algorithms</option>
                          <option value="fra">fra · Architecture & Frameworks</option>
                          <option value="com">com · Communication & Synthesis</option>
                          <option value="del">del · Delivery & Resilience</option>
                        </datalist>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {['sys', 'ai', 'dat', 'fra', 'Operating Systems', 'Distributed Systems'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQDimension(preset)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-all ${
                                qDimension === preset
                                  ? 'bg-purple-600 text-white font-bold'
                                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Target Difficulty */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface">Target Difficulty</label>
                        <select
                          value={qDifficulty}
                          onChange={(e) => setQDifficulty(e.target.value as typeof qDifficulty)}
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                        >
                          <option value="Easy">Easy (Foundational Invariant)</option>
                          <option value="Medium">Medium (Application & Scale)</option>
                          <option value="Hard">Hard (Failure Modes & Architecture)</option>
                        </select>
                      </div>

                      {/* Target Career / Track */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface">Target Career / Track</label>
                        <input
                          type="text"
                          value={qTargetCareer}
                          onChange={(e) => setQTargetCareer(e.target.value)}
                          placeholder="Global / All Specializations"
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                        />
                        <div className="flex flex-wrap gap-1 pt-1">
                          {['Global / All Specializations', 'ai-systems-architect', 'backend-systems-engineer', 'fullstack-engineer'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQTargetCareer(preset)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono truncate max-w-[160px] cursor-pointer transition-all ${
                                qTargetCareer === preset
                                  ? 'bg-purple-600 text-white font-bold'
                                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Row 3: Question Stem / Prompt */}
                    <div className="flex flex-col gap-1.5">
                      <label className="font-bold text-xs text-on-surface">Question Stem / Technical Prompt</label>
                      <textarea
                        rows={3}
                        placeholder="e.g. In an event-driven architecture, what prevents dual-write anomalies between Postgres and Kafka during unexpected process crash?"
                        value={qStem}
                        onChange={(e) => setQStem(e.target.value)}
                        className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium leading-relaxed"
                      />
                    </div>

                    {/* Row 4: Answer Content Based on Modality */}
                    {qScoringMode === 'options' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-xs text-on-surface">
                            Options & Radio Selection for Correct Choice
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setQOptions(['True', 'False', '', ''])}
                              className="text-[10px] text-purple-600 hover:underline font-mono"
                            >
                              Fill True/False
                            </button>
                            <span className="text-[10px] text-on-surface-variant font-mono">
                              Click radio button for correct answer
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {qOptions.map((opt, idx) => (
                            <div
                              key={idx}
                              className={`p-2.5 rounded-xl border flex items-center gap-2 transition-all ${
                                qCorrectIndex === idx
                                  ? 'border-emerald-500 bg-emerald-500/10'
                                  : 'border-outline-variant/30 bg-surface-container'
                              }`}
                            >
                              <input
                                type="radio"
                                name="saCorrectChoice"
                                checked={qCorrectIndex === idx}
                                onChange={() => setQCorrectIndex(idx)}
                                className="cursor-pointer accent-emerald-600"
                                id={`sa-opt-${idx}`}
                              />
                              <label htmlFor={`sa-opt-${idx}`} className="font-mono font-bold text-xs cursor-pointer">
                                {String.fromCharCode(65 + idx)}.
                              </label>
                              <input
                                type="text"
                                placeholder={`Option ${String.fromCharCode(65 + idx)} text`}
                                value={opt}
                                onChange={(e) => {
                                  const next = [...qOptions];
                                  next[idx] = e.target.value;
                                  setQOptions(next);
                                }}
                                className="flex-1 bg-transparent border-0 text-on-surface text-xs focus:outline-none font-medium"
                              />
                              {qCorrectIndex === idx && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-mono text-[9px] font-bold">
                                  CORRECT
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {qScoringMode === 'deterministic' && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-xs text-on-surface">
                            Deterministic Correct Answer Key (Short Answer)
                          </label>
                          <span className="text-[10px] text-on-surface-variant font-mono">
                            Separate acceptable aliases with |
                          </span>
                        </div>
                        <input
                          type="text"
                          placeholder="e.g. Transactional Outbox|Outbox Pattern|CDC Outbox"
                          value={qShortAnswer}
                          onChange={(e) => setQShortAnswer(e.target.value)}
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:border-purple-600"
                        />
                        <span className="text-[10px] text-on-surface-variant">
                          In Oral Defense and CELTM Write sessions, this key supplies the ground-truth technical invariant for evaluation.
                        </span>
                      </div>
                    )}

                    {qScoringMode === 'rubric' && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <label className="font-bold text-xs text-on-surface">
                          Model Answer & Evaluation Rubric Criteria (Long Answer)
                        </label>
                        <textarea
                          rows={3}
                          placeholder="e.g. Must detail outbox table write within DB transaction, CDC/Debezium log polling, at-least-once message delivery, and consumer idempotency."
                          value={qLongAnswer}
                          onChange={(e) => setQLongAnswer(e.target.value)}
                          className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium leading-relaxed"
                        />
                        <span className="text-[10px] text-on-surface-variant">
                          Synthesized into oral defense rubrics and automated grading invariants across both verbal defense and written engineering sheets.
                        </span>
                      </div>
                    )}

                    {/* Pedagogical Explanation */}
                    <div className="flex flex-col gap-1.5">
                      <label className="font-bold text-xs text-on-surface">
                        Pedagogical Explanation & Academic Rationale (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. The Transactional Outbox pattern guarantees atomicity between database mutations and outbox message publishing without 2PC."
                        value={qExplanation}
                        onChange={(e) => setQExplanation(e.target.value)}
                        className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    {/* Defense Timers (For Oral & Written) */}
                    {qScoringMode !== 'options' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                        <div className="flex flex-col gap-1">
                          <label className="font-bold text-[11px] text-on-surface">Read/Prep Time (Seconds)</label>
                          <input
                            type="number"
                            value={qReadTimeSeconds}
                            onChange={(e) => setQReadTimeSeconds(parseInt(e.target.value) || 45)}
                            className="p-2 rounded-lg bg-surface-container border border-outline-variant/30 text-xs font-mono"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="font-bold text-[11px] text-on-surface">Defense / Writing Time (Seconds)</label>
                          <input
                            type="number"
                            value={qVerbalTimeSeconds}
                            onChange={(e) => setQVerbalTimeSeconds(parseInt(e.target.value) || 90)}
                            className="p-2 rounded-lg bg-surface-container border border-outline-variant/30 text-xs font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {/* Submit Button */}
                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        disabled={isSubmittingQuestion}
                        onClick={handleFeedSingleQuestion}
                        className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-xs cursor-pointer transition-all"
                      >
                        {isSubmittingQuestion ? (
                          <>
                            <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                            <span>Ingesting Question to DB...</span>
                          </>
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[16px]">cloud_upload</span>
                            <span>Push Question to Sovereign DB</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: POSTGRESQL FORMAT AVAILABILITY & SQL CONSOLE */}
              {qSectionTab === 'sql' && (
                <div className="space-y-6">
                  {/* Status Banner */}
                  {sqlExecuteResult && (
                    <div
                      className={`p-4 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                        sqlExecuteResult.ok
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {sqlExecuteResult.ok ? 'check_circle' : 'error'}
                      </span>
                      <span>
                        {sqlExecuteResult.message}{' '}
                        {sqlExecuteResult.rowCount !== undefined && `(${sqlExecuteResult.rowCount} rows affected)`}
                      </span>
                    </div>
                  )}

                  {/* Panel A: Live Generated PostgreSQL Syntax */}
                  <div className="p-5 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
                      <div>
                        <h3 className="font-bold font-mono text-sm text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-purple-600 text-[18px]">code</span>
                          <span>Live Generated PostgreSQL DDL & DML Ingestion Syntax</span>
                        </h3>
                        <p className="text-[11px] text-on-surface-variant">
                          Dynamically compiled from your current authoring inputs. Ready for execution in psql, Supabase SQL Editor, or the console below.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(generatedSql);
                            setCopiedSql(true);
                            setTimeout(() => setCopiedSql(false), 2000);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {copiedSql ? 'check' : 'content_copy'}
                          </span>
                          <span>{copiedSql ? 'Copied!' : 'Copy SQL'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([generatedSql], { type: 'text/sql' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `celtm_sovereign_question_${Date.now()}.sql`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">download</span>
                          <span>Download .sql</span>
                        </button>
                      </div>
                    </div>

                    <pre className="p-4 rounded-xl bg-slate-950 text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-72 border border-slate-800 leading-relaxed">
                      <code>{generatedSql}</code>
                    </pre>
                  </div>

                  {/* Panel B: Raw PostgreSQL Batch Execution Console */}
                  <div className="p-5 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
                      <div>
                        <h3 className="font-bold font-mono text-sm text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-purple-600 text-[18px]">terminal</span>
                          <span>Raw PostgreSQL Batch Execution Console</span>
                        </h3>
                        <p className="text-[11px] text-on-surface-variant">
                          Execute arbitrary transaction-wrapped SQL statements directly into the sovereign database.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRawSqlInput(`-- Sample Sovereign Batch Question Ingestion
DO $$
DECLARE
    v_qid UUID := gen_random_uuid();
BEGIN
    INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
    VALUES (v_qid, NULL, NULL, 'sa_' || substr(md5(random()::text), 1, 16));

    INSERT INTO celtm.question_versions (
        id, question_id, version, skill_id, stem, fingerprint, difficulty,
        question_type, rubric, answer_key, explanation, provenance, status, options, dimension
    ) VALUES (
        gen_random_uuid(), v_qid, 1, celtm.skill_id('sys'),
        'Explain the Byzantine Fault Tolerance algorithm mechanics under partial network partition.',
        md5('explain the byzantine fault tolerance algorithm mechanics'),
        'Hard', 'Long Answer (Rubric)', '{}'::jsonb,
        '{"modelAnswer": "PBFT requires 3f + 1 nodes to tolerate f faulty or malicious nodes across pre-prepare, prepare, and commit phases."}'::jsonb,
        'PBFT guarantees safety and liveness provided at most (n-1)/3 nodes are Byzantine.',
        'Super Admin Sovereign Bank', 'approved', '[]'::jsonb, 'sys'
    );

    INSERT INTO celtm.abl_scenarios (
        career_id, career_name, difficulty, dimension, scenario_title,
        scenario_context, read_time_seconds, verbal_time_seconds,
        rubric_criteria, expected_invariants, sample_solution_outline
    ) VALUES (
        'global', 'Global Academic Cohort', 'hard', 'sys',
        'Byzantine Fault Tolerance Defense',
        'Explain the Byzantine Fault Tolerance algorithm mechanics under partial network partition.',
        45, 90,
        '[{"criterion": "3f+1 Proof", "weight": 50}, {"criterion": "Quorum Commit Phase", "weight": 50}]'::jsonb,
        '["3f + 1 node requirement", "pre-prepare prepare commit phases"]'::jsonb,
        'State proof of 3f+1 and walk through two-phase message quorum'
    );
END $$;`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer self-start sm:self-auto"
                      >
                        <span className="material-symbols-outlined text-[14px]">auto_fix_high</span>
                        <span>Load Sample Script</span>
                      </button>
                    </div>

                    <textarea
                      rows={8}
                      placeholder="Paste your PostgreSQL SQL statements here (e.g. INSERT INTO celtm.questions...)..."
                      value={rawSqlInput}
                      onChange={(e) => setRawSqlInput(e.target.value)}
                      className="w-full p-3.5 rounded-xl bg-slate-950 text-slate-100 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-purple-500 border border-slate-800 leading-relaxed"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-mono text-on-surface-variant">
                        Atomic execution inside transaction block with safety validation.
                      </span>
                      <button
                        type="button"
                        disabled={isExecutingSql}
                        onClick={handleExecuteRawSql}
                        className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs font-mono flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                      >
                        {isExecutingSql ? (
                          <>
                            <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                            <span>Executing SQL...</span>
                          </>
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[16px]">play_arrow</span>
                            <span>Execute PostgreSQL Batch</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SOVEREIGN QUESTION CATALOG */}
              {qSectionTab === 'catalog' && (
                <div className="space-y-4">
                  {/* Search and Filters */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant">
                        search
                      </span>
                      <input
                        type="text"
                        value={qSearchQuery}
                        onChange={(e) => setQSearchQuery(e.target.value)}
                        placeholder="Search stem, dimension, or question type..."
                        className="w-full pl-9 pr-4 py-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 p-1 bg-surface-container rounded-xl self-start sm:self-auto border border-outline-variant/20">
                      {[
                        { id: 'all', label: `All (${workspace.questions?.length || 0})` },
                        { id: 'mcq', label: 'MCQ' },
                        { id: 'short', label: 'Short Answer' },
                        { id: 'long', label: 'Long Answer' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setQFilterType(f.id)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold font-mono transition-all cursor-pointer ${
                            qFilterType === f.id
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Catalog List */}
                  {filteredQuestions.length === 0 ? (
                    <div className="p-12 text-center rounded-2xl bg-surface-container/20 border border-outline-variant/20 space-y-2">
                      <span className="material-symbols-outlined text-[36px] text-on-surface-variant opacity-50">
                        quiz
                      </span>
                      <p className="text-xs text-on-surface-variant">
                        No sovereign questions found matching your filter criteria.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {filteredQuestions.map((q) => (
                        <div
                          key={q.version_id || q.question_id}
                          className="p-4 rounded-2xl bg-surface-container/30 border border-outline-variant/30 hover:border-purple-500/40 transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                        >
                          <div className="space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {/* Dimension Badge */}
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400">
                                {q.dimension}
                              </span>

                              {/* Question Type Badge */}
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-surface-container-high text-on-surface">
                                {q.question_type}
                              </span>

                              {/* Difficulty Badge */}
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  q.difficulty === 'Easy'
                                    ? 'bg-emerald-500/15 text-emerald-600'
                                    : q.difficulty === 'Hard'
                                    ? 'bg-rose-500/15 text-rose-600'
                                    : 'bg-amber-500/15 text-amber-600'
                                }`}
                              >
                                {q.difficulty}
                              </span>

                              {/* ABL Modality Ready Badge */}
                              {q.is_abl_ready ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[13px]">record_voice_over</span>
                                  <span>Oral Defense & CELTM Write Active</span>
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[13px]">desktop_windows</span>
                                  <span>CBT Benchmark Only</span>
                                </span>
                              )}
                            </div>

                            {/* Stem */}
                            <p className="text-xs text-on-surface font-medium leading-relaxed">
                              {q.stem}
                            </p>

                            {/* Explanation / Model Answer preview */}
                            {q.explanation && (
                              <p className="text-[11px] text-on-surface-variant font-mono line-clamp-2">
                                <span className="text-purple-600 font-bold">Rationale:</span> {q.explanation}
                              </p>
                            )}
                          </div>

                          {/* Delete Button */}
                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q.question_id)}
                              className="px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-mono text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title="Delete from sovereign question bank"
                            >
                              <span className="material-symbols-outlined text-[14px]">delete</span>
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 4. OPPORTUNITIES & WEEKLY BRIEFINGS COMMAND CENTER */}
            <section className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col gap-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-outline-variant/20">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]">campaign</span>
                  </div>
                  <div>
                    <h2 className="font-headline font-bold text-xl text-on-surface">
                      Opportunities & Weekly Briefings
                    </h2>
                    <p className="text-xs text-on-surface-variant font-medium">
                      Publish curated career opportunities and technical briefings to learners globally or by campus.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-surface-container border border-outline-variant/30 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => { setPubActiveTab('create'); setPubKind('opportunity'); }}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                      pubActiveTab === 'create' && pubKind === 'opportunity'
                        ? 'bg-purple-600 text-white font-bold shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">work</span>
                    <span>New Opportunity</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setPubActiveTab('create'); setPubKind('briefing'); }}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                      pubActiveTab === 'create' && pubKind === 'briefing'
                        ? 'bg-purple-600 text-white font-bold shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">newspaper</span>
                    <span>New Weekly Briefing</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPubActiveTab('list')}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                      pubActiveTab === 'list'
                        ? 'bg-purple-600 text-white font-bold shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">list</span>
                    <span>Active Feed ({workspace.publications?.length || 0})</span>
                  </button>
                </div>
              </div>

              {pubSuccess && (
                <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">check_circle</span>
                  <span>{pubSuccess}</span>
                </div>
              )}

              {pubActiveTab === 'create' ? (
                <form onSubmit={handleCreatePublication} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                        {pubKind === 'opportunity' ? 'Opportunity Title / Role' : 'Briefing Headline'}
                      </label>
                      <input
                        required
                        minLength={3}
                        maxLength={200}
                        value={pubTitle}
                        onChange={(e) => setPubTitle(e.target.value)}
                        placeholder={pubKind === 'opportunity' ? 'e.g. Staff ML Systems Engineer (Distributed Training)' : 'e.g. Speculative Decoding & KV Cache Quantization in vLLM'}
                        className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-medium placeholder:text-on-surface-variant/40"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                        Target Institution
                      </label>
                      <select
                        value={pubInstitutionId}
                        onChange={(e) => setPubInstitutionId(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors cursor-pointer"
                      >
                        <option value="">All Campuses & Global Network</option>
                        {workspace.institutions.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {pubKind === 'briefing' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                          Capability Dimension Tag
                        </label>
                        <select
                          value={pubDimension}
                          onChange={(e) => setPubDimension(e.target.value)}
                          className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors cursor-pointer"
                        >
                          <option value="sys">Systems & Engineering Craft (SYS)</option>
                          <option value="ai">Applied AI Fluency (AIF)</option>
                          <option value="dat">Data Reasoning (DAT)</option>
                          <option value="fra">Problem Framing (FRA)</option>
                          <option value="com">Communication & Influence (COM)</option>
                          <option value="del">Delivery & Ownership (DEL)</option>
                        </select>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                          Reference / arXiv / Technical Link <span className="text-on-surface-variant font-normal lowercase">(optional)</span>
                        </label>
                        <input
                          type="url"
                          value={pubUrl}
                          onChange={(e) => setPubUrl(e.target.value)}
                          placeholder="https://arxiv.org/abs/... or https://github.com/..."
                          className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-mono placeholder:text-on-surface-variant/40"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                          Application / Job URL <span className="text-on-surface-variant font-normal lowercase">(optional)</span>
                        </label>
                        <input
                          type="url"
                          value={pubUrl}
                          onChange={(e) => setPubUrl(e.target.value)}
                          placeholder="https://company.com/careers/... or email application URL"
                          className="w-full h-11 px-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-mono placeholder:text-on-surface-variant/40"
                        />
                      </div>

                      <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 space-y-3">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                            Minimum Capability Thresholds Required (0 - 100)
                          </label>
                          <span className="text-[11px] text-on-surface-variant font-mono">
                            Used to match student readiness scores
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                          {[
                            { key: 'ai', label: 'AI Fluency (AIF)' },
                            { key: 'sys', label: 'Systems (SYS)' },
                            { key: 'dat', label: 'Data (DAT)' },
                            { key: 'fra', label: 'Framing (FRA)' },
                            { key: 'com', label: 'Comm (COM)' },
                            { key: 'del', label: 'Delivery (DEL)' },
                          ].map((d) => (
                            <div key={d.key} className="space-y-1">
                              <span className="text-[10px] font-mono text-on-surface-variant font-bold block">
                                {d.label}
                              </span>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={pubRequirements[d.key] || 0}
                                onChange={(e) =>
                                  setPubRequirements((prev) => ({
                                    ...prev,
                                    [d.key]: Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0)),
                                  }))
                                }
                                className="w-full h-9 px-2 text-center rounded-lg bg-surface-container-lowest border border-outline-variant/30 text-xs font-mono font-bold text-on-surface focus:outline-none focus:border-purple-600"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-on-surface font-mono uppercase tracking-wider">
                      {pubKind === 'opportunity' ? 'Role Description, Mission & Why Apply' : 'Weekly Briefing Takeaways & Invariants'}
                    </label>
                    <textarea
                      required
                      minLength={10}
                      maxLength={10000}
                      rows={4}
                      value={pubBody}
                      onChange={(e) => setPubBody(e.target.value)}
                      placeholder={pubKind === 'opportunity' ? 'Describe the responsibilities, expected impact, engineering challenges, and why students should apply...' : 'Provide key takeaways, architecture changes, production invariants, and actionable learning points for students this week...'}
                      className="w-full p-4 rounded-xl bg-surface-container-low border border-outline-variant/30 text-xs text-on-surface focus:outline-none focus:border-purple-600 transition-colors font-medium placeholder:text-on-surface-variant/40 leading-relaxed"
                    />
                  </div>

                  <button
                    disabled={busy}
                    type="submit"
                    className="px-6 py-3 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 self-start"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {pubKind === 'opportunity' ? 'publish' : 'send'}
                    </span>
                    <span>
                      {pubKind === 'opportunity' ? 'Publish Opportunity to Portal' : 'Publish Weekly Briefing'}
                    </span>
                  </button>
                </form>
              ) : (
                <div className="space-y-3">
                  {!workspace.publications || workspace.publications.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-surface-container-low text-center text-xs text-on-surface-variant">
                      No publications added yet. Use the tabs above to post opportunities or weekly briefings.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {workspace.publications.map((p) => (
                        <div
                          key={p.id}
                          className="p-5 rounded-2xl bg-surface-container-low dark:bg-[#16161b] border border-outline-variant/20 flex flex-col justify-between gap-3 shadow-xs hover:border-purple-500/40 transition-all"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${
                                  p.kind === 'opportunity'
                                    ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30'
                                    : 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                                }`}
                              >
                                {p.kind}
                              </span>
                              <span className="text-[10px] font-mono text-on-surface-variant">
                                {p.institution_name || 'All Campuses (Global)'}
                              </span>
                            </div>

                            <h3 className="font-headline font-bold text-base text-on-surface leading-snug">
                              {p.title}
                            </h3>

                            <p className="text-xs text-on-surface-variant line-clamp-3 leading-relaxed">
                              {p.body}
                            </p>

                            {p.dimension && (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                                Dimension: {p.dimension.toUpperCase()}
                              </span>
                            )}
                          </div>

                          <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-between text-xs">
                            <span className="text-[10px] font-mono text-on-surface-variant">
                              {new Date(p.created_at).toLocaleDateString()}
                            </span>
                            <div className="flex items-center gap-2">
                              {p.url && (
                                <a
                                  href={p.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline font-bold text-[11px] flex items-center gap-1"
                                >
                                  <span>View Link</span>
                                  <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDeletePublication(p.id)}
                                className="px-3 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-mono text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                Unpublish
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>



            {/* 5. SOVEREIGN QUESTION BANK & INGESTION NODE */}
            <section className="p-6 sm:p-8 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant/20">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-purple-600 dark:text-purple-400 text-[26px]">
                      account_tree
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold font-headline text-on-surface">
                      Sovereign Question Bank & Ingestion Node
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-on-surface-variant max-w-3xl">
                    Feed sovereign benchmark questions directly into the database. Short Answer and Long Answer questions automatically feed into <strong className="text-purple-600 dark:text-purple-400">Oral Defense</strong> (verbal) and <strong className="text-purple-600 dark:text-purple-400">CELTM Write</strong> (written) assessments, while Multiple Choice (MCQ) feeds the CBT objective exam engine.
                  </p>
                </div>

                {/* Sub-tab Switcher */}
                <div className="flex items-center gap-1.5 p-1 bg-surface-container rounded-2xl shrink-0 self-start sm:self-auto border border-outline-variant/20">
                  <button
                    type="button"
                    onClick={() => setQSectionTab('push')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'push'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">add_task</span>
                    <span>Push 1 Question</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQSectionTab('sql')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'sql'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">terminal</span>
                    <span>PostgreSQL Format & SQL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQSectionTab('catalog')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'catalog'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">database</span>
                    <span>Sovereign Catalog ({workspace.questions?.length || 0})</span>
                  </button>
                </div>
              </div>

              {/* TAB 1: PUSH 1 QUESTION EACH (INTERACTIVE AUTHORING FORM) */}
              {qSectionTab === 'push' && (
                <div className="space-y-6">
                  {qSuccessMessage && (
                    <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                      <span className="material-symbols-outlined text-[20px]">check_circle</span>
                      <span>{qSuccessMessage}</span>
                    </div>
                  )}

                  {/* Mode / Capability Notice Banner */}
                  <div className={`p-4 rounded-2xl border flex items-start gap-3 transition-colors ${
                    qScoringMode === 'options'
                      ? 'bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-200'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                  }`}>
                    <span className="material-symbols-outlined text-[22px] shrink-0 mt-0.5">
                      {qScoringMode === 'options' ? 'info' : 'verified'}
                    </span>
                    <div className="text-xs space-y-1">
                      <div className="font-bold font-mono uppercase tracking-wider">
                        {qScoringMode === 'options'
                          ? 'Assessment Destination: CBT Objective Benchmark Exam Engine'
                          : 'Assessment Destination: Oral Defense (Verbal) + CELTM Write (Written) + CBT'}
                      </div>
                      <p className="leading-relaxed opacity-90">
                        {qScoringMode === 'options'
                          ? 'Multiple Choice (MCQ) questions are fed into the foundational CBT benchmark exam engine with automated option-checking. They are strictly excluded from Oral Defense & CELTM Write.'
                          : 'Short Answer and Long Answer questions automatically feed into both the CBT engine AND the Oral Defense & CELTM Write scenario repositories with architectural invariants and rubric criteria.'}
                      </p>
                    </div>
                  </div>

                  <div className="p-6 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-5">
                    {/* Row 1: Question Type & Scoring Mode */}
                    <div className="flex flex-col gap-2">
                      <label className="font-bold text-xs text-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-purple-600 text-[16px]">tune</span>
                        <span>Question Modality & Ingestion Type</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { id: 'Multiple Choice (MCQ)', label: 'MCQ (CBT Only)', icon: 'check_box', mode: 'options' },
                          { id: 'Short Answer (Deterministic)', label: 'Short Answer (Oral / Written / CBT)', icon: 'short_text', mode: 'deterministic' },
                          { id: 'Long Answer (Rubric)', label: 'Long Answer (Oral / Written / CBT)', icon: 'subject', mode: 'rubric' },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleQTypeChange(t.id)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold font-mono flex items-center gap-1.5 transition-all cursor-pointer ${
                              qType === t.id
                                ? 'bg-purple-600 text-white shadow-xs'
                                : 'bg-surface-container border border-outline-variant/30 text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
                            <span>{t.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Row 2: Subject/Dimension, Difficulty, Target Career */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Subject / Capability Dimension */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface flex items-center gap-1">
                          <span className="material-symbols-outlined text-purple-600 text-[14px]">school</span>
                          <span>Subject / Capability Dimension</span>
                        </label>
                        <input
                          type="text"
                          list="sovereign-dim-suggestions"
                          value={qDimension}
                          onChange={(e) => setQDimension(e.target.value)}
                          placeholder="e.g. Operating Systems, sys, ai, dat, fra..."
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                        />
                        <datalist id="sovereign-dim-suggestions">
                          <option value="Operating Systems">Operating Systems</option>
                          <option value="Computer Networks">Computer Networks</option>
                          <option value="Distributed Systems">Distributed Systems</option>
                          <option value="Database Engineering">Database Engineering</option>
                          <option value="Cloud Architecture">Cloud Architecture</option>
                          <option value="sys">sys · Systems & Engineering Craft</option>
                          <option value="ai">ai · Applied AI & ML</option>
                          <option value="dat">dat · Data Systems & Algorithms</option>
                          <option value="fra">fra · Architecture & Frameworks</option>
                          <option value="com">com · Communication & Synthesis</option>
                          <option value="del">del · Delivery & Resilience</option>
                        </datalist>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {['sys', 'ai', 'dat', 'fra', 'Operating Systems', 'Distributed Systems'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQDimension(preset)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-all ${
                                qDimension === preset
                                  ? 'bg-purple-600 text-white font-bold'
                                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Target Difficulty */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface">Target Difficulty</label>
                        <select
                          value={qDifficulty}
                          onChange={(e) => setQDifficulty(e.target.value as typeof qDifficulty)}
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                        >
                          <option value="Easy">Easy (Foundational Invariant)</option>
                          <option value="Medium">Medium (Application & Scale)</option>
                          <option value="Hard">Hard (Failure Modes & Architecture)</option>
                        </select>
                      </div>

                      {/* Target Career / Track */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface">Target Career / Track</label>
                        <input
                          type="text"
                          value={qTargetCareer}
                          onChange={(e) => setQTargetCareer(e.target.value)}
                          placeholder="Global / All Specializations"
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                        />
                        <div className="flex flex-wrap gap-1 pt-1">
                          {['Global / All Specializations', 'ai-systems-architect', 'backend-systems-engineer', 'fullstack-engineer'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQTargetCareer(preset)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono truncate max-w-[160px] cursor-pointer transition-all ${
                                qTargetCareer === preset
                                  ? 'bg-purple-600 text-white font-bold'
                                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Row 3: Question Stem / Prompt */}
                    <div className="flex flex-col gap-1.5">
                      <label className="font-bold text-xs text-on-surface">Question Stem / Technical Prompt</label>
                      <textarea
                        rows={3}
                        placeholder="e.g. In an event-driven architecture, what prevents dual-write anomalies between Postgres and Kafka during unexpected process crash?"
                        value={qStem}
                        onChange={(e) => setQStem(e.target.value)}
                        className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium leading-relaxed"
                      />
                    </div>

                    {/* Row 4: Answer Content Based on Modality */}
                    {qScoringMode === 'options' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-xs text-on-surface">
                            Options & Radio Selection for Correct Choice
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setQOptions(['True', 'False', '', ''])}
                              className="text-[10px] text-purple-600 hover:underline font-mono"
                            >
                              Fill True/False
                            </button>
                            <span className="text-[10px] text-on-surface-variant font-mono">
                              Click radio button for correct answer
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {qOptions.map((opt, idx) => (
                            <div
                              key={idx}
                              className={`p-2.5 rounded-xl border flex items-center gap-2 transition-all ${
                                qCorrectIndex === idx
                                  ? 'border-emerald-500 bg-emerald-500/10'
                                  : 'border-outline-variant/30 bg-surface-container'
                              }`}
                            >
                              <input
                                type="radio"
                                name="saCorrectChoice"
                                checked={qCorrectIndex === idx}
                                onChange={() => setQCorrectIndex(idx)}
                                className="cursor-pointer accent-emerald-600"
                                id={`sa-opt-${idx}`}
                              />
                              <label htmlFor={`sa-opt-${idx}`} className="font-mono font-bold text-xs cursor-pointer">
                                {String.fromCharCode(65 + idx)}.
                              </label>
                              <input
                                type="text"
                                placeholder={`Option ${String.fromCharCode(65 + idx)} text`}
                                value={opt}
                                onChange={(e) => {
                                  const next = [...qOptions];
                                  next[idx] = e.target.value;
                                  setQOptions(next);
                                }}
                                className="flex-1 bg-transparent border-0 text-on-surface text-xs focus:outline-none font-medium"
                              />
                              {qCorrectIndex === idx && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-mono text-[9px] font-bold">
                                  CORRECT
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {qScoringMode === 'deterministic' && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-xs text-on-surface">
                            Deterministic Correct Answer Key (Short Answer)
                          </label>
                          <span className="text-[10px] text-on-surface-variant font-mono">
                            Separate acceptable aliases with |
                          </span>
                        </div>
                        <input
                          type="text"
                          placeholder="e.g. Transactional Outbox|Outbox Pattern|CDC Outbox"
                          value={qShortAnswer}
                          onChange={(e) => setQShortAnswer(e.target.value)}
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:border-purple-600"
                        />
                        <span className="text-[10px] text-on-surface-variant">
                          In Oral Defense and CELTM Write sessions, this key supplies the ground-truth technical invariant for evaluation.
                        </span>
                      </div>
                    )}

                    {qScoringMode === 'rubric' && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <label className="font-bold text-xs text-on-surface">
                          Model Answer & Evaluation Rubric Criteria (Long Answer)
                        </label>
                        <textarea
                          rows={3}
                          placeholder="e.g. Must detail outbox table write within DB transaction, CDC/Debezium log polling, at-least-once message delivery, and consumer idempotency."
                          value={qLongAnswer}
                          onChange={(e) => setQLongAnswer(e.target.value)}
                          className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium leading-relaxed"
                        />
                        <span className="text-[10px] text-on-surface-variant">
                          Synthesized into oral defense rubrics and automated grading invariants across both verbal defense and written engineering sheets.
                        </span>
                      </div>
                    )}

                    {/* Pedagogical Explanation */}
                    <div className="flex flex-col gap-1.5">
                      <label className="font-bold text-xs text-on-surface">
                        Pedagogical Explanation & Academic Rationale (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. The Transactional Outbox pattern guarantees atomicity between database mutations and outbox message publishing without 2PC."
                        value={qExplanation}
                        onChange={(e) => setQExplanation(e.target.value)}
                        className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    {/* Defense Timers (For Oral & Written) */}
                    {qScoringMode !== 'options' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                        <div className="flex flex-col gap-1">
                          <label className="font-bold text-[11px] text-on-surface">Read/Prep Time (Seconds)</label>
                          <input
                            type="number"
                            value={qReadTimeSeconds}
                            onChange={(e) => setQReadTimeSeconds(parseInt(e.target.value) || 45)}
                            className="p-2 rounded-lg bg-surface-container border border-outline-variant/30 text-xs font-mono"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="font-bold text-[11px] text-on-surface">Defense / Writing Time (Seconds)</label>
                          <input
                            type="number"
                            value={qVerbalTimeSeconds}
                            onChange={(e) => setQVerbalTimeSeconds(parseInt(e.target.value) || 90)}
                            className="p-2 rounded-lg bg-surface-container border border-outline-variant/30 text-xs font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {/* Submit Button */}
                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        disabled={isSubmittingQuestion}
                        onClick={handleFeedSingleQuestion}
                        className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-xs cursor-pointer transition-all"
                      >
                        {isSubmittingQuestion ? (
                          <>
                            <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                            <span>Ingesting Question to DB...</span>
                          </>
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[16px]">cloud_upload</span>
                            <span>Push Question to Sovereign DB</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: POSTGRESQL FORMAT AVAILABILITY & SQL CONSOLE */}
              {qSectionTab === 'sql' && (
                <div className="space-y-6">
                  {/* Status Banner */}
                  {sqlExecuteResult && (
                    <div
                      className={`p-4 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                        sqlExecuteResult.ok
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {sqlExecuteResult.ok ? 'check_circle' : 'error'}
                      </span>
                      <span>
                        {sqlExecuteResult.message}{' '}
                        {sqlExecuteResult.rowCount !== undefined && `(${sqlExecuteResult.rowCount} rows affected)`}
                      </span>
                    </div>
                  )}

                  {/* Panel A: Live Generated PostgreSQL Syntax */}
                  <div className="p-5 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
                      <div>
                        <h3 className="font-bold font-mono text-sm text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-purple-600 text-[18px]">code</span>
                          <span>Live Generated PostgreSQL DDL & DML Ingestion Syntax</span>
                        </h3>
                        <p className="text-[11px] text-on-surface-variant">
                          Dynamically compiled from your current authoring inputs. Ready for execution in psql, Supabase SQL Editor, or the console below.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(generatedSql);
                            setCopiedSql(true);
                            setTimeout(() => setCopiedSql(false), 2000);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {copiedSql ? 'check' : 'content_copy'}
                          </span>
                          <span>{copiedSql ? 'Copied!' : 'Copy SQL'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([generatedSql], { type: 'text/sql' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `celtm_sovereign_question_${Date.now()}.sql`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">download</span>
                          <span>Download .sql</span>
                        </button>
                      </div>
                    </div>

                    <pre className="p-4 rounded-xl bg-slate-950 text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-72 border border-slate-800 leading-relaxed">
                      <code>{generatedSql}</code>
                    </pre>
                  </div>

                  {/* Panel B: Raw PostgreSQL Batch Execution Console */}
                  <div className="p-5 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
                      <div>
                        <h3 className="font-bold font-mono text-sm text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-purple-600 text-[18px]">terminal</span>
                          <span>Raw PostgreSQL Batch Execution Console</span>
                        </h3>
                        <p className="text-[11px] text-on-surface-variant">
                          Execute arbitrary transaction-wrapped SQL statements directly into the sovereign database.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRawSqlInput(`-- Sample Sovereign Batch Question Ingestion
DO $$
DECLARE
    v_qid UUID := gen_random_uuid();
BEGIN
    INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
    VALUES (v_qid, NULL, NULL, 'sa_' || substr(md5(random()::text), 1, 16));

    INSERT INTO celtm.question_versions (
        id, question_id, version, skill_id, stem, fingerprint, difficulty,
        question_type, rubric, answer_key, explanation, provenance, status, options, dimension
    ) VALUES (
        gen_random_uuid(), v_qid, 1, celtm.skill_id('sys'),
        'Explain the Byzantine Fault Tolerance algorithm mechanics under partial network partition.',
        md5('explain the byzantine fault tolerance algorithm mechanics'),
        'Hard', 'Long Answer (Rubric)', '{}'::jsonb,
        '{"modelAnswer": "PBFT requires 3f + 1 nodes to tolerate f faulty or malicious nodes across pre-prepare, prepare, and commit phases."}'::jsonb,
        'PBFT guarantees safety and liveness provided at most (n-1)/3 nodes are Byzantine.',
        'Super Admin Sovereign Bank', 'approved', '[]'::jsonb, 'sys'
    );

    INSERT INTO celtm.abl_scenarios (
        career_id, career_name, difficulty, dimension, scenario_title,
        scenario_context, read_time_seconds, verbal_time_seconds,
        rubric_criteria, expected_invariants, sample_solution_outline
    ) VALUES (
        'global', 'Global Academic Cohort', 'hard', 'sys',
        'Byzantine Fault Tolerance Defense',
        'Explain the Byzantine Fault Tolerance algorithm mechanics under partial network partition.',
        45, 90,
        '[{"criterion": "3f+1 Proof", "weight": 50}, {"criterion": "Quorum Commit Phase", "weight": 50}]'::jsonb,
        '["3f + 1 node requirement", "pre-prepare prepare commit phases"]'::jsonb,
        'State proof of 3f+1 and walk through two-phase message quorum'
    );
END $$;`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer self-start sm:self-auto"
                      >
                        <span className="material-symbols-outlined text-[14px]">auto_fix_high</span>
                        <span>Load Sample Script</span>
                      </button>
                    </div>

                    <textarea
                      rows={8}
                      placeholder="Paste your PostgreSQL SQL statements here (e.g. INSERT INTO celtm.questions...)..."
                      value={rawSqlInput}
                      onChange={(e) => setRawSqlInput(e.target.value)}
                      className="w-full p-3.5 rounded-xl bg-slate-950 text-slate-100 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-purple-500 border border-slate-800 leading-relaxed"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-mono text-on-surface-variant">
                        Atomic execution inside transaction block with safety validation.
                      </span>
                      <button
                        type="button"
                        disabled={isExecutingSql}
                        onClick={handleExecuteRawSql}
                        className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs font-mono flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                      >
                        {isExecutingSql ? (
                          <>
                            <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                            <span>Executing SQL...</span>
                          </>
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[16px]">play_arrow</span>
                            <span>Execute PostgreSQL Batch</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SOVEREIGN QUESTION CATALOG */}
              {qSectionTab === 'catalog' && (
                <div className="space-y-4">
                  {/* Search and Filters */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant">
                        search
                      </span>
                      <input
                        type="text"
                        value={qSearchQuery}
                        onChange={(e) => setQSearchQuery(e.target.value)}
                        placeholder="Search stem, dimension, or question type..."
                        className="w-full pl-9 pr-4 py-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 p-1 bg-surface-container rounded-xl self-start sm:self-auto border border-outline-variant/20">
                      {[
                        { id: 'all', label: `All (${workspace.questions?.length || 0})` },
                        { id: 'mcq', label: 'MCQ' },
                        { id: 'short', label: 'Short Answer' },
                        { id: 'long', label: 'Long Answer' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setQFilterType(f.id)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold font-mono transition-all cursor-pointer ${
                            qFilterType === f.id
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Catalog List */}
                  {filteredQuestions.length === 0 ? (
                    <div className="p-12 text-center rounded-2xl bg-surface-container/20 border border-outline-variant/20 space-y-2">
                      <span className="material-symbols-outlined text-[36px] text-on-surface-variant opacity-50">
                        quiz
                      </span>
                      <p className="text-xs text-on-surface-variant">
                        No sovereign questions found matching your filter criteria.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {filteredQuestions.map((q) => (
                        <div
                          key={q.version_id || q.question_id}
                          className="p-4 rounded-2xl bg-surface-container/30 border border-outline-variant/30 hover:border-purple-500/40 transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                        >
                          <div className="space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {/* Dimension Badge */}
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400">
                                {q.dimension}
                              </span>

                              {/* Question Type Badge */}
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-surface-container-high text-on-surface">
                                {q.question_type}
                              </span>

                              {/* Difficulty Badge */}
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  q.difficulty === 'Easy'
                                    ? 'bg-emerald-500/15 text-emerald-600'
                                    : q.difficulty === 'Hard'
                                    ? 'bg-rose-500/15 text-rose-600'
                                    : 'bg-amber-500/15 text-amber-600'
                                }`}
                              >
                                {q.difficulty}
                              </span>

                              {/* ABL Modality Ready Badge */}
                              {q.is_abl_ready ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[13px]">record_voice_over</span>
                                  <span>Oral Defense & CELTM Write Active</span>
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[13px]">desktop_windows</span>
                                  <span>CBT Benchmark Only</span>
                                </span>
                              )}
                            </div>

                            {/* Stem */}
                            <p className="text-xs text-on-surface font-medium leading-relaxed">
                              {q.stem}
                            </p>

                            {/* Explanation / Model Answer preview */}
                            {q.explanation && (
                              <p className="text-[11px] text-on-surface-variant font-mono line-clamp-2">
                                <span className="text-purple-600 font-bold">Rationale:</span> {q.explanation}
                              </p>
                            )}
                          </div>

                          {/* Delete Button */}
                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q.question_id)}
                              className="px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-mono text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title="Delete from sovereign question bank"
                            >
                              <span className="material-symbols-outlined text-[14px]">delete</span>
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 5. SOVEREIGN QUESTION BANK & INGESTION NODE */}
            <section className="p-6 sm:p-8 rounded-[2rem] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 dark:border-white/10 shadow-sm space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant/20">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-purple-600 dark:text-purple-400 text-[26px]">
                      account_tree
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold font-headline text-on-surface">
                      Sovereign Question Bank & Ingestion Node
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-on-surface-variant max-w-3xl">
                    Feed sovereign benchmark questions directly into the database. Short Answer and Long Answer questions automatically feed into <strong className="text-purple-600 dark:text-purple-400">Oral Defense</strong> (verbal) and <strong className="text-purple-600 dark:text-purple-400">CELTM Write</strong> (written) assessments, while Multiple Choice (MCQ) feeds the CBT objective exam engine.
                  </p>
                </div>

                {/* Sub-tab Switcher */}
                <div className="flex items-center gap-1.5 p-1 bg-surface-container rounded-2xl shrink-0 self-start sm:self-auto border border-outline-variant/20">
                  <button
                    type="button"
                    onClick={() => setQSectionTab('push')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'push'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">add_task</span>
                    <span>Push 1 Question</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQSectionTab('sql')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'sql'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">terminal</span>
                    <span>PostgreSQL Format & SQL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQSectionTab('catalog')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer flex items-center gap-1.5 ${
                      qSectionTab === 'catalog'
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">database</span>
                    <span>Sovereign Catalog ({workspace.questions?.length || 0})</span>
                  </button>
                </div>
              </div>

              {/* TAB 1: PUSH 1 QUESTION EACH (INTERACTIVE AUTHORING FORM) */}
              {qSectionTab === 'push' && (
                <div className="space-y-6">
                  {qSuccessMessage && (
                    <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                      <span className="material-symbols-outlined text-[20px]">check_circle</span>
                      <span>{qSuccessMessage}</span>
                    </div>
                  )}

                  {/* Mode / Capability Notice Banner */}
                  <div className={`p-4 rounded-2xl border flex items-start gap-3 transition-colors ${
                    qScoringMode === 'options'
                      ? 'bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-200'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                  }`}>
                    <span className="material-symbols-outlined text-[22px] shrink-0 mt-0.5">
                      {qScoringMode === 'options' ? 'info' : 'verified'}
                    </span>
                    <div className="text-xs space-y-1">
                      <div className="font-bold font-mono uppercase tracking-wider">
                        {qScoringMode === 'options'
                          ? 'Assessment Destination: CBT Objective Benchmark Exam Engine'
                          : 'Assessment Destination: Oral Defense (Verbal) + CELTM Write (Written) + CBT'}
                      </div>
                      <p className="leading-relaxed opacity-90">
                        {qScoringMode === 'options'
                          ? 'Multiple Choice (MCQ) questions are fed into the foundational CBT benchmark exam engine with automated option-checking. They are strictly excluded from Oral Defense & CELTM Write.'
                          : 'Short Answer and Long Answer questions automatically feed into both the CBT engine AND the Oral Defense & CELTM Write scenario repositories with architectural invariants and rubric criteria.'}
                      </p>
                    </div>
                  </div>

                  <div className="p-6 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-5">
                    {/* Row 1: Question Type & Scoring Mode */}
                    <div className="flex flex-col gap-2">
                      <label className="font-bold text-xs text-on-surface flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-purple-600 text-[16px]">tune</span>
                        <span>Question Modality & Ingestion Type</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { id: 'Multiple Choice (MCQ)', label: 'MCQ (CBT Only)', icon: 'check_box', mode: 'options' },
                          { id: 'Short Answer (Deterministic)', label: 'Short Answer (Oral / Written / CBT)', icon: 'short_text', mode: 'deterministic' },
                          { id: 'Long Answer (Rubric)', label: 'Long Answer (Oral / Written / CBT)', icon: 'subject', mode: 'rubric' },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleQTypeChange(t.id)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold font-mono flex items-center gap-1.5 transition-all cursor-pointer ${
                              qType === t.id
                                ? 'bg-purple-600 text-white shadow-xs'
                                : 'bg-surface-container border border-outline-variant/30 text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
                            <span>{t.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Row 2: Subject/Dimension, Difficulty, Target Career */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Subject / Capability Dimension */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface flex items-center gap-1">
                          <span className="material-symbols-outlined text-purple-600 text-[14px]">school</span>
                          <span>Subject / Capability Dimension</span>
                        </label>
                        <input
                          type="text"
                          list="sovereign-dim-suggestions"
                          value={qDimension}
                          onChange={(e) => setQDimension(e.target.value)}
                          placeholder="e.g. Operating Systems, sys, ai, dat, fra..."
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                        />
                        <datalist id="sovereign-dim-suggestions">
                          <option value="Operating Systems">Operating Systems</option>
                          <option value="Computer Networks">Computer Networks</option>
                          <option value="Distributed Systems">Distributed Systems</option>
                          <option value="Database Engineering">Database Engineering</option>
                          <option value="Cloud Architecture">Cloud Architecture</option>
                          <option value="sys">sys · Systems & Engineering Craft</option>
                          <option value="ai">ai · Applied AI & ML</option>
                          <option value="dat">dat · Data Systems & Algorithms</option>
                          <option value="fra">fra · Architecture & Frameworks</option>
                          <option value="com">com · Communication & Synthesis</option>
                          <option value="del">del · Delivery & Resilience</option>
                        </datalist>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {['sys', 'ai', 'dat', 'fra', 'Operating Systems', 'Distributed Systems'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQDimension(preset)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer transition-all ${
                                qDimension === preset
                                  ? 'bg-purple-600 text-white font-bold'
                                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Target Difficulty */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface">Target Difficulty</label>
                        <select
                          value={qDifficulty}
                          onChange={(e) => setQDifficulty(e.target.value as typeof qDifficulty)}
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                        >
                          <option value="Easy">Easy (Foundational Invariant)</option>
                          <option value="Medium">Medium (Application & Scale)</option>
                          <option value="Hard">Hard (Failure Modes & Architecture)</option>
                        </select>
                      </div>

                      {/* Target Career / Track */}
                      <div className="flex flex-col gap-1.5">
                        <label className="font-bold text-[11px] text-on-surface">Target Career / Track</label>
                        <input
                          type="text"
                          value={qTargetCareer}
                          onChange={(e) => setQTargetCareer(e.target.value)}
                          placeholder="Global / All Specializations"
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium"
                        />
                        <div className="flex flex-wrap gap-1 pt-1">
                          {['Global / All Specializations', 'ai-systems-architect', 'backend-systems-engineer', 'fullstack-engineer'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setQTargetCareer(preset)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono truncate max-w-[160px] cursor-pointer transition-all ${
                                qTargetCareer === preset
                                  ? 'bg-purple-600 text-white font-bold'
                                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Row 3: Question Stem / Prompt */}
                    <div className="flex flex-col gap-1.5">
                      <label className="font-bold text-xs text-on-surface">Question Stem / Technical Prompt</label>
                      <textarea
                        rows={3}
                        placeholder="e.g. In an event-driven architecture, what prevents dual-write anomalies between Postgres and Kafka during unexpected process crash?"
                        value={qStem}
                        onChange={(e) => setQStem(e.target.value)}
                        className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium leading-relaxed"
                      />
                    </div>

                    {/* Row 4: Answer Content Based on Modality */}
                    {qScoringMode === 'options' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-xs text-on-surface">
                            Options & Radio Selection for Correct Choice
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setQOptions(['True', 'False', '', ''])}
                              className="text-[10px] text-purple-600 hover:underline font-mono"
                            >
                              Fill True/False
                            </button>
                            <span className="text-[10px] text-on-surface-variant font-mono">
                              Click radio button for correct answer
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {qOptions.map((opt, idx) => (
                            <div
                              key={idx}
                              className={`p-2.5 rounded-xl border flex items-center gap-2 transition-all ${
                                qCorrectIndex === idx
                                  ? 'border-emerald-500 bg-emerald-500/10'
                                  : 'border-outline-variant/30 bg-surface-container'
                              }`}
                            >
                              <input
                                type="radio"
                                name="saCorrectChoice"
                                checked={qCorrectIndex === idx}
                                onChange={() => setQCorrectIndex(idx)}
                                className="cursor-pointer accent-emerald-600"
                                id={`sa-opt-${idx}`}
                              />
                              <label htmlFor={`sa-opt-${idx}`} className="font-mono font-bold text-xs cursor-pointer">
                                {String.fromCharCode(65 + idx)}.
                              </label>
                              <input
                                type="text"
                                placeholder={`Option ${String.fromCharCode(65 + idx)} text`}
                                value={opt}
                                onChange={(e) => {
                                  const next = [...qOptions];
                                  next[idx] = e.target.value;
                                  setQOptions(next);
                                }}
                                className="flex-1 bg-transparent border-0 text-on-surface text-xs focus:outline-none font-medium"
                              />
                              {qCorrectIndex === idx && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-mono text-[9px] font-bold">
                                  CORRECT
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {qScoringMode === 'deterministic' && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-xs text-on-surface">
                            Deterministic Correct Answer Key (Short Answer)
                          </label>
                          <span className="text-[10px] text-on-surface-variant font-mono">
                            Separate acceptable aliases with |
                          </span>
                        </div>
                        <input
                          type="text"
                          placeholder="e.g. Transactional Outbox|Outbox Pattern|CDC Outbox"
                          value={qShortAnswer}
                          onChange={(e) => setQShortAnswer(e.target.value)}
                          className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface font-mono text-xs focus:outline-none focus:border-purple-600"
                        />
                        <span className="text-[10px] text-on-surface-variant">
                          In Oral Defense and CELTM Write sessions, this key supplies the ground-truth technical invariant for evaluation.
                        </span>
                      </div>
                    )}

                    {qScoringMode === 'rubric' && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <label className="font-bold text-xs text-on-surface">
                          Model Answer & Evaluation Rubric Criteria (Long Answer)
                        </label>
                        <textarea
                          rows={3}
                          placeholder="e.g. Must detail outbox table write within DB transaction, CDC/Debezium log polling, at-least-once message delivery, and consumer idempotency."
                          value={qLongAnswer}
                          onChange={(e) => setQLongAnswer(e.target.value)}
                          className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600 font-medium leading-relaxed"
                        />
                        <span className="text-[10px] text-on-surface-variant">
                          Synthesized into oral defense rubrics and automated grading invariants across both verbal defense and written engineering sheets.
                        </span>
                      </div>
                    )}

                    {/* Pedagogical Explanation */}
                    <div className="flex flex-col gap-1.5">
                      <label className="font-bold text-xs text-on-surface">
                        Pedagogical Explanation & Academic Rationale (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. The Transactional Outbox pattern guarantees atomicity between database mutations and outbox message publishing without 2PC."
                        value={qExplanation}
                        onChange={(e) => setQExplanation(e.target.value)}
                        className="p-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    {/* Defense Timers (For Oral & Written) */}
                    {qScoringMode !== 'options' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 rounded-xl bg-surface-container-low border border-outline-variant/20">
                        <div className="flex flex-col gap-1">
                          <label className="font-bold text-[11px] text-on-surface">Read/Prep Time (Seconds)</label>
                          <input
                            type="number"
                            value={qReadTimeSeconds}
                            onChange={(e) => setQReadTimeSeconds(parseInt(e.target.value) || 45)}
                            className="p-2 rounded-lg bg-surface-container border border-outline-variant/30 text-xs font-mono"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="font-bold text-[11px] text-on-surface">Defense / Writing Time (Seconds)</label>
                          <input
                            type="number"
                            value={qVerbalTimeSeconds}
                            onChange={(e) => setQVerbalTimeSeconds(parseInt(e.target.value) || 90)}
                            className="p-2 rounded-lg bg-surface-container border border-outline-variant/30 text-xs font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {/* Submit Button */}
                    <div className="flex justify-end pt-2">
                      <button
                        type="button"
                        disabled={isSubmittingQuestion}
                        onClick={handleFeedSingleQuestion}
                        className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-2 shadow-xs cursor-pointer transition-all"
                      >
                        {isSubmittingQuestion ? (
                          <>
                            <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                            <span>Ingesting Question to DB...</span>
                          </>
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[16px]">cloud_upload</span>
                            <span>Push Question to Sovereign DB</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: POSTGRESQL FORMAT AVAILABILITY & SQL CONSOLE */}
              {qSectionTab === 'sql' && (
                <div className="space-y-6">
                  {/* Status Banner */}
                  {sqlExecuteResult && (
                    <div
                      className={`p-4 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                        sqlExecuteResult.ok
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {sqlExecuteResult.ok ? 'check_circle' : 'error'}
                      </span>
                      <span>
                        {sqlExecuteResult.message}{' '}
                        {sqlExecuteResult.rowCount !== undefined && `(${sqlExecuteResult.rowCount} rows affected)`}
                      </span>
                    </div>
                  )}

                  {/* Panel A: Live Generated PostgreSQL Syntax */}
                  <div className="p-5 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
                      <div>
                        <h3 className="font-bold font-mono text-sm text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-purple-600 text-[18px]">code</span>
                          <span>Live Generated PostgreSQL DDL & DML Ingestion Syntax</span>
                        </h3>
                        <p className="text-[11px] text-on-surface-variant">
                          Dynamically compiled from your current authoring inputs. Ready for execution in psql, Supabase SQL Editor, or the console below.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(generatedSql);
                            setCopiedSql(true);
                            setTimeout(() => setCopiedSql(false), 2000);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {copiedSql ? 'check' : 'content_copy'}
                          </span>
                          <span>{copiedSql ? 'Copied!' : 'Copy SQL'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([generatedSql], { type: 'text/sql' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `celtm_sovereign_question_${Date.now()}.sql`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[14px]">download</span>
                          <span>Download .sql</span>
                        </button>
                      </div>
                    </div>

                    <pre className="p-4 rounded-xl bg-slate-950 text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-72 border border-slate-800 leading-relaxed">
                      <code>{generatedSql}</code>
                    </pre>
                  </div>

                  {/* Panel B: Raw PostgreSQL Batch Execution Console */}
                  <div className="p-5 rounded-2xl bg-surface-container/40 border border-outline-variant/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-outline-variant/20">
                      <div>
                        <h3 className="font-bold font-mono text-sm text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-purple-600 text-[18px]">terminal</span>
                          <span>Raw PostgreSQL Batch Execution Console</span>
                        </h3>
                        <p className="text-[11px] text-on-surface-variant">
                          Execute arbitrary transaction-wrapped SQL statements directly into the sovereign database.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRawSqlInput(`-- Sample Sovereign Batch Question Ingestion
DO $$
DECLARE
    v_qid UUID := gen_random_uuid();
BEGIN
    INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
    VALUES (v_qid, NULL, NULL, 'sa_' || substr(md5(random()::text), 1, 16));

    INSERT INTO celtm.question_versions (
        id, question_id, version, skill_id, stem, fingerprint, difficulty,
        question_type, rubric, answer_key, explanation, provenance, status, options, dimension
    ) VALUES (
        gen_random_uuid(), v_qid, 1, celtm.skill_id('sys'),
        'Explain the Byzantine Fault Tolerance algorithm mechanics under partial network partition.',
        md5('explain the byzantine fault tolerance algorithm mechanics'),
        'Hard', 'Long Answer (Rubric)', '{}'::jsonb,
        '{"modelAnswer": "PBFT requires 3f + 1 nodes to tolerate f faulty or malicious nodes across pre-prepare, prepare, and commit phases."}'::jsonb,
        'PBFT guarantees safety and liveness provided at most (n-1)/3 nodes are Byzantine.',
        'Super Admin Sovereign Bank', 'approved', '[]'::jsonb, 'sys'
    );

    INSERT INTO celtm.abl_scenarios (
        career_id, career_name, difficulty, dimension, scenario_title,
        scenario_context, read_time_seconds, verbal_time_seconds,
        rubric_criteria, expected_invariants, sample_solution_outline
    ) VALUES (
        'global', 'Global Academic Cohort', 'hard', 'sys',
        'Byzantine Fault Tolerance Defense',
        'Explain the Byzantine Fault Tolerance algorithm mechanics under partial network partition.',
        45, 90,
        '[{"criterion": "3f+1 Proof", "weight": 50}, {"criterion": "Quorum Commit Phase", "weight": 50}]'::jsonb,
        '["3f + 1 node requirement", "pre-prepare prepare commit phases"]'::jsonb,
        'State proof of 3f+1 and walk through two-phase message quorum'
    );
END $$;`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-purple-600 hover:text-white font-mono text-[11px] font-bold text-on-surface flex items-center gap-1 transition-all cursor-pointer self-start sm:self-auto"
                      >
                        <span className="material-symbols-outlined text-[14px]">auto_fix_high</span>
                        <span>Load Sample Script</span>
                      </button>
                    </div>

                    <textarea
                      rows={8}
                      placeholder="Paste your PostgreSQL SQL statements here (e.g. INSERT INTO celtm.questions...)..."
                      value={rawSqlInput}
                      onChange={(e) => setRawSqlInput(e.target.value)}
                      className="w-full p-3.5 rounded-xl bg-slate-950 text-slate-100 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-purple-500 border border-slate-800 leading-relaxed"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-mono text-on-surface-variant">
                        Atomic execution inside transaction block with safety validation.
                      </span>
                      <button
                        type="button"
                        disabled={isExecutingSql}
                        onClick={handleExecuteRawSql}
                        className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold text-xs font-mono flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                      >
                        {isExecutingSql ? (
                          <>
                            <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                            <span>Executing SQL...</span>
                          </>
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[16px]">play_arrow</span>
                            <span>Execute PostgreSQL Batch</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SOVEREIGN QUESTION CATALOG */}
              {qSectionTab === 'catalog' && (
                <div className="space-y-4">
                  {/* Search and Filters */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-on-surface-variant">
                        search
                      </span>
                      <input
                        type="text"
                        value={qSearchQuery}
                        onChange={(e) => setQSearchQuery(e.target.value)}
                        placeholder="Search stem, dimension, or question type..."
                        className="w-full pl-9 pr-4 py-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface text-xs focus:outline-none focus:border-purple-600"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 p-1 bg-surface-container rounded-xl self-start sm:self-auto border border-outline-variant/20">
                      {[
                        { id: 'all', label: `All (${workspace.questions?.length || 0})` },
                        { id: 'mcq', label: 'MCQ' },
                        { id: 'short', label: 'Short Answer' },
                        { id: 'long', label: 'Long Answer' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setQFilterType(f.id)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold font-mono transition-all cursor-pointer ${
                            qFilterType === f.id
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Catalog List */}
                  {filteredQuestions.length === 0 ? (
                    <div className="p-12 text-center rounded-2xl bg-surface-container/20 border border-outline-variant/20 space-y-2">
                      <span className="material-symbols-outlined text-[36px] text-on-surface-variant opacity-50">
                        quiz
                      </span>
                      <p className="text-xs text-on-surface-variant">
                        No sovereign questions found matching your filter criteria.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3">
                      {filteredQuestions.map((q) => (
                        <div
                          key={q.version_id || q.question_id}
                          className="p-4 rounded-2xl bg-surface-container/30 border border-outline-variant/30 hover:border-purple-500/40 transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                        >
                          <div className="space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {/* Dimension Badge */}
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400">
                                {q.dimension}
                              </span>

                              {/* Question Type Badge */}
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-surface-container-high text-on-surface">
                                {q.question_type}
                              </span>

                              {/* Difficulty Badge */}
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  q.difficulty === 'Easy'
                                    ? 'bg-emerald-500/15 text-emerald-600'
                                    : q.difficulty === 'Hard'
                                    ? 'bg-rose-500/15 text-rose-600'
                                    : 'bg-amber-500/15 text-amber-600'
                                }`}
                              >
                                {q.difficulty}
                              </span>

                              {/* ABL Modality Ready Badge */}
                              {q.is_abl_ready ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[13px]">record_voice_over</span>
                                  <span>Oral Defense & CELTM Write Active</span>
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 flex items-center gap-1">
                                  <span className="material-symbols-outlined text-[13px]">desktop_windows</span>
                                  <span>CBT Benchmark Only</span>
                                </span>
                              )}
                            </div>

                            {/* Stem */}
                            <p className="text-xs text-on-surface font-medium leading-relaxed">
                              {q.stem}
                            </p>

                            {/* Explanation / Model Answer preview */}
                            {q.explanation && (
                              <p className="text-[11px] text-on-surface-variant font-mono line-clamp-2">
                                <span className="text-purple-600 font-bold">Rationale:</span> {q.explanation}
                              </p>
                            )}
                          </div>

                          {/* Delete Button */}
                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q.question_id)}
                              className="px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-mono text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title="Delete from sovereign question bank"
                            >
                              <span className="material-symbols-outlined text-[14px]">delete</span>
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
      </div>

      <BulkTeacherInviteModal
        isOpen={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        institutions={workspace.institutions}
        defaultInstitutionId={institutionId}
        onSuccess={reload}
      />
    </main>
  );
}
