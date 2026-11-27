import { useLearner } from '../context/LearnerContext';
import { useCapability } from '../context/CapabilityContext';
import { getDimension, BriefingItem } from '../data/celtmEngine';
import { api } from '../lib/api';
import React, { useState } from 'react';
import { useNavigation } from '../context/NavigationContext';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ModalPortal } from '../components/ui/ModalPortal';
import { formatNum, roundTo } from '../lib/format';

export interface MilestoneItem {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  status: 'completed' | 'in-progress' | 'upcoming';
  progress?: number; // 0-100
  timeEstimate: string;
  topics: string[];
  dimension: string;
  dimensionCode: string;
  isUnlocked?: boolean;
  unlockPrerequisite?: {
    priorTitle: string;
    requiredScore: number;
    currentScore: number;
    actionDescription: string;
  };
  accent: {
    bgLight: string;
    bgDark: string;
    borderLight: string;
    borderDark: string;
    iconBgLight: string;
    iconBgDark: string;
    iconColorLight: string;
    iconColorDark: string;
    badgeBgLight: string;
    badgeBgDark: string;
    badgeTextLight: string;
    badgeTextDark: string;
  };
}

const DIM_METADATA: Record<string, { label: string; icon: string }> = {
  ai: { label: 'Applied AI', icon: 'psychology' },
  sys: { label: 'Systems & Infra', icon: 'dns' },
  dat: { label: 'Data Reasoning', icon: 'database' },
  fra: { label: 'Frameworks & Standards', icon: 'account_tree' },
  com: { label: 'Communication & Defense', icon: 'record_voice_over' },
  del: { label: 'Delivery & Architecture', icon: 'rocket_launch' },
};

const PALETTES = [
  {
    bgLight: 'bg-[#fff1f2]',
    bgDark: 'dark:bg-[#1f0f15]',
    borderLight: 'border-[#ffe4e6]',
    borderDark: 'dark:border-[#f43f5e]/25',
    iconBgLight: 'bg-[#ffe4e6]',
    iconBgDark: 'dark:bg-[#881337]/40',
    iconColorLight: 'text-[#e11d48]',
    iconColorDark: 'dark:text-[#fda4af]',
    badgeBgLight: 'bg-[#dcfce7]',
    badgeBgDark: 'dark:bg-[#052e16]/60',
    badgeTextLight: 'text-[#16a34a]',
    badgeTextDark: 'dark:text-[#4ade80]',
  },
  {
    bgLight: 'bg-[#fefce8]',
    bgDark: 'dark:bg-[#1e1909]',
    borderLight: 'border-[#fef08a]',
    borderDark: 'dark:border-[#eab308]/25',
    iconBgLight: 'bg-[#fef3c7]',
    iconBgDark: 'dark:bg-[#78350f]/40',
    iconColorLight: 'text-[#d97706]',
    iconColorDark: 'dark:text-[#fde047]',
    badgeBgLight: 'bg-[#dcfce7]',
    badgeBgDark: 'dark:bg-[#052e16]/60',
    badgeTextLight: 'text-[#16a34a]',
    badgeTextDark: 'dark:text-[#4ade80]',
  },
  {
    bgLight: 'bg-[#eff6ff]',
    bgDark: 'dark:bg-[#0b172a]',
    borderLight: 'border-[#bfdbfe]',
    borderDark: 'dark:border-[#3b82f6]/30',
    iconBgLight: 'bg-[#dbeafe]',
    iconBgDark: 'dark:bg-[#1e3a8a]/40',
    iconColorLight: 'text-[#2563eb]',
    iconColorDark: 'dark:text-[#93c5fd]',
    badgeBgLight: 'bg-[#f3e8ff]',
    badgeBgDark: 'dark:bg-[#3b0764]/60',
    badgeTextLight: 'text-[#7c3aed]',
    badgeTextDark: 'dark:text-[#d8b4fe]',
  },
  {
    bgLight: 'bg-[#f0fdf4]',
    bgDark: 'dark:bg-[#091e13]',
    borderLight: 'border-[#bbf7d0]',
    borderDark: 'dark:border-[#22c55e]/25',
    iconBgLight: 'bg-[#dcfce7]',
    iconBgDark: 'dark:bg-[#14532d]/40',
    iconColorLight: 'text-[#16a34a]',
    iconColorDark: 'dark:text-[#86efac]',
    badgeBgLight: 'bg-slate-100',
    badgeBgDark: 'dark:bg-slate-800',
    badgeTextLight: 'text-slate-500',
    badgeTextDark: 'dark:text-slate-400',
  },
  {
    bgLight: 'bg-[#faf5ff]',
    bgDark: 'dark:bg-[#170e28]',
    borderLight: 'border-[#e9d5ff]',
    borderDark: 'dark:border-[#a855f7]/25',
    iconBgLight: 'bg-[#f3e8ff]',
    iconBgDark: 'dark:bg-[#581c87]/40',
    iconColorLight: 'text-[#9333ea]',
    iconColorDark: 'dark:text-[#d8b4fe]',
    badgeBgLight: 'bg-slate-100',
    badgeBgDark: 'dark:bg-slate-800',
    badgeTextLight: 'text-slate-500',
    badgeTextDark: 'dark:text-slate-400',
  },
  {
    bgLight: 'bg-[#fff7ed]',
    bgDark: 'dark:bg-[#201309]',
    borderLight: 'border-[#fed7aa]',
    borderDark: 'dark:border-[#f97316]/25',
    iconBgLight: 'bg-[#ffedd5]',
    iconBgDark: 'dark:bg-[#7c2d12]/40',
    iconColorLight: 'text-[#ea580c]',
    iconColorDark: 'dark:text-[#fdba74]',
    badgeBgLight: 'bg-slate-100',
    badgeBgDark: 'dark:bg-slate-800',
    badgeTextLight: 'text-slate-500',
    badgeTextDark: 'dark:text-slate-400',
  },
];

