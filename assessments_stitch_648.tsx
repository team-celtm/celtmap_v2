import React, { useState } from 'react';
import { ASSESSMENTS_DATA } from '../data/mockData';

export const AssessmentsPage: React.FC = () => {
  const [filter, setFilter] = useState<'upcoming' | 'in-progress' | 'completed'>('upcoming');

  const filteredAssessments = ASSESSMENTS_DATA.filter((a) => a.status === filter);

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1440px] mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-space-xl">
        <div className="flex flex-col gap-space-xs">
          <div className="flex items-center gap-space-xs">
            <span className="w-2.5 h-2.5 rounded-full bg-secondary" />
            <span className="font-label-caps text-label-caps uppercase tracking-wider text-secondary font-bold">
              Academic Verification Node
            </span>
          </div>
          <h1 className="font-display-hero text-headline-xl lg:text-display-hero text-on-surface tracking-tight font-bold">
            Assessments
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
            Proctored checkpoints, comprehensive midterms, and verified capability benchmarking.
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 bg-surface-container-low p-1.5 rounded-full border border-outline-variant/30">
          <button
            onClick={() => setFilter('upcoming')}
            className={`px-4 py-2 rounded-full font-label-caps text-xs uppercase font-bold transition-all ${
              filter === 'upcoming'
                ? 'bg-on-surface text-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Upcoming (2)
          </button>
          <button
            onClick={() => setFilter('in-progress')}
            className={`px-4 py-2 rounded-full font-label-caps text-xs uppercase font-bold transition-all ${
              filter === 'in-progress'
                ? 'bg-on-surface text-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            In Progress (1)
          </button>
          <button
            onClick={() => setFilter('completed')}
            className={`px-4 py-2 rounded-full font-label-caps text-xs uppercase font-bold transition-all ${
              filter === 'completed'
                ? 'bg-on-surface text-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Completed (2)
          </button>
        </div>
      </div>

      {/* Hero Exam Feature Card (from Stitch) */}
      {filter === 'upcoming' && (
        <div className="relative rounded-3xl bg-secondary text-on-secondary p-6 sm:p-8 overflow-hidden shadow-lg mb-8 border border-outline-variant/20">
          <div className="absolute -right-16 -top-16 w-80 h-80 rounded-full bg-secondary-container/40 blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-secondary-fixed text-on-secondary-fixed font-mono text-xs uppercase tracking-wider font-bold">
                  CS-8041
                </span>
                <span className="flex items-center gap-1 font-label-caps text-xs uppercase tracking-wider text-secondary-fixed">
                  <span className="material-symbols-outlined text-[16px]">lock</span> Proctored Session
                </span>
              </div>
              <span className="px-3 py-1 rounded-full bg-surface-container-lowest/20 backdrop-blur-md text-xs font-bold uppercase tracking-wider text-white">
                Mandatory Midterm
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <h2 className="font-headline-lg text-2xl md:text-3xl font-bold tracking-tight text-white">
                Deep Learning — Unit 4 Comprehensive Assessment
              </h2>
              <p className="text-sm md:text-base text-secondary-fixed max-w-2xl leading-relaxed">
                Covers advanced convolutional topologies, parameter regularization techniques, and scaled multi-head self-attention mechanisms under controlled proctoring.
              </p>
            </div>

            {/* Metric Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-surface-container-lowest/15 p-4 rounded-2xl backdrop-blur-md">
              <div className="flex flex-col">
                <span className="text-xs uppercase text-secondary-fixed font-mono">Questions</span>
                <span className="font-headline-sm text-lg font-bold text-white">35 Items</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs uppercase text-secondary-fixed font-mono">Time Limit</span>
                <span className="font-headline-sm text-lg font-bold text-white">90 mins</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs uppercase text-secondary-fixed font-mono">Weighting</span>
                <span className="font-headline-sm text-lg font-bold text-white">30% Grade</span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs uppercase text-secondary-fixed font-mono">Window</span>
                <span className="font-headline-sm text-lg font-bold text-white">Tomorrow, 10 AM</span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => alert('Proctored browser testing environment launched for CS-8041!')}
                className="px-6 py-3 rounded-full bg-surface-container-lowest text-on-surface font-semibold text-sm shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
              >
                <span>Enter Test Lobby</span>
                <span className="material-symbols-outlined text-[18px]">verified_user</span>
              </button>
              <button
                onClick={() => alert('Downloading official review guide for CS-8041...')}
                className="px-5 py-3 rounded-full bg-surface-container-lowest/20 hover:bg-surface-container-lowest/30 text-white font-semibold text-sm transition-all"
              >
                Download Study Guide
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assessment List Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filteredAssessments.map((assessment) => (
          <div
            key={assessment.id}
            className="rounded-3xl bg-surface-container-lowest border border-outline-variant/30 p-6 flex flex-col justify-between shadow-sm hover:shadow-md transition-all gap-4"
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-surface-container-high text-on-surface font-mono text-xs font-bold">
                  {assessment.code}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold font-mono uppercase ${
                    assessment.status === 'completed'
                      ? 'bg-secondary/20 text-secondary'
                      : assessment.status === 'in-progress'
                      ? 'bg-primary/20 text-primary'
                      : 'bg-surface-container-highest text-on-surface-variant'
                  }`}
                >
                  {assessment.status}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <h3 className="font-headline-sm text-lg font-bold text-on-surface">
                  {assessment.title}
                </h3>
                <span className="text-xs text-on-surface-variant">{assessment.courseTitle}</span>
              </div>
            </div>

            {/* Score or Timing */}
            <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/20 flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-xs text-on-surface-variant">Scheduled Window</span>
                <span className="font-bold text-sm text-on-surface">{assessment.date}</span>
              </div>
              {assessment.score ? (
                <div className="flex items-center gap-2">
                  <div className="flex flex-col text-right">
                    <span className="text-xs text-on-surface-variant">Score</span>
                    <span className="font-bold text-lg text-primary">{assessment.score}%</span>
                  </div>
                  <span className="w-9 h-9 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-bold text-xs">
                    {assessment.grade}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col text-right">
                  <span className="text-xs text-on-surface-variant">Duration</span>
                  <span className="font-bold text-sm text-on-surface">{assessment.duration}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
