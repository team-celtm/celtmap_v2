import React, { useState } from 'react';
import { useCapability } from '../context/CapabilityContext';
import { useNavigation } from '../context/NavigationContext';
import { Dimension, DIMS, getDimension } from '../data/celtmEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';
import { formatNum } from '../lib/format';

export const CapabilityReadingPage: React.FC = () => {
  const { target, measured, gaps, fitPct, artifacts } = useCapability();
  const { setActiveTab } = useNavigation();

  const [plateMode, setPlateMode] = useState<'both' | 'measured' | 'target'>('both');
  const [inspectDim, setInspectDim] = useState<Dimension | null>(null);

  useEscapeKey(() => setInspectDim(null), Boolean(inspectDim));

  // Contributing artifacts for inspected dimension
  const contributingArtifacts = inspectDim
    ? artifacts.filter((a) => a.sig && a.sig.some((s) => s.dim === inspectDim.id))
    : [];

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* CONTRIBUTING EVIDENCE MODAL */}
      <ModalPortal isOpen={!!inspectDim} onClose={() => setInspectDim(null)}>
        {inspectDim && (
          <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-[#121215] rounded-[36px] border border-outline-variant/30 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 pr-5 sm:pr-7">
            <div className="flex items-start justify-between border-b border-outline-variant/20 pb-3">
              <div>
                <span className="text-xs font-mono font-bold text-primary">{inspectDim.s} · Dimension Inspection</span>
                <h3 className="font-headline font-bold text-lg text-on-surface mt-0.5">
                  {inspectDim.n} Evidence
                </h3>
              </div>
              <button
                onClick={() => setInspectDim(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold text-on-surface">Measured Capability Level:</span>
              <div className="flex items-center gap-3">
                <span className="font-mono text-2xl font-bold text-primary">{formatNum(measured[inspectDim.id] || 0)} pts</span>
                <span className="text-xs text-on-surface-variant">
                  Target: {formatNum(target.t[inspectDim.id])} pts ({formatNum(Math.max(0, (target.t[inspectDim.id] || 0) - (measured[inspectDim.id] || 0)))} deficit)
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-on-surface">Supporting Signals & Work Proof:</span>
              {contributingArtifacts.length === 0 ? (
                <div className="p-4 rounded-2xl bg-surface-container-low text-xs text-on-surface-variant text-center">
                  No verified artifacts currently attached to this dimension. Complete targeted assessments or submit project code to register points.
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-60 overflow-y-auto">
                  {contributingArtifacts.map((a, i) => {
                    const sigItem = a.sig?.find((s) => s.dim === inspectDim.id);
                    return (
                      <div
                        key={i}
                        className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-on-surface block">{a.t}</span>
                          <span className="text-[11px] text-on-surface-variant line-clamp-1">{a.m}</span>
                        </div>
                        {sigItem && (
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                            +{sigItem.pts} pts
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2 flex items-center justify-between">
              <button
                onClick={() => {
                  setInspectDim(null);
                  setActiveTab('evidence-intake');
                }}
                className="text-xs font-semibold text-primary hover:underline"
              >
                + Add Supporting Document
              </button>
              <button
                onClick={() => setInspectDim(null)}
                className="px-5 py-2 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface"
              >
                Close
              </button>
            </div>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* AIRY EDITORIAL HEADER (Resource Vault Style) */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-6 pt-2">
        <div className="flex flex-col gap-2 max-w-2xl">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-secondary-fixed text-on-secondary-fixed font-label-caps text-[11px] font-bold tracking-wider uppercase">
              Two-Plate Registration Engine
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
            <span className="text-on-surface-variant font-mono text-[13px]">
              Section 04 · Registration
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-on-surface tracking-tight leading-tight">
            Capability Reading
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-normal leading-relaxed">
            Direct two-plate registration comparing your measured evidence against what <strong className="text-on-surface font-semibold">{target.n}</strong> demands.
          </p>
        </div>

        {/* PLATE FILTER PILL SELECTOR (Resource Vault Navigation Style) */}
        <nav className="flex items-center gap-2 bg-surface-container-low p-1.5 rounded-full border border-outline-variant/30 self-start md:self-auto shrink-0 shadow-xs">
          {[
            { id: 'both', label: 'Both Plates' },
            { id: 'measured', label: 'Measured Only' },
            { id: 'target', label: 'Target Only' },
          ].map((mode) => {
            const isActive = plateMode === mode.id;
            return (
              <button
                key={mode.id}
                onClick={() => setPlateMode(mode.id as any)}
                className={`px-4 py-2 rounded-full font-label-caps text-xs uppercase tracking-wider transition-all cursor-pointer ${
                  isActive
                    ? 'bg-on-surface text-surface font-bold shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* GEOMETRIC BENTO GRID (Resource Vault Style) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-6 mb-8 items-stretch">
        {/* BENTO 1: HERO SPOTLIGHT CARD (Spans 8 Cols) with Geometric Arch Rings */}
        <div className="lg:col-span-8 relative overflow-hidden rounded-[36px] bg-gradient-to-br from-purple-700 via-indigo-700 to-purple-900 text-white p-7 sm:p-9 flex flex-col justify-between min-h-[360px] shadow-lg group">
          {/* Geometric Arch Rings in Background */}
          <div className="absolute -right-8 -bottom-10 w-80 h-80 opacity-20 pointer-events-none transition-transform duration-500 group-hover:scale-105">
            <svg className="w-full h-full text-white" fill="none" viewBox="0 0 200 200">
              <circle cx="100" cy="100" r="90" stroke="currentColor" strokeDasharray="4 4" strokeWidth="2" />
              <circle cx="100" cy="100" r="65" stroke="currentColor" strokeWidth="3" />
              <circle cx="100" cy="100" fill="currentColor" fillOpacity="0.3" r="40" />
              <circle cx="100" cy="100" fill="currentColor" r="15" />
            </svg>
          </div>

          <div className="relative z-10 flex items-center justify-between">
            <span className="px-4 py-1.5 rounded-full bg-black/30 dark:bg-black/50 border border-white/20 backdrop-blur-md text-white font-label-caps text-[11px] font-bold tracking-wider uppercase">
              ★ Active Goal: {target.n}
            </span>
            <button
              onClick={() => setActiveTab('career-fit')}
              className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 backdrop-blur-md text-white font-mono text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            >
              <span>Change Track</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>

          <div className="relative z-10 py-5">
            <h2 className="font-headline text-2xl sm:text-3xl lg:text-[28px] font-bold leading-snug tracking-tight text-white">
              Two-Plate Alignment: {fitPct}% Ready
            </h2>
            <p className="text-white/85 text-sm sm:text-base mt-2 max-w-xl font-normal leading-relaxed">
              Your verified capability plate registers against the benchmark requirements of {target.n}. Demonstrated points: {formatNum(Object.values(measured).reduce((a, b) => a + b, 0))} pts.
            </p>

            {/* Geometric Stat Chips */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-6">
              <div className="p-4 rounded-2xl bg-black/60 dark:bg-black/75 border border-white/25 backdrop-blur-md flex flex-col shadow-inner">
                <span className="text-[11px] uppercase font-mono tracking-wider text-white font-extrabold">Overall Fit</span>
                <span className="text-2xl font-bold font-mono text-white mt-1">{fitPct}%</span>
                <span className="text-xs text-slate-200 font-sans font-medium mt-0.5">Registration Score</span>
              </div>
              <div className="p-4 rounded-2xl bg-black/60 dark:bg-black/75 border border-white/25 backdrop-blur-md flex flex-col shadow-inner">
                <span className="text-[11px] uppercase font-mono tracking-wider text-white font-extrabold">Top Deficit</span>
                <span className="text-2xl font-bold font-mono text-amber-300 mt-1">
                  {gaps[0] ? `-${formatNum(gaps[0].gap)} pts` : '0 pts'}
                </span>
                <span className="text-xs text-slate-200 font-sans font-medium mt-0.5 truncate">
                  {gaps[0] ? gaps[0].dim.n : 'None'}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-black/60 dark:bg-black/75 border border-white/25 backdrop-blur-md flex flex-col shadow-inner">
                <span className="text-[11px] uppercase font-mono tracking-wider text-white font-extrabold">Plate Status</span>
                <span className="text-2xl font-bold font-mono text-emerald-300 mt-1">Active</span>
                <span className="text-xs text-slate-200 font-sans font-medium mt-0.5">6 Dimensions</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-3 flex-wrap">
            <button
              onClick={() => setActiveTab('roadmap')}
              className="px-6 py-3 rounded-full bg-white text-purple-950 hover:bg-white/90 text-xs sm:text-sm font-bold flex items-center gap-2 shadow-md transition-all cursor-pointer"
            >
              <span>Follow Roadmap</span>
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
            <button
              onClick={() => setActiveTab('evidence-intake')}
              className="px-5 py-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer shadow-sm"
            >
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              <span>Submit New Proof</span>
            </button>
          </div>
        </div>

        {/* BENTO 2: TALL ARCH CARD (Spans 4 Cols) Gap-Cost Ranking */}
        <div className="lg:col-span-4 relative overflow-hidden rounded-[36px] bg-primary-container text-on-primary-container p-7 flex flex-col justify-between min-h-[360px] shadow-sm hover:shadow-md transition-all group">
          {/* Abstract Geometric Rings */}
          <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full border-[18px] border-on-primary-container/10 pointer-events-none" />
          <div className="absolute -bottom-8 -left-8 w-36 h-36 rounded-full bg-on-primary-container/5 pointer-events-none" />

          <div className="relative z-10 flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-on-primary-container text-primary-container font-label-caps text-[10px] font-bold uppercase tracking-wider">
              Priority Ranking
            </span>
            <span className="material-symbols-outlined text-on-primary-container text-[22px]">
              analytics
            </span>
          </div>

          <div className="relative z-10 py-3">
            <h3 className="font-headline font-bold text-lg sm:text-xl leading-tight">
              Deficit Cost Ranking
            </h3>
            <p className="text-on-primary-container/80 text-xs sm:text-sm mt-1">
              Order in which closing gaps produces the largest step-increase in your career fit.
            </p>

            <div className="mt-4 flex flex-col gap-2">
              {gaps.slice(0, 3).map((g, idx) => (
                <div
                  key={g.dim.id}
                  className="p-3 rounded-2xl bg-surface-container-lowest/40 backdrop-blur-sm flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-on-primary-container text-primary-container flex items-center justify-center font-mono font-bold text-[10px]">
                      {idx + 1}
                    </span>
                    <span className="font-semibold">{g.dim.n}</span>
                  </div>
                  <span className="font-mono font-bold text-amber-800 dark:text-amber-300">
                    -{formatNum(g.gap)} pts
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 pt-2 flex items-center justify-between">
            <span className="font-mono text-xs opacity-80 font-bold uppercase">
              {gaps.length} Actionable Gaps
            </span>
            <button
              onClick={() => setActiveTab('assessment')}
              className="px-4 py-2 rounded-full bg-surface-container-lowest text-on-surface hover:bg-surface-bright text-xs font-bold shadow-xs transition-all cursor-pointer"
            >
              Launch Probe
            </button>
          </div>
        </div>
      </div>

      {/* 6 DIMENSION CAPABILITY BENTO CARDS (Resource Vault Card Style) */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="font-headline font-bold text-xl text-on-surface tracking-tight">
            Six Registered Capability Dimensions
          </h3>
          <span className="text-xs text-on-surface-variant font-mono">
            Click any dimension to view contributing artifacts & proofs
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {DIMS.map((d) => {
            const userVal = measured[d.id] || 0;
            const reqVal = target.t[d.id] || 0;
            const gap = Math.max(0, reqVal - userVal);
            const met = userVal >= reqVal;

            return (
              <div
                key={d.id}
                onClick={() => setInspectDim(d)}
                className="relative overflow-hidden rounded-[32px] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 flex flex-col justify-between min-h-[240px] shadow-xs hover:shadow-md hover:border-primary/50 transition-all cursor-pointer group"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="px-3 py-1 rounded-full bg-secondary-fixed text-on-secondary-fixed font-mono text-[10px] font-bold uppercase tracking-wider">
                      {d.s} · Dimension
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                        met
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {met ? 'Met' : `-${formatNum(gap)} pts`}
                    </span>
                  </div>

                  <h4 className="font-headline font-bold text-base sm:text-lg text-on-surface group-hover:text-primary transition-colors leading-snug">
                    {d.n}
                  </h4>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Half-life: {d.hl} months · Market drift: +{d.drift} pts/mo
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-3 border-t border-outline-variant/15">
                  {(plateMode === 'both' || plateMode === 'measured') && (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px] font-mono text-primary font-semibold">
                        <span>Measured Evidence</span>
                        <span>{formatNum(userVal)}/100</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all duration-500"
                          style={{ width: `${userVal}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {(plateMode === 'both' || plateMode === 'target') && (
                    <div className="flex flex-col gap-1 mt-1">
                      <div className="flex items-center justify-between text-[11px] font-mono text-secondary font-semibold">
                        <span>Role Target Requirement</span>
                        <span>{formatNum(reqVal)}/100</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                        <div
                          className="h-full bg-secondary rounded-full transition-all duration-500"
                          style={{ width: `${reqVal}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 text-[11px] text-on-surface-variant">
                    <span>Evidence Proofs</span>
                    <span className="font-semibold text-primary group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                      <span>Inspect</span>
                      <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
