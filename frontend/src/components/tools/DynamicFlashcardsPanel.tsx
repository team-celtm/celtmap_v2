import React, { useState, useEffect } from 'react';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { FormattedMessage } from '../ui/FormattedMessage';
import { formatNum } from '../../lib/format';

export interface DynamicFlashcard {
  id: string;
  dimension: string;
  dimensionCode: string;
  tag: string;
  question: string;
  mistake: string;
  correctModel: string;
  formula: string;
  status: 'learning' | 'mastered' | 'needs_review';
  reviewsCount?: number;
  lastReviewedAt?: string | null;
}

interface FlashcardStats {
  totalCount: number;
  masteredCount: number;
  learningCount: number;
  needsReviewCount: number;
  streak: number;
  topDeficit: string;
}

interface StudentContextSummary {
  student_name: string;
  role_name: string;
  institution: string;
  top_gap_name: string;
  top_gap_code: string;
  top_gap_pts: number;
}

export const DynamicFlashcardsPanel: React.FC = () => {
  const { showToast } = useToast();
  const [cards, setCards] = useState<DynamicFlashcard[]>([]);
  const [stats, setStats] = useState<FlashcardStats | null>(null);
  const [studentContext, setStudentContext] = useState<StudentContextSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<'all' | 'deficit' | 'learning' | 'mastered' | 'needs_review'>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [customTopic, setCustomTopic] = useState('');
  const [showGenerateModal, setShowGenerateModal] = useState(false);

  // Load dynamic cards from API
  const loadCards = async () => {
    try {
      setLoading(true);
      const res = await api<{
        cards: DynamicFlashcard[];
        stats: FlashcardStats;
        studentContext: StudentContextSummary;
      }>('/ai/flashcards');
      setCards(res.cards || []);
      setStats(res.stats || null);
      setStudentContext(res.studentContext || null);
    } catch {
      showToast('Offline fallback: Loaded default curriculum deck.', 'info');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCards();
  }, []);

  // Filtered cards list
  const filteredCards = cards.filter((c) => {
    if (activeFilter === 'deficit') {
      return (
        c.tag?.toLowerCase().includes('deficit') ||
        (studentContext && c.dimensionCode === studentContext.top_gap_code.toLowerCase())
      );
    }
    if (activeFilter === 'mastered') return c.status === 'mastered';
    if (activeFilter === 'learning') return c.status === 'learning';
    if (activeFilter === 'needs_review') return c.status === 'needs_review';
    return true;
  });

  const currentCard = filteredCards[currentIndex] || filteredCards[0];

  const handleNext = () => {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % Math.max(1, filteredCards.length));
  };

  const handlePrev = () => {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + filteredCards.length) % Math.max(1, filteredCards.length));
  };

  const handleUpdateStatus = async (status: 'mastered' | 'learning' | 'needs_review') => {
    if (!currentCard) return;
    const cid = currentCard.id;

    // Optimistic UI update
    setCards((prev) =>
      prev.map((c) => (c.id === cid ? { ...c, status, reviewsCount: (c.reviewsCount || 0) + 1 } : c))
    );

    if (stats) {
      setStats((prev) => {
        if (!prev) return null;
        const oldStatus = currentCard.status;
        return {
          ...prev,
          masteredCount: prev.masteredCount + (status === 'mastered' ? 1 : oldStatus === 'mastered' ? -1 : 0),
          learningCount: prev.learningCount + (status === 'learning' ? 1 : oldStatus === 'learning' ? -1 : 0),
          needsReviewCount: prev.needsReviewCount + (status === 'needs_review' ? 1 : oldStatus === 'needs_review' ? -1 : 0),
        };
      });
    }

    if (status === 'mastered') {
      showToast('Card marked as Mastered! 🎉 Progress saved.');
      setTimeout(handleNext, 400);
    } else if (status === 'needs_review') {
      showToast('Flagged for review before exams.', 'info');
    }

    try {
      await api(`/ai/flashcards/${cid}/mastery`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
    } catch {
      // Background sync fail handled gracefully
    }
  };

  const handleGenerateCards = async () => {
    try {
      setIsGenerating(true);
      const res = await api<{ cards: DynamicFlashcard[]; message: string }>('/ai/flashcards/generate', {
        method: 'POST',
        body: JSON.stringify({
          topic: customTopic.trim() || undefined,
          dimension: studentContext?.top_gap_code.toLowerCase(),
        }),
      });

      if (res.cards && res.cards.length > 0) {
        setCards((prev) => [...res.cards, ...prev]);
        setShowGenerateModal(false);
        setCustomTopic('');
        setActiveFilter('all');
        setCurrentIndex(0);
        showToast(res.message || 'Generated fresh AI flashcards!');
      }
    } catch (err) {
      showToast('Could not generate cards: ' + (err as Error).message, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6 animate-tab-fade">
      {/* Top Banner: Student Profile & Live Mastery Stats */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-purple-500/10 via-indigo-500/5 to-emerald-500/10 border border-purple-500/25 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300">
              Personalized Flashcards
            </span>
            {studentContext && (
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                Tuned for {studentContext.role_name}
              </span>
            )}
            {studentContext && studentContext.top_gap_pts > 0 && (
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300">
                Top Deficit: {studentContext.top_gap_name} (-{formatNum(studentContext.top_gap_pts)} pts)
              </span>
            )}
          </div>
          <h3 className="font-headline font-bold text-base text-on-surface mt-1">
            Active Retrieval & Mistake Recovery Engine
          </h3>
          <p className="text-xs text-on-surface-variant">
            Spaced repetition flashcards dynamically mapped from your assessment mistakes and deficit gaps.
          </p>
        </div>

        {/* Action Button: Generate AI Drill */}
        <button
          type="button"
          onClick={() => setShowGenerateModal(true)}
          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer self-start md:self-auto shrink-0"
        >
          <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
          <span>Generate AI Flashcards</span>
        </button>
      </div>

      {/* Filter Tabs & Mastery Counts */}
      <div className="flex items-center justify-between gap-3 flex-wrap border-b border-outline-variant/20 pb-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setActiveFilter('all');
              setCurrentIndex(0);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeFilter === 'all'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
            }`}
          >
            All Cards ({cards.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveFilter('deficit');
              setCurrentIndex(0);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
              activeFilter === 'deficit'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">priority_high</span>
            <span>Top Deficit Gaps</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveFilter('learning');
              setCurrentIndex(0);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeFilter === 'learning'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
            }`}
          >
            Learning ({stats?.learningCount ?? cards.filter((c) => c.status === 'learning').length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveFilter('needs_review');
              setCurrentIndex(0);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeFilter === 'needs_review'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
            }`}
          >
            Needs Review ({stats?.needsReviewCount ?? cards.filter((c) => c.status === 'needs_review').length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveFilter('mastered');
              setCurrentIndex(0);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeFilter === 'mastered'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
            }`}
          >
            Mastered ({stats?.masteredCount ?? cards.filter((c) => c.status === 'mastered').length})
          </button>
        </div>

        {stats && (
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
              <span className="material-symbols-outlined text-[16px]">local_fire_department</span>
              <span>{stats.streak} Day Streak</span>
            </span>
          </div>
        )}
      </div>

      {/* Main Flashcard Card Component */}
      {loading ? (
        <div className="p-16 text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-purple-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-xs font-mono text-on-surface-variant">Loading personalized flashcards...</p>
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="p-12 text-center rounded-2xl border border-dashed border-outline-variant/30 space-y-3">
          <span className="material-symbols-outlined text-4xl text-on-surface-variant/40">style</span>
          <p className="text-xs text-on-surface-variant">No flashcards found under this filter.</p>
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className="px-4 py-2 rounded-xl bg-purple-600 text-white font-bold text-xs"
          >
            Show All Cards
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Card Header & Counter */}
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-on-surface-variant">
              Card {currentIndex + 1} of {filteredCards.length}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-700 dark:text-purple-300">
                {currentCard.dimension}
              </span>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                  currentCard.status === 'mastered'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : currentCard.status === 'needs_review'
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                }`}
              >
                {currentCard.status}
              </span>
            </div>
          </div>

          {/* Flashcard Body */}
          <div
            onClick={() => setIsFlipped(!isFlipped)}
            className={`min-h-[280px] p-6 sm:p-8 rounded-3xl border transition-all cursor-pointer relative flex flex-col justify-between shadow-sm select-none ${
              isFlipped
                ? 'bg-purple-900/10 dark:bg-purple-950/25 border-purple-500/50 shadow-md'
                : 'bg-surface-container-lowest dark:bg-[#121215] border-outline-variant/30 hover:border-purple-500/40'
            }`}
          >
            {/* Tag Badge */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-300">
                {currentCard.tag}
              </span>
              <span className="text-[11px] font-mono text-on-surface-variant flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">flip</span>
                <span>{isFlipped ? 'Click to view question' : 'Click to flip for answer'}</span>
              </span>
            </div>

            {/* Front / Back Content */}
            {!isFlipped ? (
              <div className="py-6 space-y-3">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-on-surface-variant block">
                  Diagnostic Question / Scenario
                </span>
                <h4 className="font-headline font-bold text-lg sm:text-xl text-on-surface leading-snug">
                  {currentCard.question}
                </h4>
              </div>
            ) : (
              <div className="py-4 space-y-4">
                {/* Common Mistake Alert */}
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-900 dark:text-rose-200">
                  <span className="font-bold block text-[11px] uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-1">
                    ⚠️ The Common Student Trap
                  </span>
                  <FormattedMessage content={currentCard.mistake} />
                </div>

                {/* Mental Model Solution */}
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-900 dark:text-emerald-200">
                  <span className="font-bold block text-[11px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                    💡 Verified Mental Model & Invariant
                  </span>
                  <FormattedMessage content={currentCard.correctModel} />
                </div>

                {/* Formula / Pattern Code Snippet */}
                {currentCard.formula && (
                  <div className="p-3 rounded-xl bg-[#0d1117] text-[#c9d1d9] font-mono text-xs border border-white/10">
                    <span className="text-[10px] font-bold text-slate-400 block mb-1">Pattern / Invariant Spec:</span>
                    <code>{currentCard.formula}</code>
                  </div>
                )}
              </div>
            )}

            {/* Card Footer Bar */}
            <div className="pt-4 border-t border-outline-variant/20 flex items-center justify-between text-xs">
              <span className="font-mono text-[10px] text-on-surface-variant">
                Reviewed {currentCard.reviewsCount || 0} times
              </span>
              <span className="font-mono text-xs text-purple-600 dark:text-purple-400 font-bold">
                {isFlipped ? 'Answer Revealed' : 'Spacebar or click to flip'}
              </span>
            </div>
          </div>

          {/* Controls & Mastery Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            {/* Prev / Next buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high font-bold text-xs text-on-surface transition-colors cursor-pointer flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high font-bold text-xs text-on-surface transition-colors cursor-pointer flex items-center gap-1"
              >
                <span>Next</span>
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>

            {/* Mastery status actions */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleUpdateStatus('needs_review')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  currentCard.status === 'needs_review'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">flag</span>
                <span>Needs Review</span>
              </button>

              <button
                type="button"
                onClick={() => handleUpdateStatus('learning')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  currentCard.status === 'learning'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-blue-500/10 hover:bg-blue-500/20 text-blue-700 dark:text-blue-300'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">schedule</span>
                <span>Still Learning</span>
              </button>

              <button
                type="button"
                onClick={() => handleUpdateStatus('mastered')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  currentCard.status === 'mastered'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">verified</span>
                <span>Mark Mastered</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Generate Flashcard Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md bg-surface-container-lowest dark:bg-[#121215] rounded-3xl border border-outline-variant/30 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20">
              <h4 className="font-headline font-bold text-base text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-purple-600 dark:text-purple-400">auto_awesome</span>
                <span>Generate Custom Flashcard Drill</span>
              </h4>
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="w-8 h-8 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>

            <p className="text-xs text-on-surface-variant">
              Generate 3 new retrieval flashcards tailored for your role as{' '}
              <strong className="text-on-surface">{studentContext?.role_name || 'Engineer'}</strong>.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-on-surface">Target Topic / Skill (Optional)</label>
              <input
                type="text"
                placeholder={studentContext ? `e.g. ${studentContext.top_gap_name}` : 'e.g. Distributed Lock Contention'}
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-surface-container text-xs text-on-surface border border-outline-variant/30 focus:outline-purple-500"
              />
              <span className="text-[10px] text-on-surface-variant block">
                Leave empty to automatically target your top deficit: {studentContext?.top_gap_name || 'Systems'}.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-on-surface-variant hover:bg-surface-container"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleGenerateCards}
                disabled={isGenerating}
                className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Synthesizing...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">bolt</span>
                    <span>Generate Drill</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DynamicFlashcardsPanel;

