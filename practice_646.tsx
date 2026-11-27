import React, { useState } from 'react';
import { PRACTICE_CHALLENGES } from '../data/mockData';
import { PracticeChallenge } from '../types';

export const PracticePage: React.FC = () => {
  const [selectedChallenge, setSelectedChallenge] = useState<PracticeChallenge>(PRACTICE_CHALLENGES[0]);
  const [code, setCode] = useState<string>(PRACTICE_CHALLENGES[0].codeSnippet);
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [filterDifficulty, setFilterDifficulty] = useState<string>('All');

  const handleSelectChallenge = (ch: PracticeChallenge) => {
    setSelectedChallenge(ch);
    setCode(ch.codeSnippet);
    setTestOutput(null);
  };

  const handleRunTests = () => {
    setIsRunning(true);
    setTestOutput('Compiling PyTorch tensor kernels...\nValidating shape invariants...\nRunning 5 test cases...');
    setTimeout(() => {
      setIsRunning(false);
      setTestOutput(
        '✓ Test 1: Shape Match [3, 224, 224] -> PASSED (4.2ms)\n✓ Test 2: Edge Threshold Gradient -> PASSED (5.1ms)\n✓ Test 3: Zero-padded Boundary Check -> PASSED (3.8ms)\n✓ Test 4: GPU CUDA Memory Alloc -> PASSED (12.4ms)\n✓ Test 5: Float32 Precision Check -> PASSED (1.9ms)\n\nAll 5 test cases passed! +50 XP awarded to your streak.'
      );
    }, 900);
  };

  const filteredChallenges = PRACTICE_CHALLENGES.filter((ch) => {
    if (filterDifficulty === 'All') return true;
    return ch.difficulty === filterDifficulty;
  });

  return (
    <div className="flex flex-col w-full pb-16 animate-fadeIn max-w-[1440px] mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-space-xl">
        <div>
          <div className="flex items-center gap-space-xs mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            <span className="font-label-caps text-label-caps uppercase tracking-wider text-primary font-bold">
              Active Drill Ground
            </span>
          </div>
          <h1 className="font-display-hero text-headline-xl lg:text-display-hero text-on-surface tracking-tight font-bold">
            Practice
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Algorithmic mastery through active coding drills and unit-tested recall.
          </p>
        </div>

        {/* Velocity Pill & Filter */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-secondary-fixed text-on-secondary-fixed px-3 py-1.5 rounded-full font-mono text-xs font-bold">
            <span className="material-symbols-outlined text-[16px]">bolt</span>
            <span>2.4x Velocity</span>
          </div>
          <div className="flex items-center gap-1 p-1 bg-surface-container-high rounded-full border border-outline-variant/30">
            {['All', 'Medium', 'Hard'].map((diff) => (
              <button
                key={diff}
                onClick={() => setFilterDifficulty(diff)}
                className={`px-3 py-1 rounded-full text-xs font-mono font-bold transition-all ${
                  filterDifficulty === diff
                    ? 'bg-on-surface text-surface'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {diff}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Interactive Terminal & Code Studio (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {/* Active Challenge Card */}
          <div className="rounded-3xl bg-surface-container-lowest border border-outline-variant/30 p-6 sm:p-8 flex flex-col gap-6 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-primary/20 text-primary text-xs font-mono font-bold uppercase">
                  {selectedChallenge.topic}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    selectedChallenge.difficulty === 'Hard'
                      ? 'bg-tertiary/20 text-tertiary'
                      : 'bg-secondary/20 text-secondary'
                  }`}
                >
                  {selectedChallenge.difficulty}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-on-surface-variant">
                <span>⏱ {selectedChallenge.duration}</span>
                <span className="font-bold text-secondary">+{selectedChallenge.xp} XP</span>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <h2 className="font-headline-lg text-xl sm:text-2xl font-bold text-on-surface">
                {selectedChallenge.title}
              </h2>
              <p className="text-sm text-on-surface-variant leading-relaxed">
                {selectedChallenge.description}
              </p>
            </div>

            {/* Code Editor Window */}
            <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant/40 overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-4 py-2.5 bg-surface-container-high/60 border-b border-outline-variant/30 text-xs font-mono text-on-surface-variant">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-green-400" />
                  <span className="ml-2 font-semibold">solution.py</span>
                </div>
                <span>Python 3.11 · PyTorch 2.4</span>
              </div>

              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                rows={10}
                className="w-full p-4 bg-[#0a0e18] text-[#d2bbff] font-mono text-xs leading-relaxed focus:outline-none resize-none selection:bg-primary-container"
                spellCheck={false}
              />

              {/* Terminal Footer Actions */}
              <div className="flex items-center justify-between p-3 bg-surface-container-low border-t border-outline-variant/30">
                <span className="text-xs text-on-surface-variant font-mono">
                  {selectedChallenge.testCasesCount} automated test assertions
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCode(selectedChallenge.codeSnippet)}
                    className="px-3 py-1.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-xs font-semibold text-on-surface transition-all"
                  >
                    Reset
                  </button>
                  <button
                    onClick={handleRunTests}
                    disabled={isRunning}
                    className="px-5 py-1.5 rounded-full bg-primary-container text-on-primary-container font-semibold text-xs shadow-md shadow-primary-container/30 hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {isRunning ? 'sync' : 'play_arrow'}
                    </span>
                    <span>{isRunning ? 'Running...' : 'Run Test Cases'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Test Execution Output Console */}
            {testOutput && (
              <div className="p-4 rounded-2xl bg-[#060911] border border-outline-variant/40 font-mono text-xs text-emerald-400 whitespace-pre-line leading-relaxed animate-fadeIn">
                {testOutput}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Challenge Drills Queue (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="flex items-center justify-between px-1">
            <span className="font-headline-sm text-lg font-bold text-on-surface">
              Drill Queue
            </span>
            <span className="text-xs text-on-surface-variant">
              {filteredChallenges.length} challenges ready
            </span>
          </div>

          <div className="flex flex-col gap-3">
            {filteredChallenges.map((challenge) => {
              const isCurrent = challenge.id === selectedChallenge.id;
              return (
                <div
                  key={challenge.id}
                  onClick={() => handleSelectChallenge(challenge)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col gap-2 ${
                    isCurrent
                      ? 'bg-primary-container/15 border-primary/40 shadow-sm'
                      : 'bg-surface-container-lowest border-outline-variant/30 hover:bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-primary font-bold">
                      {challenge.topic}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-secondary">
                        +{challenge.xp} XP
                      </span>
                      {challenge.solved && (
                        <span className="material-symbols-outlined text-secondary text-[16px]">
                          check_circle
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="font-semibold text-sm text-on-surface line-clamp-1">
                    {challenge.title}
                  </h3>

                  <div className="flex items-center justify-between text-xs text-on-surface-variant pt-1 border-t border-outline-variant/20">
                    <span>⏱ {challenge.duration}</span>
                    <span className="font-mono text-[11px] font-semibold">
                      {challenge.difficulty}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
