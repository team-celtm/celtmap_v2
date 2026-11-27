import React, { useState } from 'react';
import { useCapability } from '../context/CapabilityContext';
import { useNavigation } from '../context/NavigationContext';
import { useToast } from '../context/ToastContext';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';
import { getDimension, BriefingItem } from '../data/celtmEngine';

export const WeeklyBriefingPage: React.FC = () => {
  const { briefings, appliedBriefings, applyBriefing, target } = useCapability();
  const { setActiveTab } = useNavigation();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'all' | 'career' | 'applied'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedBriefing, setSelectedBriefing] = useState<BriefingItem | null>(null);

  useEscapeKey(() => setSelectedBriefing(null), Boolean(selectedBriefing));

  const careerAlignedCount = briefings.filter((b) => (target.t[b.dim] ?? 0) > 0).length;

  const displayedBriefings = briefings.filter((b) => {
    if (filter === 'applied') return appliedBriefings.includes(b.id);
    if (filter === 'career') return (target.t[b.dim] ?? 0) > 0;
    return true;
  });

  const handleToggleApply = async (id: string, isCurrentlyApplied: boolean) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await applyBriefing(id);
      showToast(
        isCurrentlyApplied
          ? 'Removed briefing from your Roadmap.'
          : '✓ Applied to Roadmap! Check your updated learning path on Roadmap.'
      );
    } catch {
      showToast('Could not update Roadmap. Please try again.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1400px] mx-auto text-on-surface">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-xs font-semibold uppercase tracking-wider mb-2">
            <span className="material-symbols-outlined text-[15px]">newspaper</span>
            Section 09 · Industry Pulse
          </div>
          <h1 className="text-2xl sm:text-3xl font-headline font-bold text-on-surface tracking-tight">
            Weekly Briefing
          </h1>
          <p className="text-sm text-on-surface-variant mt-1 max-w-2xl">
            What moved in your field this week. Curated changes in tooling, model architectures, and production standards relevant to{' '}
            <strong className="text-on-surface">{target.n}</strong>. Click any briefing to read full takeaways and attach directly to your learning roadmap.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1 p-1 rounded-full bg-surface-container border border-outline-variant/30 self-start sm:self-auto flex-wrap">
          <button
            onClick={() => setFilter('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              filter === 'all'
                ? 'bg-primary text-white shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            All Updates ({briefings.length})
          </button>
          <button
            onClick={() => setFilter('career')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              filter === 'career'
                ? 'bg-primary text-white shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Target Career ({careerAlignedCount})
          </button>
          <button
            onClick={() => setFilter('applied')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              filter === 'applied'
                ? 'bg-primary text-white shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Applied to Roadmap ({appliedBriefings.length})
          </button>
        </div>
      </div>

      {/* Briefings List */}
      <div className="flex flex-col gap-4">
        {displayedBriefings.length === 0 ? (
          <div className="p-12 rounded-3xl border border-dashed border-outline-variant/30 bg-surface-container-lowest dark:bg-[#101013] text-center flex flex-col items-center justify-center gap-3">
            <span className="material-symbols-outlined text-4xl text-on-surface-variant/40">
              library_books
            </span>
            <p className="text-sm text-on-surface-variant font-medium">
              {filter === 'applied'
                ? 'No briefings applied to your Roadmap yet. Browse updates and click "Apply to Roadmap".'
                : 'No briefings match this filter.'}
            </p>
            {filter !== 'all' && (
              <button
                onClick={() => setFilter('all')}
                className="px-4 py-1.5 rounded-full bg-primary/10 text-primary font-bold text-xs hover:bg-primary/20 transition-all cursor-pointer"
              >
                View All Updates
              </button>
            )}
          </div>
        ) : (
          displayedBriefings.map((item) => {
            const dim = getDimension(item.dim);
            const isApplied = appliedBriefings.includes(item.id);
            const isCareerAligned = (target.t[item.dim] ?? 0) > 0;
            const isBusy = busyId === item.id;

            return (
              <div
                key={item.id}
                onClick={() => setSelectedBriefing(item)}
                className={`p-6 rounded-3xl transition-all border flex flex-col sm:flex-row sm:items-start justify-between gap-5 cursor-pointer group ${
                  isApplied
                    ? 'bg-surface-container-lowest dark:bg-[#121215] border-emerald-500/35 hover:border-emerald-500/70 shadow-sm'
                    : 'bg-surface-container-lowest dark:bg-[#101013] border-outline-variant/30 hover:border-purple-500/50 shadow-xs'
                }`}
              >
                <div className="flex flex-col gap-2.5 max-w-3xl min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-primary/10 text-primary">
                      {dim.n} ({dim.s})
                    </span>

                    {/* Source / Class Briefing Tag */}
                    {item.src && (
                      <span className="font-mono text-[10px] font-semibold tracking-wider px-2 py-0.5 rounded bg-surface-container-high text-on-surface-variant">
                        {item.src}
                      </span>
                    )}

                    {/* Author / Teacher Name if available */}
                    {item.author_name && (
                      <span className="font-mono text-[10px] text-on-surface-variant flex items-center gap-1">
                        <span className="material-symbols-outlined text-[13px]">person</span>
                        <span>Faculty: {item.author_name}</span>
                      </span>
                    )}

                    {/* Career Goal Alignment Tag */}
                    {isCareerAligned && (
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-500/10 text-purple-700 dark:text-purple-300">
                        Relevant to {target.n}
                      </span>
                    )}

                    {item.delta && (
                      <span className="text-[11px] text-on-surface-variant font-mono">
                        Impact: {item.delta > 0 ? `+${item.delta}% demand` : `${item.delta}% demand`}
                      </span>
                    )}
                  </div>

                  <h3 className="font-headline font-bold text-base sm:text-lg text-on-surface group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed line-clamp-3">
                    {item.sum}
                  </p>

                  <div className="flex items-center gap-3 pt-1 text-xs">
                    <span className="text-purple-600 dark:text-purple-400 font-semibold flex items-center gap-1 group-hover:underline">
                      <span className="material-symbols-outlined text-[16px]">menu_book</span>
                      <span>Click to read full briefing</span>
                    </span>

                    {item.url && (
                      <span className="text-on-surface-variant font-mono text-[11px] flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">link</span>
                        <span>Reference attached</span>
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-3 shrink-0 pt-2 sm:pt-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => handleToggleApply(item.id, isApplied)}
                    disabled={isBusy}
                    className={`px-5 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                      isApplied
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 shadow-xs'
                        : 'bg-primary text-white hover:bg-primary/90 shadow-xs'
                    }`}
                  >
                    {isBusy ? (
                      <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    ) : isApplied ? (
                      <>
                        <span className="material-symbols-outlined text-[16px]">check_circle</span>
                        <span>Applied to Roadmap</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-[16px]">add_task</span>
                        <span>Apply to Roadmap</span>
                      </>
                    )}
                  </button>

                  {isApplied && (
                    <button
                      onClick={() => setActiveTab('roadmap')}
                      className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>View in Roadmap</span>
                      <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* FULL READER MODAL (When clicking any briefing) */}
      <ModalPortal isOpen={Boolean(selectedBriefing)} onClose={() => setSelectedBriefing(null)}>
        {selectedBriefing && (() => {
          const dim = getDimension(selectedBriefing.dim);
          const isApplied = appliedBriefings.includes(selectedBriefing.id);
          const isBusy = busyId === selectedBriefing.id;

          return (
            <div className="w-full max-w-2xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 rounded-[28px] p-6 sm:p-8 shadow-2xl flex flex-col gap-5 text-on-surface max-h-[90vh] overflow-hidden animate-scaleUp">
              {/* Modal Top Bar */}
              <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-primary/10 text-primary">
                    {dim.n} ({dim.s})
                  </span>
                  <span className="font-mono text-[10px] font-semibold tracking-wider px-2.5 py-1 rounded bg-surface-container-high text-on-surface-variant">
                    {selectedBriefing.src}
                  </span>
                </div>
                <button
                  onClick={() => setSelectedBriefing(null)}
                  className="w-8 h-8 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface flex items-center justify-center transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              {/* Title & Metadata */}
              <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                <div>
                  <h2 className="font-display font-bold text-xl sm:text-2xl text-on-surface leading-tight">
                    {selectedBriefing.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant mt-2 pt-1 border-t border-outline-variant/10">
                    {selectedBriefing.author_name && (
                      <span className="flex items-center gap-1 font-mono">
                        <span className="material-symbols-outlined text-[15px] text-purple-600">person</span>
                        <span>Instructor: <strong>{selectedBriefing.author_name}</strong> {selectedBriefing.author_email ? `(${selectedBriefing.author_email})` : ''}</span>
                      </span>
                    )}
                    {selectedBriefing.created_at && (
                      <span className="font-mono">
                        Published: {new Date(selectedBriefing.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                    )}
                  </div>
                </div>

                {/* Full Body / Invariants */}
                <div className="p-5 rounded-2xl bg-surface-container-low/60 dark:bg-[#16161c] border border-outline-variant/20 text-sm leading-relaxed whitespace-pre-wrap font-sans text-on-surface">
                  {selectedBriefing.sum}
                </div>

                {/* Context / Reason */}
                {selectedBriefing.why && (
                  <div className="p-3.5 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/40 text-xs text-purple-900 dark:text-purple-200 flex items-start gap-2">
                    <span className="material-symbols-outlined text-[18px] text-purple-600 shrink-0">info</span>
                    <div>
                      <strong className="block font-semibold">Faculty / Institution Note:</strong>
                      <p className="mt-0.5">{selectedBriefing.why}</p>
                    </div>
                  </div>
                )}

                {/* External Link / Reference Material */}
                {selectedBriefing.url && (
                  <div className="p-4 rounded-2xl bg-surface-container-high/60 border border-outline-variant/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="material-symbols-outlined text-purple-600 text-[20px] shrink-0">link</span>
                      <div className="min-w-0">
                        <strong className="block text-xs font-bold text-on-surface truncate">
                          Attached Reference Material
                        </strong>
                        <span className="text-[11px] font-mono text-on-surface-variant truncate block">
                          {selectedBriefing.url}
                        </span>
                      </div>
                    </div>
                    <a
                      href={selectedBriefing.url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-1.5 rounded-full bg-purple-600 text-white font-bold text-xs hover:bg-purple-700 transition-all flex items-center gap-1 shrink-0"
                    >
                      <span>Open Link</span>
                      <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                    </a>
                  </div>
                )}
              </div>

              {/* Modal Bottom Actions */}
              <div className="pt-3 border-t border-outline-variant/20 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    onClick={() => handleToggleApply(selectedBriefing.id, isApplied)}
                    disabled={isBusy}
                    className={`flex-1 sm:flex-none px-6 py-2.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 shadow-sm ${
                      isApplied
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-primary text-white hover:bg-primary/90'
                    }`}
                  >
                    {isBusy ? (
                      <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    ) : isApplied ? (
                      <>
                        <span className="material-symbols-outlined text-[16px]">check_circle</span>
                        <span>In Your Roadmap (Click to Remove)</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-[16px]">add_task</span>
                        <span>Apply to Roadmap</span>
                      </>
                    )}
                  </button>

                  {isApplied && (
                    <button
                      onClick={() => {
                        setSelectedBriefing(null);
                        setActiveTab('roadmap');
                      }}
                      className="px-4 py-2.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-bold text-xs hover:bg-purple-200 transition-all cursor-pointer"
                    >
                      View in Roadmap →
                    </button>
                  )}
                </div>

                <button
                  onClick={() => setSelectedBriefing(null)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-semibold text-xs transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          );
        })()}
      </ModalPortal>
    </div>
  );
};
