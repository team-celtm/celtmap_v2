import {api, downloadPassport} from "../lib/api";
import React, { useState } from 'react';
import { useCapability } from '../context/CapabilityContext';
import { useNavigation } from '../context/NavigationContext';
import { usePortalPresentation, PREDEFINED_AVATARS } from '../context/PortalPresentation';
import { DIMS } from '../data/celtmEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';
import { formatNum } from '../lib/format';

export const SkillsPassportPage: React.FC = () => {
  const { USER_PROFILE, COURSES_DATA, SCHEDULE_EVENTS } = usePortalPresentation();
  const { target, measured, fitPct, artifacts, tiers } = useCapability();
  const { userAvatar } = useNavigation();

  const [copiedLink, setCopiedLink] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [isDownloadingPDF, setIsDownloadingPDF] = useState(false);
  const [showDownloadedModal, setShowDownloadedModal] = useState(false);

  useEscapeKey(() => setShowLedgerModal(false), showLedgerModal);
  useEscapeKey(() => setShowDownloadedModal(false), showDownloadedModal);

  const handleCopyLink = async () => {
    try {
      const result = await api<{ url: string }>("/passport/share", { method: "POST" });
      let shareUrl = result.url;
      // Guarantee no localhost or 127.0.0.1 url is copied when viewed on deployed domains
      if (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
        try {
          const parsed = new URL(shareUrl, window.location.origin);
          if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
            shareUrl = `${window.location.origin}${parsed.pathname}${parsed.search}`;
          }
        } catch {
          // fallback
        }
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Unable to share passport");
    }
  };

  const handleDownloadPDF = async () => {
    if (isDownloadingPDF) return;
    setIsDownloadingPDF(true);
    try {
      await downloadPassport();
      setShowDownloadedModal(true);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Could not download passport. Please retry.");
    } finally {
      setIsDownloadingPDF(false);
    }
  };

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1400px] mx-auto text-on-surface">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-xs font-semibold uppercase tracking-wider mb-2">
            <span className="material-symbols-outlined text-[15px]">badge</span>
            Section 06 · Credential
          </div>
          <h1 className="text-2xl sm:text-3xl font-headline font-bold text-on-surface tracking-tight">
            Skills Passport
          </h1>
          <p className="text-sm text-on-surface-variant mt-1 max-w-2xl">
            Your current capability record, backed by evidence and assessments. Shared summaries expire after seven days; creating a new link revokes the previous one.
          </p>
        </div>

        {/* Export / Share Actions */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={handleCopyLink}
            className="px-4 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">
              {copiedLink ? 'done' : 'share'}
            </span>
            <span>{copiedLink ? 'Copied Link' : 'Share Passport'}</span>
          </button>
          <button
            onClick={handleDownloadPDF}
            disabled={isDownloadingPDF}
            className={`px-4 py-2 rounded-full text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all ${
              isDownloadingPDF
                ? 'bg-primary/70 cursor-wait opacity-90'
                : 'bg-primary hover:bg-primary/90 cursor-pointer active:scale-95'
            }`}
          >
            <span className={`material-symbols-outlined text-[16px] ${isDownloadingPDF ? 'animate-spin' : ''}`}>
              {isDownloadingPDF ? 'progress_activity' : 'download'}
            </span>
            <span>{isDownloadingPDF ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {/* OFFICIAL PASSPORT DOCUMENT CARD */}
      <div className="rounded-[2.5rem] bg-surface-container-lowest dark:bg-[#111114] border border-outline-variant/30 shadow-xl overflow-hidden mb-8">
        {/* Passport Header Ribbon */}
        <div className="p-6 sm:p-8 bg-gradient-to-r from-purple-900 via-indigo-950 to-slate-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-white backdrop-blur-md">
              <span className="material-symbols-outlined text-[26px]">verified_user</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs uppercase font-bold tracking-widest text-purple-200">CELTM™</span>
                <span className="text-[10px] text-white/60">Pilot skills record</span>
              </div>
              <h2 className="text-lg sm:text-xl font-headline font-bold text-white tracking-tight">
                Official Skills Passport
              </h2>
            </div>
          </div>

          <div className="flex flex-col sm:items-end">
            <span className="text-[11px] font-mono text-purple-200 uppercase tracking-wider">Passport Number</span>
            <span className="font-mono text-sm sm:text-base font-bold text-white tracking-wider">
              {USER_PROFILE.id}
            </span>
          </div>
        </div>

        {/* Passport Body */}
        <div className="p-6 sm:p-8 flex flex-col gap-8">
          {/* Holder Profile & Target Overview */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-outline-variant/20">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full overflow-hidden p-0.5 bg-gradient-to-tr from-primary to-secondary shrink-0 ring-2 ring-primary/40 shadow-md transition-transform hover:scale-105">
                <img
                  src={userAvatar}
                  alt={USER_PROFILE.name}
                  className="w-full h-full object-cover rounded-full bg-surface-container-lowest"
                />
              </div>
              <div>
                <h3 className="font-headline font-bold text-lg text-on-surface">
                  {USER_PROFILE.name}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {USER_PROFILE.email} · ID: {USER_PROFILE.id.slice(0,8)}
                </p>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider mt-1">
                  ● Active Student
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3 rounded-2xl bg-surface-container-low">
                <span className="text-[10px] text-on-surface-variant block uppercase font-bold">Target Goal</span>
                <span className="font-bold text-on-surface mt-0.5 block truncate">{target.n}</span>
              </div>
              <div className="p-3 rounded-2xl bg-surface-container-low">
                <span className="text-[10px] text-on-surface-variant block uppercase font-bold">Readiness</span>
                <span className="font-bold text-primary mt-0.5 block">{fitPct}% in registration</span>
              </div>
              <div className="p-3 rounded-2xl bg-surface-container-low col-span-2 sm:col-span-1">
                <span className="text-[10px] text-on-surface-variant block uppercase font-bold">Evidence Items</span>
                <span className="font-bold text-on-surface mt-0.5 block">{artifacts.length} evidence items</span>
              </div>
            </div>
          </div>

          {/* Demonstrated Skills Matrix */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h4 className="font-headline font-bold text-sm text-on-surface">
                Demonstrated Capabilities Across 6 Dimensions
              </h4>
              <span className="text-xs text-on-surface-variant">
                Scaled 0 — 100 based on evaluated proof
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {DIMS.map((d) => {
                const score = measured[d.id] || 0;
                const tier = tiers[d.id] || 'T1';

                return (
                  <div
                    key={d.id}
                    className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-mono text-[10px] text-primary font-bold uppercase">
                          {d.s}
                        </span>
                        <h5 className="font-headline font-bold text-sm text-on-surface">
                          {d.n}
                        </h5>
                      </div>
                      <span className="font-mono text-base font-bold text-on-surface">
                        {formatNum(score)}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-surface-container-high dark:bg-slate-800 overflow-hidden">
                      <div
                        style={{ width: `${Math.min(score, 100)}%` }}
                        className="h-full bg-primary rounded-full"
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-on-surface-variant pt-1 border-t border-outline-variant/15">
                      <span>Status:</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {score >= 70 ? 'Tier 2 · Verified' : 'Tier 1 · Coursework'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cryptographic Ledger Verification Section */}
          <div className="p-5 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="material-symbols-outlined text-primary text-[24px] shrink-0">
                encrypted
              </span>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-on-surface">
                  Evidence & Assessment Record
                </span>
                <span className="text-[11px] font-mono text-on-surface-variant truncate">
                  Record: {USER_PROFILE.id}
                </span>
              </div>
            </div>

            <button
              onClick={() => setShowLedgerModal(true)}
              className="px-4 py-1.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-semibold shrink-0 cursor-pointer"
            >
              Inspect Ledger Dossier
            </button>
          </div>
        </div>
      </div>

      {/* LEDGER DOSSIER MODAL */}
      {showLedgerModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowLedgerModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn celtm-modal-portal"
        >
          <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-[#121214] rounded-3xl border border-outline-variant/30 shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 sm:p-7 flex flex-col gap-4 pr-5 sm:pr-6">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[22px]">verified</span>
                <h3 className="font-headline font-bold text-base text-on-surface">Academic Ledger Proof</h3>
              </div>
              <button
                onClick={() => setShowLedgerModal(false)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 text-xs text-on-surface-variant leading-relaxed">
              <p>
                This pilot passport combines your saved evidence and released assessment results. Uploaded documents are provisional signals; this record is not a proctored certification.
              </p>

              <div className="p-3.5 rounded-xl bg-surface-container-low font-mono text-[11px] flex flex-col gap-1 text-on-surface">
                <div>Passport ID: {USER_PROFILE.id}</div>
                <div>Status: Pilot record</div>
                <div>Evidence items: {artifacts.length}</div>
                <div>Evaluation Protocol: CELTM v2.4 Two-Plate Engine</div>
                <div>Export date: {new Date().toLocaleDateString()}</div>
              </div>
            </div>

            <button
              onClick={() => setShowLedgerModal(false)}
              className="w-full py-2.5 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface hover:bg-surface-container-highest transition-colors cursor-pointer mt-2"
            >
              Close Ledger
            </button>
            </div>
          </div>
        </div>
      )}
      {/* DOWNLOAD SUCCESS POPUP */}
      {showDownloadedModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDownloadedModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn celtm-modal-portal"
        >
          <div className="w-full max-w-sm bg-surface-container-lowest dark:bg-[#121214] rounded-3xl border border-outline-variant/30 dark:border-white/10 shadow-2xl flex flex-col p-6 sm:p-7 text-center items-center gap-4 animate-scaleUp">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-[32px]">check_circle</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <h3 className="font-headline font-bold text-xl text-on-surface">Downloaded!</h3>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Your Official CELTM Skills Passport PDF has been generated and saved to your device.
              </p>
            </div>
            <button
              onClick={() => setShowDownloadedModal(false)}
              className="w-full mt-2 py-2.5 rounded-full bg-primary hover:bg-primary/90 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
