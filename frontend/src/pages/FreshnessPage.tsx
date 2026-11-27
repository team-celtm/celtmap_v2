import React, { useState } from 'react';
import { useCapability } from '../context/CapabilityContext';
import { useNavigation } from '../context/NavigationContext';
import { DIMS, Dimension, decayMultiplier } from '../data/celtmEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';
import { formatNum, roundTo } from '../lib/format';

export const FreshnessPage: React.FC = () => {
  const { measured, target, horizon, setHorizon } = useCapability();
  const { setActiveTab } = useNavigation();

  const [showAdvancedMath, setShowAdvancedMath] = useState(false);
  const [selectedDim, setSelectedDim] = useState<Dimension | null>(null);

  useEscapeKey(() => {
    if (selectedDim) setSelectedDim(null);
  }, Boolean(selectedDim));

  // Compute average retained score across all dimensions
  const totalMeasured = DIMS.reduce((acc, d) => acc + (measured[d.id] || 0), 0);
  const totalProjected = DIMS.reduce((acc, d) => {
    const raw = measured[d.id] || 0;
    const mult = decayMultiplier(d.id, horizon);
    return acc + Math.round(raw * mult);
  }, 0);
  const overallRetentionPct = totalMeasured > 0 ? Math.round((totalProjected / totalMeasured) * 100) : 100;

  // Identify fastest decaying dimension
  const mostVolatile = [...DIMS].sort((a, b) => a.hl - b.hl)[0];

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1520px] mx-auto text-on-surface">
      {/* DIMENSION INSPECTION / REASSESSMENT MODAL */}
      <ModalPortal isOpen={!!selectedDim} onClose={() => setSelectedDim(null)}>
        {selectedDim && (
          <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-[#121215] rounded-[36px] border border-outline-variant/30 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 pr-5 sm:pr-7">
            <div className="flex items-start justify-between border-b border-outline-variant/20 pb-3">
              <div>
                <span className="text-xs font-mono font-bold text-primary">
                  {selectedDim.s} · Half-Life Lifespan Analysis
                </span>
                <h3 className="font-headline font-bold text-lg text-on-surface mt-0.5">
                  {selectedDim.n}
                </h3>
              </div>
              <button
                onClick={() => setSelectedDim(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Half-Life</span>
                <span className="text-2xl font-bold font-mono text-on-surface">{selectedDim.hl} mo</span>
              </div>
              <div className="p-3 rounded-2xl bg-surface-container-low border border-outline-variant/20">
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Drift Velocity</span>
                <span className="text-2xl font-bold font-mono text-primary">+{formatNum(selectedDim.drift)} pts/mo</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2 text-xs">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Current Pilot Reading:</span>
                <span className="font-bold text-on-surface font-mono">{formatNum(measured[selectedDim.id] || 0)} pts</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Projected at +{horizon} Months:</span>
                <span className="font-bold text-amber-500 font-mono">
                  {formatNum(Math.round((measured[selectedDim.id] || 0) * decayMultiplier(selectedDim.id, horizon)))} pts
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Target Demand ({target.n}):</span>
                <span className="font-bold text-primary font-mono">{formatNum(target.t[selectedDim.id] || 0)} pts</span>
              </div>
            </div>

            <p className="text-xs text-on-surface-variant leading-relaxed">
              This is an illustrative decay model. It does not change your saved readiness score; new assessments and reviewed work update that score.
            </p>

            <div className="pt-2 flex items-center justify-between">
              <button
                onClick={() => {
                  setSelectedDim(null);
                  setActiveTab('assessment');
                }}
                className="px-5 py-2.5 rounded-full bg-primary hover:bg-primary/90 text-white font-semibold text-xs transition-all shadow-sm cursor-pointer flex items-center gap-1.5"
              >
                <span>Launch Refresh Probe</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </button>
              <button
                onClick={() => setSelectedDim(null)}
                className="px-5 py-2.5 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface cursor-pointer"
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
              Curated Capability Lifespans
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
            <span className="text-on-surface-variant font-mono text-[13px]">
              Section 08 · Freshness
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-on-surface tracking-tight leading-tight">
            Skill Freshness & Half-Lives
          </h1>
          <p className="text-sm sm:text-base text-on-surface-variant font-normal leading-relaxed">
            Explore an illustrative renewal scenario. These assumptions do not change your saved capability readings.
          </p>
        </div>

        {/* POLICY ALLOWANCE CHIP */}
        <div className="flex items-center gap-3 bg-surface-container-low px-4 py-2.5 rounded-full border border-outline-variant/30 self-start md:self-auto shrink-0 shadow-xs">
          <div className="w-7 h-7 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs">
            ✓
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-bold text-on-surface-variant">Policy Allowance</span>
            <span className="text-xs font-bold text-on-surface">2 Free Re-evaluations / Semester</span>
          </div>
        </div>
      </header>

      {/* HORIZON QUICK SELECTOR PILLS */}
      <nav className="flex items-center gap-2 overflow-x-auto pb-4 mb-4">
        <span className="font-mono text-xs uppercase text-on-surface-variant tracking-wider mr-1">
          Horizon:
        </span>
        {[0, 6, 12, 24].map((m) => {
          const isActive = horizon === m;
          return (
            <button
              key={m}
              onClick={() => setHorizon(m)}
              className={`px-4 py-1.5 rounded-full font-mono text-xs font-bold tracking-wider uppercase transition-all shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-on-surface text-surface shadow-xs font-bold'
                  : 'bg-surface-container-lowest hover:bg-surface-container-high border border-outline-variant/30 text-on-surface'
              }`}
            >
              {m === 0 ? 'Today (Now)' : `+${m} Months Ahead`}
            </button>
          );
        })}
      </nav>

      {/* PLAYFUL GEOMETRIC BENTO GRID (Resource Vault Theme) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-stretch mb-8">
        {/* BENTO 1: HERO SPOTLIGHT BENTO CARD - SPANS 8 COLS */}
        <div className="lg:col-span-8 relative overflow-hidden rounded-[36px] bg-gradient-to-br from-purple-700 via-indigo-700 to-purple-900 text-white p-6 sm:p-8 flex flex-col justify-between min-h-[380px] shadow-lg group">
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
            <span className="px-4 py-1.5 rounded-full bg-black/30 dark:bg-black/50 border border-white/20 backdrop-blur-md text-white font-mono text-[11px] font-bold tracking-wider uppercase">
              ★ Forward Decay Simulation
            </span>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/15 border border-white/20 backdrop-blur-md text-xs font-mono font-semibold text-white">
                Horizon: +{horizon} mo
              </span>
            </div>
          </div>

          <div className="relative z-10 my-4 flex flex-col gap-3">
            <div>
              <span className="font-mono text-xs uppercase tracking-wider text-white/80 font-semibold">
                Empirical Retention Index
              </span>
              <h2 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white mt-1">
                {overallRetentionPct}% Retained Capability
              </h2>
            </div>
            <p className="text-sm text-white/90 max-w-xl leading-relaxed">
              {horizon === 0
                ? 'Displaying your current pilot readings, including provisional evidence signals where assessment results are unavailable.'
                : `Simulating a +${horizon}-month horizon without renewal. Dynamic skills like ${mostVolatile.n} experience the sharpest drift due to modern toolchain velocity.`}
            </p>

            {/* Slider Control embedded inside spotlight */}
            <div className="bg-black/60 dark:bg-black/70 p-4 sm:p-5 rounded-2xl backdrop-blur-md border border-white/25 mt-2 flex flex-col gap-2.5 shadow-inner">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="font-bold text-white tracking-wide">Simulation Slider</span>
                <span className="font-bold text-white bg-white/20 px-2.5 py-0.5 rounded-full text-[11px] border border-white/20">
                  {horizon === 0 ? 'Present Measured Evidence' : `+${horizon} Months Forward`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={3}
                value={horizon}
                onChange={(e) => setHorizon(Number(e.target.value))}
                className="w-full accent-white h-2 bg-white/30 rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono text-white/90 font-bold px-0.5">
                <span>Now (0m)</span>
                <span>+6 mo</span>
                <span>+12 mo</span>
                <span>+18 mo</span>
                <span>+24 mo</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div>
                <span className="text-[10px] font-mono uppercase text-white/75 font-medium block">
                  Measured Sum
                </span>
                <span className="font-mono text-lg font-bold text-white">{totalMeasured} pts</span>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div>
                <span className="text-[10px] font-mono uppercase text-white/75 font-medium block">
                  Projected Sum
                </span>
                <span className="font-mono text-lg font-bold text-white">{totalProjected} pts</span>
              </div>
            </div>

            <button
              onClick={() => setActiveTab('assessment')}
              className="px-6 py-2.5 rounded-full bg-surface-container-lowest text-on-surface text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
            >
              <span>Refresh Skills</span>
              <span className="material-symbols-outlined text-[16px]">restart_alt</span>
            </button>
          </div>
        </div>

        {/* BENTO 2: ARCH CARD (Policy & Durability Engine) - SPANS 4 COLS */}
        <div className="lg:col-span-4 relative overflow-hidden rounded-[36px] bg-primary-container text-on-primary-container p-6 sm:p-8 flex flex-col justify-between min-h-[380px] shadow-sm border border-outline-variant/30 group">
          {/* Geometric Border Arch Rings */}
          <div className="absolute -right-10 -bottom-10 w-48 h-48 rounded-full border-[18px] border-on-primary-container/10 pointer-events-none transition-transform duration-500 group-hover:scale-110" />

          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="px-3 py-1 rounded-full bg-on-primary-container/10 text-on-primary-container font-mono text-[10px] font-bold tracking-wider uppercase">
                Institutional Policy
              </span>
              <span className="material-symbols-outlined text-primary text-[22px]">verified_user</span>
            </div>

            <h3 className="font-display font-bold text-xl sm:text-2xl text-on-primary-container tracking-tight leading-snug">
              2 Free Renewal Probes per Semester
            </h3>
            <p className="text-xs text-on-primary-container/80 mt-2 leading-relaxed">
              New assessments and reviewed work update your Skills Passport. This simulation does not reduce your saved scores.
            </p>
          </div>

          <div className="my-4 p-4 rounded-2xl bg-on-primary-container/5 border border-on-primary-container/10 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-on-primary-container/80">Structural Retention Floor:</span>
              <span className="font-mono font-bold text-on-primary-container">40% Model Floor</span>
            </div>
            <div className="w-full bg-on-primary-container/15 h-2 rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full" style={{ width: '40%' }} />
            </div>
            <span className="text-[11px] text-on-primary-container/70">
              This illustration assumes a 40% floor; it is not a validated measure of retained skill.
            </span>
          </div>

          <button
            onClick={() => setActiveTab('assessment')}
            className="w-full py-3 rounded-full bg-on-surface text-surface text-xs font-bold hover:bg-inverse-surface shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Browse Renewal Assessments</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
        </div>
      </div>

      {/* DIMENSION HALF-LIFE BENTO CARDS (Resource Vault Style 6-Card Grid) */}
      <div className="flex flex-col gap-4 mb-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-on-surface tracking-tight">
              Dimension Half-Lives & Drift Velocities
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
              Ranked from fastest decaying to most durable conceptual foundation. Click any card to inspect renewal options.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {DIMS.map((d) => {
            const rawScore = measured[d.id] || 0;
            const mult = decayMultiplier(d.id, horizon);
            const projectedScore = Math.round(rawScore * mult);
            const targetScore = target.t[d.id] || 0;
            const isVolatile = d.hl <= 12;

            return (
              <div
                key={d.id}
                onClick={() => setSelectedDim(d)}
                className="rounded-[32px] bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 p-6 flex flex-col justify-between shadow-xs hover:shadow-md hover:border-primary/40 transition-all cursor-pointer group"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-full bg-surface-container-high text-on-surface font-mono text-xs font-bold">
                      {d.s}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase ${
                        isVolatile
                          ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                          : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {isVolatile ? 'High Volatility' : 'Durable Foundation'}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline font-bold text-base sm:text-lg text-on-surface group-hover:text-primary transition-colors">
                      {d.n}
                    </h3>
                    <p className="text-xs text-on-surface-variant line-clamp-2">
                      Half-life: {d.hl} months · Market drift: +{d.drift} pts/mo
                    </p>
                  </div>
                </div>

                {/* Score & Decay Indicator Bar */}
                <div className="my-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-on-surface-variant">Measured: <strong>{formatNum(rawScore)} pts</strong></span>
                    <span className={projectedScore < targetScore ? 'text-amber-500 font-bold' : 'text-primary font-bold'}>
                      Horizon: {formatNum(projectedScore)} pts ({roundTo(projectedScore - rawScore, 3) >= 0 ? `+${formatNum(roundTo(projectedScore - rawScore, 3))}` : `${formatNum(roundTo(projectedScore - rawScore, 3))}`})
                    </span>
                  </div>

                  <div className="w-full bg-surface-container-high h-2 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, (projectedScore / 100) * 100)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-on-surface-variant font-mono">
                    <span>Half-Life: {d.hl} mo</span>
                    <span>Drift: +{formatNum(d.drift)} pts/mo</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-outline-variant/20 flex items-center justify-between">
                  <span className="text-xs font-semibold text-primary group-hover:underline flex items-center gap-1">
                    <span>Inspect Details</span>
                    <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                  </span>
                  <span className="text-[11px] font-mono text-on-surface-variant">
                    Target: {formatNum(targetScore)} pts
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* EXPANDABLE MATHEMATICAL MODEL DETAILS (Resource Vault Theme) */}
      <div className="rounded-[32px] border border-outline-variant/30 overflow-hidden bg-surface-container-lowest dark:bg-[#121215] shadow-xs">
        <button
          onClick={() => setShowAdvancedMath(!showAdvancedMath)}
          className="w-full p-6 flex items-center justify-between text-left text-sm font-semibold text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">functions</span>
            </div>
            <div>
              <span className="font-headline font-bold text-base block text-on-surface">
                Mathematical Decay Model & Saturated Scoring Curve
              </span>
              <span className="text-xs text-on-surface-variant font-normal">
                Empirical exponential formulation with asymptotic retention floors.
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[22px] text-on-surface-variant">
            {showAdvancedMath ? 'expand_less' : 'expand_more'}
          </span>
        </button>

        {showAdvancedMath && (
          <div className="p-6 border-t border-outline-variant/20 bg-surface-container-low/50 text-xs text-on-surface-variant flex flex-col gap-4 font-mono leading-relaxed">
            <p>
              This illustration uses an exponential curve with assumed half-lives, not empirically validated individual predictions:
            </p>
            <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/20 text-on-surface font-mono text-xs">
              <code>decayMultiplier(t, hl) = DECAY_FLOOR + (1 - DECAY_FLOOR) * (0.5)^(t / hl)</code>
            </div>
            <p>
              Where <code>DECAY_FLOOR = 0.40</code> guarantees foundational conceptual knowledge retains enduring value. 
              Evidence points saturate logarithmically via <code>Score = 94 * (1 - e^(-raw / 78))</code> to reward depth over shallow credential accumulation.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};