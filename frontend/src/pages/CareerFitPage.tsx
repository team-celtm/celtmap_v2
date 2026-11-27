import React from 'react';
import { useCapability } from '../context/CapabilityContext';
import { useNavigation } from '../context/NavigationContext';
import { DIMS, calculateFitPercentage, getDimension } from '../data/celtmEngine';
import { formatNum, roundTo } from '../lib/format';

export const CareerFitPage: React.FC = () => {
  const { data, target, setTarget, measured, careers: CAREERS } = useCapability();
  const { setActiveTab } = useNavigation();

  // Find top gaps for active target
  const activeGaps = DIMS.map((d) => {
    const targetVal = roundTo(target.t[d.id] || 0, 3);
    const userVal = roundTo(measured[d.id] || 0, 3);
    return {
      dim: d,
      targetVal,
      userVal,
      gap: roundTo(Math.max(0, targetVal - userVal), 3),
    };
  })
    .filter((g) => g.gap > 0)
    .sort((a, b) => b.gap - a.gap);

  const activeFit = data?.fit == null ? 'Pending' : `${data.fit}%`;

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* HEADER: Bento-styled with Orange & Blue Accents */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8 pt-2">
        <div className="flex flex-col gap-2 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-[11px] font-bold tracking-wider uppercase">
              Target Calibration
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
            <span className="text-on-surface-variant font-mono text-xs">
              Direct Two-Plate Alignment
            </span>
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl text-on-surface tracking-tight leading-tight">
            Career Fit & Trajectories
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
            Where your demonstrated capability points. <strong className="text-blue-600 dark:text-blue-400 font-semibold">Blue bars</strong> show what your measured evidence proves; <strong className="text-orange-600 dark:text-orange-400 font-semibold">orange bars</strong> show your current learning targets.
          </p>
        </div>

        {/* Active Target Chip */}
        <div className="flex items-center gap-3 p-3.5 rounded-3xl bg-surface-container-low border border-outline-variant/30 shadow-xs shrink-0 self-start md:self-auto">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center font-bold text-lg shadow-sm">
            🎯
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] font-mono uppercase tracking-wider text-on-surface-variant font-bold">
              Active Target Goal
            </span>
            <span className="text-sm font-bold text-on-surface">{target.n}</span>
          </div>
          <span className="ml-2 px-3 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-mono font-bold">
            {activeFit} Fit
          </span>
        </div>
      </div>

      {/* SPOTLIGHT HERO BENTO: Active Target Diagnostic (Practice Hub Bento Aesthetic) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8 items-stretch">
        {/* Left 8 Cols: Spotlight Target Overview */}
        <div className="lg:col-span-8 relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#1e1b4b] via-[#1e293b] to-[#0f172a] text-white p-7 sm:p-9 flex flex-col justify-between min-h-[340px] shadow-xl border border-white/10 group">
          {/* Subtle Ambient Blooms */}
          <div className="absolute -right-10 -top-10 w-72 h-72 rounded-full bg-blue-500/20 blur-3xl pointer-events-none" />
          <div className="absolute -left-10 -bottom-10 w-72 h-72 rounded-full bg-orange-500/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="px-3.5 py-1.5 rounded-full bg-blue-500/25 border border-blue-400/30 text-blue-300 font-mono text-[11px] font-bold uppercase tracking-wider">
                ★ Primary Track
              </span>
              <span className="px-3 py-1.5 rounded-full bg-orange-500/20 border border-orange-400/30 text-orange-300 font-mono text-[11px] font-bold uppercase tracking-wider">
                High Market Demand
              </span>
            </div>
            <span className="font-mono text-xs text-slate-300">
              Registration Code: {target.id.toUpperCase()}
            </span>
          </div>

          <div className="relative z-10 py-5">
            <h2 className="font-headline font-bold text-2xl sm:text-3xl text-white tracking-tight">
              {target.n}
            </h2>
            <p className="text-slate-300 text-sm sm:text-base mt-2 max-w-2xl leading-relaxed">
              {target.w}
            </p>

            {/* 3 Stats Chips in Orange & Blue */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-6">
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md flex flex-col">
                <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 font-bold">Readiness Fit</span>
                <span className="text-2xl font-bold font-mono text-blue-400 mt-0.5">{activeFit}</span>
                <span className="text-[11px] text-slate-300">Two-Plate Alignment</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md flex flex-col">
                <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 font-bold">Top Skill Gap</span>
                <span className="text-2xl font-bold font-mono text-orange-400 mt-0.5">
                  {activeGaps[0] ? `-${formatNum(activeGaps[0].gap)} pts` : '0 pts'}
                </span>
                <span className="text-[11px] text-slate-300">
                  {activeGaps[0] ? activeGaps[0].dim.n : 'Fully Aligned'}
                </span>
              </div>
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md flex flex-col">
                <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 font-bold">Est. Compensation</span>
                <span className="text-2xl font-bold font-mono text-emerald-400 mt-0.5">₹18–26L</span>
                <span className="text-[11px] text-slate-300">Verified Base Range</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => setActiveTab('roadmap')}
              className="px-6 py-3 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg transition-all cursor-pointer"
            >
              <span>Work on Roadmap Milestones</span>
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
            <button
              onClick={() => setActiveTab('capability-reading')}
              className="px-5 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm backdrop-blur-md transition-all cursor-pointer"
            >
              Inspect Plate Capabilities
            </button>
          </div>
        </div>

        {/* Right 4 Cols: Quick Gap Closing Priority */}
        <div className="lg:col-span-4 rounded-[32px] bg-surface-container-low border border-outline-variant/30 p-6 sm:p-7 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                Actionable Deficits
              </span>
              <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
            </div>
            <h3 className="font-headline font-bold text-lg text-on-surface leading-tight">
              Gaps to Close for {target.n}
            </h3>
            <p className="text-xs text-on-surface-variant mt-1">
              Priority areas where your measured capability is below the target bar.
            </p>

            <div className="flex flex-col gap-2.5 mt-5">
              {activeGaps.slice(0, 3).map((g) => (
                <div
                  key={g.dim.id}
                  className="p-3.5 rounded-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/20 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-on-surface">{g.dim.n}</span>
                    <span className="font-mono font-bold text-orange-600 dark:text-orange-400">
                      -{formatNum(g.gap)} pts
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant font-mono">
                    <span className="text-blue-600 dark:text-blue-400">Evidence: {formatNum(g.userVal)}</span>
                    <span className="text-orange-600 dark:text-orange-400">Target: {formatNum(g.targetVal)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => setActiveTab('assessment')}
            className="w-full mt-4 py-2.5 rounded-full bg-orange-500/10 hover:bg-orange-500/20 text-orange-700 dark:text-orange-300 font-bold text-xs transition-colors text-center cursor-pointer"
          >
            Take Gap Assessment
          </button>
        </div>
      </div>

      {/* CAREER TRAJECTORY CARDS GRID (Bento styled with blue and orange) */}
      <div className="flex flex-col gap-4 mb-8">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-headline font-bold text-xl text-on-surface tracking-tight">
              Available Engineering Trajectories
            </h3>
            <span className="text-xs text-on-surface-variant">
              Compare your evidence across all 4 benchmark roles and switch active goal anytime.
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {CAREERS.map((c, idx) => {
            const fit = calculateFitPercentage(measured, c.t);
            const isSelected = target.id === c.id;

            const gapsForRole = DIMS.map((d) => {
              const req = roundTo(c.t[d.id] || 0, 3);
              const cur = roundTo(measured[d.id] || 0, 3);
              return {
                dim: d,
                gap: roundTo(Math.max(0, req - cur), 3),
              };
            })
              .filter((g) => g.gap > 0)
              .sort((a, b) => b.gap - a.gap);

            return (
              <div
                key={c.id}
                className={`p-6 sm:p-7 rounded-[32px] transition-all border flex flex-col justify-between gap-5 relative overflow-hidden ${
                  isSelected
                    ? 'bg-surface-container-lowest dark:bg-[#121217] border-blue-500 shadow-lg ring-2 ring-blue-500/20'
                    : 'bg-surface-container-lowest dark:bg-[#101013] border-outline-variant/30 hover:border-blue-500/50 shadow-xs hover:shadow-md'
                }`}
              >
                {isSelected && (
                  <div className="absolute top-5 right-5 px-3 py-1 rounded-full bg-blue-600 text-white text-[10px] font-mono font-bold uppercase tracking-wider shadow-sm">
                    ● Active Target
                  </div>
                )}

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 px-2.5 py-1 rounded-xl bg-blue-500/10">
                      0{idx + 1}
                    </span>
                    <h4 className="font-headline font-bold text-lg text-on-surface leading-tight">
                      {c.n}
                    </h4>
                  </div>
                  <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                    {c.w}
                  </p>
                </div>

                {/* Fit Percentage & Two-Plate Bar */}
                <div className="p-4 rounded-2xl bg-surface-container-low dark:bg-black/30 border border-outline-variant/20 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-on-surface">Capability Match</span>
                    <span className="font-mono font-bold text-base text-blue-600 dark:text-blue-400">{fit}%</span>
                  </div>

                  {/* Overlap Progress Bar (Blue for measured progress) */}
                  <div className="w-full h-3 rounded-full bg-surface-container-high dark:bg-slate-800 overflow-hidden flex">
                    <div
                      style={{ width: `${fit}%` }}
                      className="h-full bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full transition-all duration-500"
                    />
                  </div>

                  {/* Primary Gaps */}
                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant pt-1">
                    <span>
                      {gapsForRole.length === 0 ? (
                        <span className="text-emerald-500 font-semibold font-mono">● All dimensions satisfied</span>
                      ) : (
                        <span>
                          Top gap: <strong className="text-orange-600 dark:text-orange-400">{gapsForRole[0].dim.n} (-{formatNum(gapsForRole[0].gap)})</strong>
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-on-surface-variant">
                      {gapsForRole.length} deficits
                    </span>
                  </div>
                </div>

                {/* Action button */}
                <div className="pt-2 flex items-center justify-between gap-3 border-t border-outline-variant/15">
                  <span className="text-[11px] text-on-surface-variant font-mono">
                    Threshold: {Object.values(c.t).reduce((a, b) => a + b, 0)} total pts
                  </span>

                  {isSelected ? (
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1 font-mono">
                      <span>Calibrated</span>
                      <span className="material-symbols-outlined text-[16px]">check</span>
                    </span>
                  ) : (
                    <button
                      onClick={() => void setTarget(c).catch((error: Error) => window.alert(error.message))}
                      className="px-5 py-2 rounded-full bg-surface-container-high hover:bg-blue-600 hover:text-white text-on-surface text-xs font-semibold transition-all cursor-pointer shadow-xs"
                    >
                      Set as Target Goal
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* TWO-PLATE DETAILED COMPARISON BENTO */}
      <div className="rounded-[32px] bg-surface-container-low p-6 sm:p-8 border border-outline-variant/20 shadow-xs flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-outline-variant/20">
          <div>
            <h3 className="font-headline font-bold text-lg text-on-surface">
              Dimension Requirements: {target.n}
            </h3>
            <span className="text-xs text-on-surface-variant">
              Side-by-side view of demonstrated capability (<span className="text-blue-600 dark:text-blue-400 font-semibold">Blue</span>) against role criteria (<span className="text-orange-600 dark:text-orange-400 font-semibold">Orange</span>).
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono">
            <span className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400 font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Measured
            </span>
            <span className="flex items-center gap-1.5 text-orange-600 dark:text-orange-400 font-bold">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Target Requirement
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {DIMS.map((d) => {
            const userVal = roundTo(measured[d.id] || 0, 3);
            const reqVal = roundTo(target.t[d.id] || 0, 3);
            const gap = roundTo(Math.max(0, reqVal - userVal), 3);
            const met = userVal >= reqVal;

            return (
              <div
                key={d.id}
                className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/20 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase text-primary px-2 py-0.5 rounded bg-primary/10">
                      {d.s}
                    </span>
                    <h4 className="font-bold text-sm text-on-surface mt-1.5">{d.n}</h4>
                  </div>
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                      met
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-orange-500/10 text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {met ? 'Met' : `-${formatNum(gap)} pts`}
                  </span>
                </div>

                <div className="flex flex-col gap-1.5 pt-1">
                  {/* Measured Bar (Blue) */}
                  <div className="flex items-center justify-between text-[11px] font-mono text-blue-600 dark:text-blue-400">
                    <span>Evidence</span>
                    <span>{formatNum(userVal)}/100</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${userVal}%` }} />
                  </div>

                  {/* Target Bar (Orange) */}
                  <div className="flex items-center justify-between text-[11px] font-mono text-orange-600 dark:text-orange-400 mt-1">
                    <span>Target Req</span>
                    <span>{formatNum(reqVal)}/100</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
                    <div className="h-full bg-orange-500 rounded-full" style={{ width: `${reqVal}%` }} />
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
