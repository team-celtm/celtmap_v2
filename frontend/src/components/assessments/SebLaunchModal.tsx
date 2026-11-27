import React, { useState, useEffect } from 'react';
import { ModalPortal } from '../ui/ModalPortal';
import { api } from '../../lib/api';

interface SebLaunchModalProps {
  isOpen: boolean;
  onClose: () => void;
  assessmentId?: string;
  assessmentTitle?: string;
  isAbl?: boolean;
  onProceedDirectly?: () => void;
}

export const SebLaunchModal: React.FC<SebLaunchModalProps> = ({
  isOpen,
  onClose,
  assessmentId,
  assessmentTitle = 'Proctored Assessment',
  isAbl = false,
  onProceedDirectly,
}) => {
  const [isSebDetected, setIsSebDetected] = useState(false);
  const [checking, setChecking] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isGeneratingTicket, setIsGeneratingTicket] = useState(true);
  const [launchData, setLaunchData] = useState<{
    ticket: string;
    downloadUrl: string;
    protocolUrl: string;
    directUrl: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setChecking(true);
    setIsGeneratingTicket(true);
    api<{ isSeb: boolean }>('/seb/verify')
      .then((res) => {
        setIsSebDetected(res.isSeb);
      })
      .catch(() => {
        setIsSebDetected(false);
      })
      .finally(() => setChecking(false));

    // Request authenticated launch ticket with embedded token
    api<{ ok: boolean; ticket: string; downloadUrl: string; protocolUrl: string; directUrl: string }>(
      '/seb/launch-ticket',
      {
        method: 'POST',
        body: JSON.stringify({
          targetType: isAbl ? 'abl' : 'assessment',
          targetId: assessmentId,
          clientOrigin: window.location.origin,
          clientHost: window.location.host,
        }),
      }
    )
      .then((data) => {
        setLaunchData(data);
      })
      .catch((err) => {
        console.warn('Could not generate launch ticket:', err);
      })
      .finally(() => {
        setIsGeneratingTicket(false);
      });
  }, [isOpen, isAbl, assessmentId]);

  if (!isOpen) return null;

  const downloadUrl = launchData?.downloadUrl || (isAbl ? '/api/abl/seb-config.seb' : `/api/assessments/${assessmentId}/seb-config.seb`);
  const protocolUrl = launchData?.protocolUrl || `seb://${window.location.host}${downloadUrl}`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(protocolUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div 
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-surface-container-lowest dark:bg-[#121215] rounded-3xl border border-outline-variant/30 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col text-on-surface animate-scaleUp"
      >
        {/* Modal Header */}
        <div className="p-6 border-b border-outline-variant/20 dark:border-white/10 flex items-center justify-between bg-surface-container-low/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-600/15 text-purple-700 dark:text-purple-300 border border-purple-500/25 flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]">screen_lock_rotation</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300">
                  {isAbl ? 'Oral Defense Environment' : 'Lockdown Browser Mode'}
                </span>
                {isSebDetected && (
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    SEB Active
                  </span>
                )}
              </div>
              <h3 className="font-headline font-bold text-base sm:text-lg text-on-surface dark:text-white leading-tight mt-0.5">
                Safe Exam Browser (SEB)
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 space-y-1.5">
            <span className="text-[11px] font-mono font-bold text-on-surface-variant uppercase tracking-wider block">
              Assessment Target:
            </span>
            <p className="font-bold text-sm sm:text-base text-on-surface dark:text-white">
              {assessmentTitle}
            </p>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              {isAbl
                ? 'This scenario defense requires microphone capture to evaluate verbal architectural solutions while preventing browser multitasking.'
                : 'This benchmark is locked against third-party application switching, screen capture, and unapproved web browsing.'}
            </p>
          </div>

          {/* SEB Status Banner */}
          {checking ? (
            <div className="flex items-center gap-2 text-xs text-on-surface-variant font-mono p-3 bg-surface-container rounded-2xl">
              <span className="w-3 h-3 rounded-full border-2 border-purple-600 border-t-transparent animate-spin" />
              <span>Checking environment and Safe Exam Browser handshake...</span>
            </div>
          ) : isSebDetected ? (
            <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-3">
              <span className="material-symbols-outlined text-[24px] text-emerald-600 dark:text-emerald-400">verified</span>
              <div>
                <strong className="block font-bold">Safe Exam Browser Active & Cryptographically Verified!</strong>
                <span>You are connected inside the approved SEB client. You may start your assessment.</span>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                <span className="material-symbols-outlined text-[20px]">warning</span>
                <span>You are currently in a standard web browser</span>
              </div>
              <p className="leading-relaxed text-[11px] text-on-surface-variant">
                To take this proctored assessment, launch it directly in Safe Exam Browser (SEB) or download the configuration file below.
              </p>
            </div>
          )}

          {/* Action Grid */}
          <div className="space-y-3">
            {/* Primary Launch Button */}
            {isGeneratingTicket ? (
              <div className="w-full py-3.5 px-5 rounded-2xl bg-purple-600/60 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md">
                <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                <span>Securing SEB Session Credentials...</span>
              </div>
            ) : (
              <a
                href={protocolUrl}
                className="w-full py-3.5 px-5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-purple-600/25 transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">rocket_launch</span>
                <span>Launch in Safe Exam Browser (1-Click Protocol)</span>
              </a>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Download .seb Config */}
              <a
                href={downloadUrl}
                download
                className={`py-2.5 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant/30 text-xs font-semibold text-on-surface flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  isGeneratingTicket ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">download</span>
                <span>Download .seb File</span>
              </a>

              {/* Copy Deep Link */}
              <button
                type="button"
                disabled={isGeneratingTicket}
                onClick={handleCopyLink}
                className="py-2.5 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant/30 text-xs font-semibold text-on-surface flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {copiedLink ? 'done' : 'link'}
                </span>
                <span>{copiedLink ? 'Copied Link!' : 'Copy seb:// Link'}</span>
              </button>
            </div>
          </div>

          {/* Helper Links & Safe Exam Browser Status */}
          <div className="pt-3 border-t border-outline-variant/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <a
              href="https://safeexambrowser.org/download_en.html"
              target="_blank"
              rel="noreferrer"
              className="text-purple-600 dark:text-purple-400 hover:underline font-semibold flex items-center gap-1"
            >
              <span>Install Safe Exam Browser (Windows/macOS)</span>
              <span className="material-symbols-outlined text-[14px]">open_in_new</span>
            </a>

            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-bold">
              <span className="material-symbols-outlined text-[15px]">verified_user</span>
              <span>SEB Lockdown Enforced</span>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