export const RoadmapPage: React.FC = () => {
  const { setActiveTab, setSelectedCourseId } = useNavigation();
  const { data, reload } = useLearner();
  const [saveError, setSaveError] = useState('');
  const [activeTrack, setActiveTrack] = useState<'core' | 'full'>('full');
  const [selectedMilestone, setSelectedMilestone] = useState<MilestoneItem | null>(null);
  const [selectedBriefing, setSelectedBriefing] = useState<BriefingItem | null>(null);
  const { appliedBriefingItems, applyBriefing } = useCapability();

  useEscapeKey(() => {
    if (selectedMilestone) setSelectedMilestone(null);
    if (selectedBriefing) setSelectedBriefing(null);
  }, Boolean(selectedMilestone || selectedBriefing));

  // Dynamically sort and build milestones from the student's actual curriculum practice exercises
  const practiceList = (data?.practice ?? []).slice();
  const sortedPractice = practiceList.sort((a, b) => {
    const gapA = data?.dimensions.find((d) => d.id === a.dimension)?.gap ?? 0;
    const gapB = data?.dimensions.find((d) => d.id === b.dimension)?.gap ?? 0;
    return gapB - gapA;
  });

  const displayedPractice = activeTrack === 'core'
    ? sortedPractice.slice(0, 8)
    : sortedPractice;

  const rawMilestones: MilestoneItem[] = displayedPractice.map((p, i) => {
    const dimCode = p.dimension ? p.dimension.toLowerCase().slice(0, 3) : 'ai';
    const info = DIM_METADATA[dimCode] || { label: p.dimension || 'Core Skill', icon: 'layers' };
    const palette = PALETTES[i % PALETTES.length];
    const aiRec = data?.aiGuidance?.content.recommendations?.find((r) => r.exerciseId === p.id);

    return {
      id: p.id,
      title: p.title,
      subtitle: aiRec?.reason || p.description,
      topics: p.rubric && p.rubric.length > 0 ? p.rubric : ['Design Architecture', 'Satisfy Rubric Invariants', 'Verify Benchmark'],
      dimension: `${info.label} (${(p.dimension || 'AI').toUpperCase()})`,
      dimensionCode: dimCode,
      timeEstimate: `${p.estimated_minutes || 45} mins`,
      icon: info.icon,
      status: 'upcoming' as const,
      progress: 0,
      isUnlocked: false,
      accent: palette,
    };
  });

  // Calculate unlock and progress gates sequentially based on DB state & submissions
  let previousDone = true;
  for (let i = 0; i < rawMilestones.length; i++) {
    const m = rawMilestones[i];
    const dimReading = data?.dimensions.find((d) => d.id.toLowerCase() === m.dimensionCode);
    const dimScore = roundTo(dimReading?.score ?? dimReading?.provisional ?? 0, 3);

    const isDbDone = data?.roadmapProgress?.some((r) => r.exercise_id === m.id && r.status === 'done');
    const isSubmissionReviewed = data?.practiceSubmissions?.some((s) => s.exercise_id === m.id && s.status === 'reviewed');
    const isDone = Boolean(isDbDone || isSubmissionReviewed);

    const isDbInProgress = data?.roadmapProgress?.some((r) => r.exercise_id === m.id && r.status === 'in_progress');
    const isSubmitted = data?.practiceSubmissions?.some((s) => s.exercise_id === m.id);

    if (isDone) {
      m.status = 'completed';
      m.progress = 100;
      m.isUnlocked = true;
      previousDone = true;
    } else if (isDbInProgress || isSubmitted || i === 0 || previousDone || dimScore >= 35) {
      m.status = 'in-progress';
      m.progress = isSubmitted ? 75 : (dimScore > 0 ? Math.min(Math.max(Math.round(dimScore), 30), 85) : 40);
      m.isUnlocked = true;
      previousDone = false;
    } else {
      m.status = 'upcoming';
      m.progress = 0;
      m.isUnlocked = false;
      const prior = rawMilestones[i - 1];
      m.unlockPrerequisite = {
        priorTitle: prior ? prior.title : 'Previous Unit',
        requiredScore: 40,
        currentScore: dimScore,
        actionDescription: `Complete the preceding unit "${prior ? prior.title : 'Prerequisite'}" or reach at least 40 competency points in ${m.dimension}.`,
      };
      previousDone = false;
    }
  }

  const milestones = rawMilestones;
  const totalMilestones = milestones.length;
  const completedCount = milestones.filter((m) => m.status === 'completed').length;
  const inProgressCount = milestones.filter((m) => m.status === 'in-progress').length;
  const remainingCount = totalMilestones - completedCount;
  const overallPercentage = totalMilestones ? Math.round((completedCount / totalMilestones) * 100) : 0;

  // Next unit for the Hero Action Banner
  const nextUnit = milestones.find((m) => m.status !== 'completed') || milestones[0];

  const handleToggleStatus = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSaveError('');
    const curStatus = milestones.find((m) => m.id === id)?.status;
    const nextStatus = curStatus === 'completed' ? 'in_progress' : 'done';
    try {
      await api(`/roadmap/${id}`, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus }),
      });
      await reload();
    } catch (err) {
      setSaveError((err as Error).message);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8 max-w-7xl mx-auto w-full animate-tab-fade">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs font-sans text-on-surface-variant font-medium">
        <button
          onClick={() => setActiveTab('dashboard')}
          className="hover:text-primary transition-colors cursor-pointer"
        >
          Dashboard
        </button>
        <span className="material-symbols-outlined text-[14px]">chevron_right</span>
        <span className="text-on-surface font-semibold">Roadmap</span>
      </div>

      {/* Top Header Row: Title & Overall Progress Card */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-2">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-on-surface tracking-tight">
              Curriculum Roadmap
            </h1>
            <span className="text-2xl select-none" role="img" aria-label="sparkles">
              ✨
            </span>
          </div>
          <p className="font-sans text-sm sm:text-base text-on-surface-variant max-w-xl">
            {saveError || `Dynamic learning milestones mapped for your career target: ${data?.profile?.career_goal || 'Engineering Professional'}`}
          </p>

          {/* Track Filter Pills */}
          <div className="flex items-center gap-2 mt-2">
            <button
              onClick={() => setActiveTrack('full')}
              className={`px-3.5 py-1 rounded-full text-xs font-sans transition-all cursor-pointer ${
                activeTrack === 'full'
                  ? 'bg-primary text-white font-semibold shadow-sm'
                  : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Full Curriculum ({practiceList.length} Units)
            </button>
            <button
              onClick={() => setActiveTrack('core')}
              className={`px-3.5 py-1 rounded-full text-xs font-sans transition-all cursor-pointer ${
                activeTrack === 'core'
                  ? 'bg-primary text-white font-semibold shadow-sm'
                  : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Core Priority Track (8 Priority Units)
            </button>
          </div>
        </div>

        {/* Right Side: Overall Progress Bento Card */}
        <div className="p-4 sm:p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#111114] border border-outline-variant/30 shadow-md flex items-center gap-4 self-start md:self-auto min-w-[280px]">
          {/* Radial Donut Progress Ring */}
          <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r="26"
                className="stroke-surface-container-highest dark:stroke-slate-800 fill-none"
                strokeWidth="6"
              />
              <circle
                cx="32"
                cy="32"
                r="26"
                className="stroke-[#9333ea] fill-none transition-all duration-700 ease-out"
                strokeWidth="6"
                strokeDasharray="163.36"
                strokeDashoffset={163.36 - (163.36 * overallPercentage) / 100}
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute font-mono text-xs sm:text-sm font-bold text-on-surface">
              {overallPercentage}%
            </span>
          </div>

          <div className="flex flex-col">
            <h3 className="font-headline-sm font-bold text-on-surface leading-snug">
              Curriculum Units Progress
            </h3>
            <p className="font-sans text-xs text-on-surface-variant mt-0.5">
              {completedCount} of {totalMilestones} units verified
              {appliedBriefingItems.length > 0 && ` • +${appliedBriefingItems.length} applied electives`}
            </p>
          </div>
        </div>
      </header>

      {/* ACTION HERO BANNER: NEXT RECOMMENDED STEP */}
      {nextUnit && (
        <section className="relative overflow-hidden p-6 sm:p-7 rounded-[2.5rem] bg-gradient-to-r from-purple-900/15 via-indigo-900/10 to-purple-800/10 dark:from-purple-950/40 dark:via-indigo-950/30 dark:to-purple-900/20 border-2 border-purple-500/30 dark:border-purple-500/40 shadow-xl backdrop-blur-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-start gap-4 max-w-2xl">
            <div className="w-13 h-13 rounded-2xl bg-purple-600/20 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0 border border-purple-500/30">
              <span className="material-symbols-outlined text-[28px]">{nextUnit.icon}</span>
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-0.5 rounded-full bg-purple-600 text-white font-mono text-[10px] font-bold uppercase tracking-wider">
                  Next Recommended Action
                </span>
                <span className="text-xs font-mono text-purple-700 dark:text-purple-300 font-semibold">
                  {nextUnit.dimension}
                </span>
                <span className="text-xs font-mono text-on-surface-variant">
                  • Est. {nextUnit.timeEstimate}
                </span>
              </div>
              <h2 className="font-headline-sm text-xl sm:text-2xl font-bold text-on-surface">
                {nextUnit.title}
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                {nextUnit.subtitle}
              </p>
              <div className="flex items-center gap-2 pt-1 text-xs text-primary font-medium">
                <span className="material-symbols-outlined text-[16px]">check_circle</span>
                <span>
                  Complete this practice lab or submit a CELTM Write solution to increment your verified Curriculum Units ({completedCount}/{totalMilestones}).
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap md:flex-col gap-2.5 w-full md:w-auto shrink-0">
            <button
              onClick={() => {
                setSelectedCourseId(nextUnit.id);
                setActiveTab('practice');
              }}
              className="flex-1 md:flex-none px-6 py-3 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs sm:text-sm shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">rocket_launch</span>
              <span>Open Practice Lab</span>
            </button>
            <button
              onClick={() => {
                setSelectedCourseId(nextUnit.id);
                setActiveTab('practice');
              }}
              className="flex-1 md:flex-none px-5 py-2.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-semibold border border-outline-variant/30 transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[16px]">edit_note</span>
              <span>Draft in CELTM Write</span>
            </button>
            <button
              onClick={(e) => handleToggleStatus(nextUnit.id, e)}
              className="flex-1 md:flex-none px-4 py-2 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold border border-emerald-500/30 transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">check</span>
              <span>{nextUnit.status === 'completed' ? 'Mark In Progress' : 'Mark Unit Complete'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Main Roadmap Journey Section */}
      <section className="relative w-full py-4 sm:py-8">
        {/* DESKTOP ALTERNATING SERPENTINE ROAD (>= lg) */}
        <div className="hidden lg:block relative max-w-5xl mx-auto">
          {/* Start Flag Marker at Top Center */}
          <div className="relative z-30 flex justify-center mb-6">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-100 dark:bg-[#201035] border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 font-sans font-semibold text-xs shadow-md">
              <span className="material-symbols-outlined text-[16px] text-purple-600 dark:text-purple-400">flag</span>
              <span>Start of Curriculum Journey</span>
            </div>
          </div>

          {/* Central Serpentine SVG Road Background */}
          <div className="absolute top-14 bottom-12 left-0 right-0 pointer-events-none flex justify-center z-0">
            <svg
              className="h-full w-32 overflow-visible"
              viewBox="0 0 128 1000"
              preserveAspectRatio="none"
              fill="none"
            >
              <path
                d="M 64 18 
                   C 64 50, 46 60, 46 95 
                   C 46 170, 82 190, 82 265 
                   C 82 340, 46 360, 46 435 
                   C 46 510, 82 530, 82 605 
                   C 82 680, 46 700, 46 775 
                   C 46 850, 82 870, 82 945 
                   C 82 975, 64 985, 64 1000"
                className="stroke-[#ede9fe] dark:stroke-[#2e1065]"
                strokeWidth="36"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 64 18 
                   C 64 50, 46 60, 46 95 
                   C 46 170, 82 190, 82 265 
                   C 82 340, 46 360, 46 435 
                   C 46 510, 82 530, 82 605 
                   C 82 680, 46 700, 46 775 
                   C 46 850, 82 870, 82 945 
                   C 82 975, 64 985, 64 1000"
                className="stroke-[#f8f7ff] dark:stroke-[#180e2b]"
                strokeWidth="28"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 64 18 
                   C 64 50, 46 60, 46 95 
                   C 46 170, 82 190, 82 265 
                   C 82 340, 46 360, 46 435 
                   C 46 510, 82 530, 82 605 
                   C 82 680, 46 700, 46 775 
                   C 46 850, 82 870, 82 945 
                   C 82 975, 64 985, 64 1000"
                className="stroke-white dark:stroke-purple-400/80"
                strokeWidth="2.5"
                strokeDasharray="6 6"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Milestone Items Grid with alternating cards and road nodes */}
          <div className="relative z-10 space-y-6 py-2">
            {milestones.map((milestone, idx) => {
              const isLeft = idx % 2 === 0;

              return (
                <div
                  key={milestone.id}
                  className="grid grid-cols-[1fr_128px_1fr] items-center gap-4 relative"
                >
                  {/* Left Column */}
                  <div className="flex justify-end">
                    {isLeft ? (
                      <MilestoneCard
                        milestone={milestone}
                        isLeft={true}
                        onSelect={() => setSelectedMilestone(milestone)}
                        onToggle={(e) => handleToggleStatus(milestone.id, e)}
                        onOpenLab={() => {
                          setSelectedCourseId(milestone.id);
                          setActiveTab('practice');
                        }}
                      />
                    ) : (
                      <div className="w-full max-w-sm" />
                    )}
                  </div>

                  {/* Center Column: Node on Road + Connector */}
                  <div className="relative flex items-center justify-center h-20 w-32">
                    <div
                      className={`absolute top-1/2 -translate-y-1/2 h-[2px] transition-all duration-300 ${
                        milestone.status === 'completed'
                          ? 'bg-emerald-500'
                          : milestone.status === 'in-progress'
                          ? 'bg-purple-600'
                          : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                      style={{
                        left: isLeft ? '-16px' : 'calc(50% + 18px)',
                        width: isLeft ? 'calc(50% - 2px)' : 'calc(50% - 2px)',
                      }}
                    />

                    {/* Road Checkpoint Circle */}
                    <div
                      className="relative z-20 transition-transform duration-300"
                      style={{
                        transform: isLeft ? 'translateX(-18px)' : 'translateX(18px)',
                      }}
                    >
                      {milestone.status === 'completed' ? (
                        <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md ring-4 ring-white dark:ring-[#0a0a0a]">
                          <span className="material-symbols-outlined text-[16px] font-bold">check</span>
                        </div>
                      ) : milestone.status === 'in-progress' ? (
                        <div className="relative flex items-center justify-center">
                          <span className="absolute w-9 h-9 rounded-full bg-purple-500/30 dark:bg-purple-500/20 animate-ping" />
                          <div className="w-7 h-7 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white flex items-center justify-center shadow-lg ring-4 ring-purple-200 dark:ring-purple-900/60">
                            <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
                          </div>
                        </div>
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-white dark:bg-[#121214] border-4 border-slate-300 dark:border-slate-700 flex items-center justify-center shadow-sm" />
                      )}
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="flex justify-start">
                    {!isLeft ? (
                      <MilestoneCard
                        milestone={milestone}
                        isLeft={false}
                        onSelect={() => setSelectedMilestone(milestone)}
                        onToggle={(e) => handleToggleStatus(milestone.id, e)}
                        onOpenLab={() => {
                          setSelectedCourseId(milestone.id);
                          setActiveTab('practice');
                        }}
                      />
                    ) : (
                      <div className="w-full max-w-sm" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Finish Flag Marker at Bottom Center */}
          <div className="relative z-20 flex justify-center mt-10">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-100 dark:bg-[#201035] border border-purple-200 dark:border-purple-800/60 text-purple-700 dark:text-purple-300 font-sans font-semibold text-xs shadow-md">
              <span className="material-symbols-outlined text-[18px] text-purple-600 dark:text-purple-400">sports_score</span>
              <span>Capstone Competency Milestone</span>
            </div>
          </div>
        </div>

        {/* MOBILE / TABLET TIMELINE (< lg) */}
        <div className="block lg:hidden relative pl-6 border-l-4 border-purple-200 dark:border-purple-900/50 space-y-6 ml-4">
          {milestones.map((milestone) => (
            <div key={milestone.id} className="relative">
              <div className="absolute -left-[35px] top-5 z-20">
                {milestone.status === 'completed' ? (
                  <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-sm">
                    <span className="material-symbols-outlined text-[14px]">check</span>
                  </div>
                ) : milestone.status === 'in-progress' ? (
                  <div className="w-6 h-6 rounded-full bg-purple-600 ring-2 ring-purple-300 text-white flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-white" />
                  </div>
                ) : (
                  <div className="w-6 h-6 rounded-full bg-white dark:bg-[#121214] border-2 border-slate-300 dark:border-slate-700" />
                )}
              </div>

              <MilestoneCard
                milestone={milestone}
                isLeft={false}
                onSelect={() => setSelectedMilestone(milestone)}
                onToggle={(e) => handleToggleStatus(milestone.id, e)}
                onOpenLab={() => {
                  setSelectedCourseId(milestone.id);
                  setActiveTab('practice');
                }}
              />
            </div>
          ))}
        </div>
      </section>

      {/* SECTION: APPLIED INDUSTRY BRIEFINGS & CURRICULUM EXTENSIONS */}
      <section className="p-6 sm:p-8 rounded-[2rem] bg-surface-container-lowest dark:bg-[#111114] border border-outline-variant/30 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant/20">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-600 dark:bg-purple-400" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                Curriculum Extensions
              </span>
            </div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-on-surface">
              Applied Industry Pulse & Faculty Briefings
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant">
              Trending standards and faculty briefings applied from Weekly Briefings into your personal learning roadmap.
            </p>
          </div>

          <button
            onClick={() => setActiveTab('weekly-briefing')}
            className="px-4 py-2 rounded-full bg-purple-600/10 hover:bg-purple-600/20 text-purple-700 dark:text-purple-300 font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 self-start sm:self-auto shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Browse More Briefings</span>
          </button>
        </div>

        {appliedBriefingItems.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-outline-variant/30 bg-surface-container-low/30 text-center flex flex-col items-center justify-center gap-3">
            <span className="material-symbols-outlined text-4xl text-on-surface-variant/40">
              playlist_add
            </span>
            <div className="max-w-md">
              <h4 className="font-headline font-bold text-sm text-on-surface">
                No Briefings Applied to Roadmap Yet
              </h4>
              <p className="text-xs text-on-surface-variant mt-1">
                Explore Weekly Briefings to attach emerging frameworks, research papers, and class notes directly into your curriculum roadmap.
              </p>
            </div>
            <button
              onClick={() => setActiveTab('weekly-briefing')}
              className="mt-1 px-5 py-2 rounded-full bg-primary text-white font-bold text-xs shadow-xs hover:bg-primary/90 transition-all cursor-pointer"
            >
              Explore Weekly Briefings →
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {appliedBriefingItems.map((item) => {
              const dim = getDimension(item.dim);
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedBriefing(item)}
                  className="p-5 rounded-2xl bg-surface-container-low/50 dark:bg-[#16161b] border border-outline-variant/30 hover:border-purple-500/50 transition-all cursor-pointer shadow-xs flex flex-col justify-between gap-4 group"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-500/10 text-purple-700 dark:text-purple-300">
                        {dim.s} · {dim.n}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                        <span className="material-symbols-outlined text-[13px]">check_circle</span>
                        <span>In Roadmap</span>
                      </span>
                    </div>

                    <h3 className="font-headline font-bold text-sm sm:text-base text-on-surface group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors line-clamp-2">
                      {item.title}
                    </h3>

                    <p className="text-xs text-on-surface-variant line-clamp-3 leading-relaxed">
                      {item.sum}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-outline-variant/15 flex items-center justify-between gap-2 text-xs">
                    <span className="text-[11px] font-mono text-on-surface-variant truncate max-w-[150px]">
                      {item.src}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        applyBriefing(item.id);
                      }}
                      className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Summary Metrics Row */}
      <footer className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
        <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#111114] border border-outline-variant/30 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-purple-100 dark:bg-purple-950/50 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">track_changes</span>
          </div>
          <div className="flex flex-col">
            <span className="font-mono text-2xl font-bold text-on-surface">
              {totalMilestones}
            </span>
            <span className="font-sans text-xs text-on-surface-variant font-medium">
              Curriculum Units
            </span>
          </div>
        </div>

        <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#111114] border border-outline-variant/30 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">check_circle</span>
          </div>
          <div className="flex flex-col">
            <span className="font-mono text-2xl font-bold text-on-surface">
              {completedCount}
            </span>
            <span className="font-sans text-xs text-on-surface-variant font-medium">
              Verified Units
            </span>
          </div>
        </div>

        <div className="p-5 rounded-[2rem] bg-surface-container-lowest dark:bg-[#111114] border border-outline-variant/30 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-indigo-100 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">schedule</span>
          </div>
          <div className="flex flex-col">
            <span className="font-mono text-2xl font-bold text-on-surface">
              {remainingCount}
            </span>
            <span className="font-sans text-xs text-on-surface-variant font-medium">
              Remaining Units
            </span>
          </div>
        </div>
      </footer>

      {/* Detail Slide-out / Modal when clicking a Milestone */}
      <ModalPortal isOpen={!!selectedMilestone} onClose={() => setSelectedMilestone(null)}>
        {selectedMilestone && (
          <div className="w-full max-w-lg rounded-[2.5rem] bg-surface dark:bg-[#161619] border border-outline-variant/30 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-tab-fade">
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 pr-5 sm:pr-7">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center ${selectedMilestone.accent.iconBgLight} ${selectedMilestone.accent.iconBgDark} ${selectedMilestone.accent.iconColorLight} ${selectedMilestone.accent.iconColorDark}`}
                  >
                    <span className="material-symbols-outlined text-[24px]">
                      {selectedMilestone.icon}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-headline-md font-bold text-on-surface">
                      {selectedMilestone.title}
                    </h3>
                    <p className="font-sans text-xs text-on-surface-variant">
                      {selectedMilestone.subtitle}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedMilestone(null)}
                  className="w-8 h-8 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant flex items-center justify-center cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="flex items-center gap-3 py-2 border-y border-outline-variant/20 text-xs font-mono">
                <span className="text-on-surface-variant">
                  Dimension: <strong className="text-on-surface">{selectedMilestone.dimension}</strong>
                </span>
                <span>•</span>
                <span className="text-on-surface-variant">
                  Estimated Time: <strong className="text-on-surface">{selectedMilestone.timeEstimate}</strong>
                </span>
              </div>

              {/* Status Indicator */}
              {selectedMilestone.status === 'completed' ? (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-emerald-500 text-[22px]">verified</span>
                    <div>
                      <h4 className="font-headline font-bold text-sm text-on-surface">Curriculum Unit Verified</h4>
                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">100% Progress · All Criteria Fulfilled</span>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-bold font-mono uppercase">
                    Verified
                  </span>
                </div>
              ) : selectedMilestone.status === 'in-progress' ? (
                <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-primary text-[22px]">auto_awesome</span>
                    <div>
                      <h4 className="font-headline font-bold text-sm text-on-surface">In Progress</h4>
                      <span className="text-xs text-primary font-medium">{selectedMilestone.progress}% Progress · Fulfill Invariants Below</span>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-primary text-white text-[11px] font-bold font-mono uppercase">
                    Active
                  </span>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-amber-500 text-[20px]">lock</span>
                    <h4 className="font-headline font-bold text-sm text-on-surface">
                      Prerequisite Milestone Required
                    </h4>
                  </div>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    {selectedMilestone.unlockPrerequisite?.actionDescription ||
                      'Complete preceding curriculum units or demonstrate passing capability benchmarks.'}
                  </p>
                </div>
              )}

              {/* Real Invariants / Rubric Items */}
              <div className="flex flex-col gap-2">
                <span className="font-label-caps text-[11px] text-on-surface-variant uppercase font-bold">
                  Rubric Invariants & Evaluation Criteria ({selectedMilestone.topics.length})
                </span>
                <ul className="space-y-2">
                  {selectedMilestone.topics.map((topic, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 p-2.5 rounded-xl bg-surface-container-low dark:bg-white/5 font-sans text-xs text-on-surface"
                    >
                      <span className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5">
                        check_circle
                      </span>
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Buttons in Modal */}
              <div className="flex flex-col gap-2.5 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setSelectedCourseId(selectedMilestone.id);
                      setSelectedMilestone(null);
                      setActiveTab('practice');
                    }}
                    className="flex-1 py-3 px-4 rounded-full bg-primary hover:bg-primary-dim text-white font-sans font-bold text-xs transition-all text-center cursor-pointer shadow-md flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[18px]">rocket_launch</span>
                    <span>Launch Practice Lab</span>
                  </button>
                  <button
                    onClick={() => {
                      setSelectedCourseId(selectedMilestone.id);
                      setSelectedMilestone(null);
                      setActiveTab('practice');
                    }}
                    className="flex-1 py-3 px-4 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-sans font-semibold text-xs transition-all text-center cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[18px]">edit_note</span>
                    <span>Draft in CELTM Write</span>
                  </button>
                </div>
                <button
                  onClick={async (e) => {
                    await handleToggleStatus(selectedMilestone.id, e);
                    setSelectedMilestone(null);
                  }}
                  className="w-full py-2.5 px-4 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-sans font-bold text-xs border border-emerald-500/30 transition-all text-center cursor-pointer flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[16px]">check</span>
                  <span>{selectedMilestone.status === 'completed' ? 'Revert to In Progress' : 'Mark Unit as Completed (✓)'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalPortal>

      {/* Detail Modal when clicking an Applied Briefing */}
      <ModalPortal isOpen={!!selectedBriefing} onClose={() => setSelectedBriefing(null)}>
        {selectedBriefing && (
          <div className="w-full max-w-lg rounded-[2.5rem] bg-surface dark:bg-[#161619] border border-outline-variant/30 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-tab-fade">
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-5 pr-5 sm:pr-7">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-purple-100 dark:bg-purple-950/50 text-purple-600 dark:text-purple-300">
                    <span className="material-symbols-outlined text-[24px]">newspaper</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                      Curriculum Elective
                    </span>
                    <h3 className="font-headline font-bold text-lg text-on-surface">
                      {selectedBriefing.title}
                    </h3>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedBriefing(null)}
                  className="w-8 h-8 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant flex items-center justify-center cursor-pointer transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="flex items-center gap-3 py-2 border-y border-outline-variant/20 text-xs font-mono">
                <span className="text-on-surface-variant">
                  Dimension:{' '}
                  <strong className="text-on-surface">
                    {getDimension(selectedBriefing.dim).n} ({getDimension(selectedBriefing.dim).s})
                  </strong>
                </span>
                <span>•</span>
                <span className="text-on-surface-variant">
                  Source: <strong className="text-on-surface">{selectedBriefing.src}</strong>
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-surface-container-low text-xs leading-relaxed text-on-surface space-y-2">
                <h4 className="font-headline font-bold text-sm text-on-surface">
                  Briefing Overview & Takeaways
                </h4>
                <p className="text-on-surface-variant text-xs leading-relaxed">
                  {selectedBriefing.sum}
                </p>
                {selectedBriefing.why && (
                  <p className="text-xs text-primary italic pt-1">
                    Context: {selectedBriefing.why}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  onClick={() => {
                    applyBriefing(selectedBriefing.id);
                    setSelectedBriefing(null);
                  }}
                  className="py-2.5 px-4 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-sans font-semibold text-xs transition-all cursor-pointer"
                >
                  Remove from Roadmap
                </button>
                <button
                  onClick={() => setSelectedBriefing(null)}
                  className="flex-1 py-2.5 px-4 rounded-full bg-primary hover:bg-primary-dim text-white font-sans font-semibold text-xs transition-all text-center cursor-pointer shadow-md"
                >
                  Keep in Roadmap
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalPortal>
    </div>
  );
};

/* Reusable Milestone Card */
interface MilestoneCardProps {
  milestone: MilestoneItem;
  isLeft: boolean;
  onSelect: () => void;
  onToggle: (e: React.MouseEvent) => void;
  onOpenLab: () => void;
}

const MilestoneCard: React.FC<MilestoneCardProps> = ({
  milestone,
  onSelect,
  onToggle,
  onOpenLab,
}) => {
  return (
    <div
      onClick={onSelect}
      className={`w-full max-w-sm p-5 sm:p-6 rounded-[2rem] border transition-all duration-300 cursor-pointer shadow-sm hover:shadow-md hover:-translate-y-1 ${milestone.accent.bgLight} ${milestone.accent.bgDark} ${milestone.accent.borderLight} ${milestone.accent.borderDark} flex flex-col gap-3.5`}
    >
      {/* Top Header with Icon, Title, and Subtitle */}
      <div className="flex items-start gap-3.5">
        <div
          className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${milestone.accent.iconBgLight} ${milestone.accent.iconBgDark} ${milestone.accent.iconColorLight} ${milestone.accent.iconColorDark}`}
        >
          <span className="material-symbols-outlined text-[22px]">
            {milestone.icon}
          </span>
        </div>
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-on-surface-variant">
              {milestone.dimension}
            </span>
          </div>
          <h3 className="font-headline-sm font-bold text-on-surface truncate">
            {milestone.title}
          </h3>
          <p className="font-sans text-xs text-on-surface-variant leading-relaxed line-clamp-1 mt-0.5">
            {milestone.subtitle}
          </p>
        </div>
      </div>

      {/* Rubric Invariants Count Badge */}
      <div className="flex items-center justify-between text-xs text-on-surface-variant bg-surface-container/40 dark:bg-white/5 px-3 py-1.5 rounded-xl font-mono">
        <span>{milestone.topics.length} Rubric Invariants</span>
        <span>{milestone.timeEstimate}</span>
      </div>

      {/* Bottom Actions Row: Status Pill & Quick Lab CTA */}
      <div className="flex items-center justify-between pt-1 gap-2">
        <button
          onClick={onToggle}
          title="Click to toggle status"
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-sans font-semibold border transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
            milestone.status === 'completed'
              ? 'bg-[#dcfce7] dark:bg-[#052e16]/60 text-[#16a34a] dark:text-[#4ade80] border-[#bbf7d0] dark:border-[#16a34a]/30'
              : milestone.status === 'in-progress'
              ? 'bg-[#f3e8ff] dark:bg-[#3b0764]/60 text-[#7c3aed] dark:text-[#d8b4fe] border-[#e9d5ff] dark:border-[#7c3aed]/30'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
          }`}
        >
          {milestone.status === 'completed' ? (
            <>
              <span className="material-symbols-outlined text-[14px]">check</span>
              <span>Verified</span>
            </>
          ) : milestone.status === 'in-progress' ? (
            <>
              <span className="material-symbols-outlined text-[14px] animate-spin">
                progress_activity
              </span>
              <span>In Progress • {milestone.progress}%</span>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-[14px]">lock</span>
              <span>Upcoming</span>
            </>
          )}
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpenLab();
          }}
          className="px-3 py-1 rounded-full bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px]">rocket_launch</span>
          <span>Open Lab</span>
        </button>
      </div>
    </div>
  );
};
