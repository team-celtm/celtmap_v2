import { api } from '../lib/api';
import React, { useState, useEffect } from 'react';
import { useCapability } from '../context/CapabilityContext';
import { RoleItem, Dimension, getDimension } from '../data/celtmEngine';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';

interface ScoredRole extends RoleItem {
  matchPct: number;
  reqEntries: [Dimension['id'], number][];
}

export const OpportunitiesPage: React.FC = () => {
  const { measured,data } = useCapability();
  const ROLES: RoleItem[] = (data?.publications ?? [])
    .filter((p) => p.kind === 'opportunity')
    .map((p) => ({
      id: p.id,
      n: p.title,
      c: p.class_name ? `Class Placement · ${p.class_name}` : (data?.institution || 'Global Industry Partner'),
      need: p.requirements ?? {},
      open: true,
      why: p.body,
    }));
  const [filter, setFilter] = useState<'all' | 'ready' | 'open'>('all');
  const [selectedRole, setSelectedRole] = useState<RoleItem | null>(null);
  const [appliedRoles, setAppliedRoles] = useState<string[]>([]);

  useEffect(()=>{setAppliedRoles((data?.publications??[]).filter(p=>p.saved).map(p=>p.id));},[data?.publications]);

  useEscapeKey(() => setSelectedRole(null), Boolean(selectedRole));

  // Compute match for each role
  const scoredRoles: ScoredRole[] = ROLES.map((r) => {
    let metCount = 0;
    const reqEntries = Object.entries(r.need || {}) as [Dimension['id'], number][];
    reqEntries.forEach(([k, threshold]) => {
      if ((measured[k] || 0) >= threshold) {
        metCount += 1;
      }
    });
    const matchPct = reqEntries.length > 0 ? Math.round((metCount / reqEntries.length) * 100) : 0;
    return { ...r, matchPct, reqEntries };
  });

  const displayedRoles = scoredRoles.filter((r) => {
    if (filter === 'ready') return r.matchPct >= 70;
    if (filter === 'open') return r.open;
    return true;
  });

  const handleApply = async (roleId: string) => {
    await api(`/publications/${roleId}/save`,{method:"POST"});
    const url=data?.publications.find(p=>p.id===roleId)?.url;if(url)window.open(url,"_blank","noopener,noreferrer");
    setAppliedRoles((prev) => (prev.includes(roleId) ? prev : [...prev, roleId]));
    setSelectedRole(null);
  };

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1400px] mx-auto text-on-surface">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-xs font-semibold uppercase tracking-wider mb-2">
            <span className="material-symbols-outlined text-[15px]">work</span>
            Section 07 · Placement
          </div>
          <h1 className="text-2xl sm:text-3xl font-headline font-bold text-on-surface tracking-tight">
            Opportunities
          </h1>
          <p className="text-sm text-on-surface-variant mt-1 max-w-2xl">
            Live employer roles mapped directly to verified CELTM capability thresholds. No keyword guessing—apply when your passport reaches verified status.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-surface-container border border-outline-variant/30 self-start sm:self-auto">
          <button
            onClick={() => setFilter('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              filter === 'all'
                ? 'bg-primary text-white shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            All Roles ({ROLES.length})
          </button>
          <button
            onClick={() => setFilter('ready')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              filter === 'ready'
                ? 'bg-primary text-white shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            High Match (≥70%)
          </button>
          <button
            onClick={() => setFilter('open')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              filter === 'open'
                ? 'bg-primary text-white shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Hiring Now
          </button>
        </div>
      </div>

      {/* Honest Matching Explainer Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-purple-500/5 dark:bg-purple-950/20 border border-purple-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-purple-500/10 text-primary flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">verified</span>
          </span>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-on-surface">
              Direct Capability Matching Active
            </h3>
            <p className="text-xs text-on-surface-variant">
              CELTM matches your demonstrated capability against verified partner requirements without resume filtering.
            </p>
          </div>
        </div>
        <div className="text-xs font-mono px-3 py-1.5 rounded-xl bg-surface-container-high text-on-surface font-semibold shrink-0">
          {appliedRoles.length} Saved Opportunities
        </div>
      </div>

      {/* Roles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {displayedRoles.map((role) => {
          const isApplied = appliedRoles.includes(role.id);

          return (
            <div
              key={role.id}
              className="p-6 rounded-3xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 hover:border-primary/50 transition-all flex flex-col justify-between gap-5 shadow-xs hover:shadow-md"
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="font-bold text-xs text-primary">{role.c}</span>
                    <h3 className="font-headline font-bold text-lg text-on-surface mt-0.5 leading-snug">
                      {role.n}
                    </h3>
                  </div>

                  <div className="flex flex-col items-end">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold font-mono ${
                        role.matchPct >= 70
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : role.matchPct >= 50
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {role.reqEntries.length ? `${role.matchPct}% Match` : 'Requirements not specified'}
                    </span>
                  </div>
                </div>

                {role.why && (
                  <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-2">
                    {role.why}
                  </p>
                )}

                {/* Requirements tags */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {role.reqEntries.map(([dimId, reqVal]) => {
                    const dim = getDimension(dimId);
                    const userVal = measured[dimId] || 0;
                    const met = userVal >= reqVal;

                    return (
                      <span
                        key={dimId}
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-md flex items-center gap-1 ${
                          met
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        {dim.s} ≥ {reqVal} ({met ? '✓' : `${userVal}`})
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-between gap-3">
                <span className="text-[11px] text-on-surface-variant">
                  {role.open ? '● Accepting Applications' : 'Archived opening'}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedRole(role)}
                    className="px-4 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Details
                  </button>
                  <button
                    onClick={() => handleApply(role.id)}
                    disabled={isApplied}
                    className={`px-5 py-2 rounded-full text-xs font-semibold shadow-xs transition-all cursor-pointer ${
                      isApplied
                        ? 'bg-emerald-600 text-white cursor-default'
                        : 'bg-primary text-white hover:bg-primary/90'
                    }`}
                  >
                    {isApplied ? 'Saved' : 'Save / Open'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ROLE DETAIL MODAL */}
      <ModalPortal isOpen={!!selectedRole} onClose={() => setSelectedRole(null)}>
        {selectedRole && (
          <div className="w-full max-w-lg bg-surface-container-lowest dark:bg-[#121214] rounded-3xl border border-outline-variant/30 shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 sm:p-7 flex flex-col gap-5 pr-5 sm:pr-6">
            <div className="flex items-start justify-between pb-3 border-b border-outline-variant/20">
              <div>
                <span className="text-xs font-bold text-primary">{selectedRole.c}</span>
                <h3 className="font-headline font-bold text-lg text-on-surface mt-0.5 leading-snug">
                  {selectedRole.n}
                </h3>
              </div>
              <button
                onClick={() => setSelectedRole(null)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {selectedRole.why && (
              <div className="flex flex-col gap-2">
                <h4 className="text-xs font-bold text-on-surface">Role Overview & Focus:</h4>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {selectedRole.why}
                </p>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-surface-container-low flex flex-col gap-2">
              <h4 className="text-xs font-bold text-on-surface">Employer Capability Thresholds:</h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {(Object.entries(selectedRole.need || {}) as [Dimension['id'], number][]).map(([dimId, reqVal]) => {
                  const dim = getDimension(dimId);
                  const userVal = measured[dimId] || 0;
                  const met = userVal >= reqVal;

                  return (
                    <div
                      key={dimId}
                      className="p-2 rounded-xl bg-surface-container border border-outline-variant/20 flex items-center justify-between"
                    >
                      <span className="font-medium">{dim.n}</span>
                      <span className={`font-mono font-bold ${met ? 'text-emerald-500' : 'text-amber-500'}`}>
                        {userVal} / {reqVal}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                onClick={() => setSelectedRole(null)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => handleApply(selectedRole.id)}
                className="px-5 py-2 rounded-full bg-primary text-white text-xs font-semibold shadow hover:bg-primary/90 transition-all cursor-pointer"
              >
                Save / Open opportunity
              </button>
            </div>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
};
