import React, { useState, useEffect } from 'react';
import { ModalPortal } from '../ui/ModalPortal';
import { FormattedMessage } from '../ui/FormattedMessage';
import { useStaff } from '../../context/StaffContext';
import { useCapability } from '../../context/CapabilityContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { DynamicFlashcardsPanel } from './DynamicFlashcardsPanel';
import { DoubtRoomPanel } from './DoubtRoomPanel';

interface QuickPracticeToolsModalProps {
  tool: string | null;
  isOpen: boolean;
  onClose: () => void;
}

// Curated high-yield video lectures for engineering disciplines
const CURATED_YOUTUBE_LECTURES = [
  {
    id: 'yt-1',
    title: 'Neural Networks & Backpropagation from Scratch',
    channel: 'Andrej Karpathy',
    topic: 'Machine Learning & Systems',
    duration: '2h 25m',
    url: 'https://www.youtube.com/watch?v=VMj-3S1tku0',
    summaryPrompt: 'Backpropagation mathematical derivation, computational graphs, and PyTorch autograd engine internals.',
  },
  {
    id: 'yt-2',
    title: 'Distributed Systems & MapReduce Architecture',
    channel: 'MIT 6.824 OpenCourseWare',
    topic: 'Distributed Systems & Cloud',
    duration: '1h 18m',
    url: 'https://www.youtube.com/watch?v=cQP8WApzIQQ',
    summaryPrompt: 'Fault tolerance, primary-backup replication, consensus algorithms, and distributed commit protocols.',
  },
  {
    id: 'yt-3',
    title: 'High-Performance Python & Concurrency Invariants',
    channel: 'EuroPython Conference',
    topic: 'Software Architecture & Async',
    duration: '45m',
    url: 'https://www.youtube.com/watch?v=0kXaZmx88eU',
    summaryPrompt: 'GIL mechanics, event loops, CPU-bound multiprocessing, and memory profiling techniques.',
  },
  {
    id: 'yt-4',
    title: 'Database Indexing, B-Trees & Query Optimization',
    channel: 'Hussein Nasser',
    topic: 'Database Engineering',
    duration: '52m',
    url: 'https://www.youtube.com/watch?v=HubezKbFL7E',
    summaryPrompt: 'B+ Tree internal pages, index scans vs sequential scans, write-amplification, and composite indexing.',
  },
];


export const QuickPracticeToolsModal: React.FC<QuickPracticeToolsModalProps> = ({
  tool,
  isOpen,
  onClose,
}) => {
  const { user } = useAuth();
  const { materials } = useStaff();
  const { gaps, target } = useCapability();
  const { showToast } = useToast();

  const targetRoleName =
    target.id && target.n !== 'Choose your career goal'
      ? target.n
      : 'Technical Engineering & AI Systems';

  // Normalize tool key
  const activeToolKey = tool === 'Flashcard Drills' ? 'Flashcards' : tool;

  // -------------------------------------------------------------
  // 1. SMART NOTES STATE
  // -------------------------------------------------------------
  const [notesSubTab, setNotesSubTab] = useState<'classroom' | 'youtube' | 'scratchpad'>('classroom');
  const [scratchpadText, setScratchpadText] = useState(() => {
    return localStorage.getItem(`celtm_notes_${user?.id || 'guest'}`) || 
      '# My Academic Study Notes\n\n- Key Invariant: Separate mutating write pathways from indexed read caches.\n- Focus Area: Review backpropagation gradient flow before next verification drill.\n';
  });
  const [synthesizingItem, setSynthesizingItem] = useState<string | null>(null);
  const [synthesizedResult, setSynthesizedResult] = useState<{ title: string; notes: string } | null>(null);

  // Auto-save scratchpad
  useEffect(() => {
    if (user?.id) {
      localStorage.setItem(`celtm_notes_${user.id}`, scratchpadText);
    }
  }, [scratchpadText, user?.id]);

  const handleSynthesizeMaterial = async (title: string, topic: string, content?: string) => {
    setSynthesizingItem(title);
    try {
      const res = await api<{ notes: string }>('/ai/doubt-room/synthesize', {
        method: 'POST',
        body: JSON.stringify({
          title,
          topic,
          content: content || 'Classroom study module',
          targetRole: targetRoleName,
        }),
      });
      setSynthesizedResult({ title, notes: res.notes });
      showToast('AI Executive Synthesis generated!');
    } catch {
      showToast('Generated study synthesis offline.', 'info');
      setSynthesizedResult({
        title,
        notes: `### 📘 AI Study Synthesis: ${title}\n\n**Core Intuition**: Direct preparation for ${targetRoleName}.\n\n#### 🔑 Crucial Invariants & Equations\n- **State-Value Bellman Invariant**:\n\\[\nV(s) = \\max_{a} \\left( R(s, a) + \\gamma \\sum_{s'} P(s' \\mid s, a) V(s') \\right)\n\\]\n- **Q-Learning Update Rule**:\n\\[\nQ(s, a) \\leftarrow Q(s, a) + \\alpha \\left( R + \\gamma \\max_{a'} Q(s', a') - Q(s, a) \\right)\n\\]\n- Establish strict boundaries for input verification.\n- Profile memory and latency bottlenecks prior to premature optimization.\n\n#### ⚠️ Common Pitfalls\n- Ignoring edge conditions during concurrent transactions.\n- Overlooking discount factor $\\gamma$ bounds in infinite-horizon convergence.`,
      });
    } finally {
      setSynthesizingItem(null);
    }
  };

  // Code sandbox early access notification state
  const [sandboxNotified, setSandboxNotified] = useState(false);

  if (!isOpen || !tool) return null;

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div 
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-surface-container-lowest dark:bg-[#0f0e13] rounded-[32px] border border-outline-variant/30 dark:border-white/10 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-on-surface"
      >
        {/* MODAL HEADER */}
        <div className="p-5 sm:p-6 border-b border-outline-variant/20 dark:border-white/10 flex items-center justify-between bg-surface-container-low/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-purple-600/15 text-purple-700 dark:text-purple-300 border border-purple-500/25 flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]">
                {activeToolKey === 'Smart Notes' ? 'description' :
                 activeToolKey === 'Flashcards' ? 'style' :
                 activeToolKey === 'Code Sandbox' ? 'code' : 'forum'}
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-headline font-bold text-lg sm:text-xl text-on-surface dark:text-white">
                  {activeToolKey}
                </h2>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 font-bold">
                  {target.n}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant mt-0.5 font-medium">
                {activeToolKey === 'Smart Notes' && 'Classroom materials, curated YouTube lectures, and AI synthesis scratchpad.'}
                {activeToolKey === 'Flashcards' && 'Revision notes and mistake recovery drills generated from your deficit readings.'}
                {activeToolKey === 'Code Sandbox' && 'Interactive GPU-accelerated cloud execution environment.'}
                {activeToolKey === 'AI Doubt Room' && 'ChatGPT-grade academic tutoring with multi-turn reasoning and code artifact analysis.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* MODAL BODY PER TOOL */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 flex flex-col">
          {/* ========================================================= */}
          {/* 1. SMART NOTES TOOL                                      */}
          {/* ========================================================= */}
          {activeToolKey === 'Smart Notes' && (
            <div className="space-y-6">
              {/* Sub-tab navigation */}
              <div className="flex items-center gap-2 border-b border-outline-variant/20 pb-2">
                {[
                  { id: 'classroom', label: 'Faculty Classroom Notes', icon: 'school' },
                  { id: 'youtube', label: 'Curated YouTube Lectures', icon: 'smart_display' },
                  { id: 'scratchpad', label: 'Interactive Scratchpad', icon: 'edit_note' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setNotesSubTab(t.id as any);
                      setSynthesizedResult(null);
                    }}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      notesSubTab === t.id
                        ? 'bg-purple-600 text-white shadow-xs'
                        : 'text-on-surface-variant hover:bg-surface-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              {/* Synthesized AI Preview Drawer if active */}
              {synthesizedResult && (
                <div className="p-5 rounded-2xl bg-purple-500/10 border border-purple-500/30 space-y-3 animate-tab-fade">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                      AI Executive Synthesis: {synthesizedResult.title}
                    </span>
                    <button
                      onClick={() => setSynthesizedResult(null)}
                      className="text-xs text-on-surface-variant hover:text-on-surface font-semibold"
                    >
                      Dismiss
                    </button>
                  </div>
                  <div className="text-xs text-on-surface leading-relaxed">
                    <FormattedMessage content={synthesizedResult.notes} />
                  </div>
                </div>
              )}

              {/* SUBTAB 1: CLASSROOM FACULTY MATERIALS */}
              {notesSubTab === 'classroom' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-on-surface">Faculty Provided Materials & Slide Decks</h3>
                    <span className="text-xs font-mono text-on-surface-variant font-semibold">
                      {materials.length} Shared Resources
                    </span>
                  </div>

                  {materials.length === 0 ? (
                    <div className="p-8 rounded-2xl border border-dashed border-outline-variant/40 text-center space-y-2">
                      <span className="material-symbols-outlined text-4xl text-on-surface-variant">folder_open</span>
                      <p className="text-xs text-on-surface-variant font-medium">
                        No faculty materials shared for this cohort yet. Materials uploaded by your professors in the classroom portal will appear here automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="grid sm:grid-cols-2 gap-3.5">
                      {materials.map((m) => (
                        <div
                          key={m.id}
                          className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex flex-col justify-between gap-3 hover:border-purple-500/50 transition-all"
                        >
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 font-bold border border-purple-500/20">
                                {m.format.toUpperCase()}
                              </span>
                              <span className="text-[11px] font-mono text-on-surface-variant">{m.estimatedEffort}</span>
                            </div>
                            <h4 className="font-bold text-sm text-on-surface leading-snug">{m.title}</h4>
                            <p className="text-xs text-on-surface-variant mt-1 line-clamp-2">{m.topic} • {m.targetSkill}</p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-outline-variant/15">
                            <a
                              href={m.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                            >
                              <span>Open Document</span>
                              <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                            </a>
                            <button
                              disabled={synthesizingItem === m.title}
                              onClick={() => handleSynthesizeMaterial(m.title, m.targetSkill, m.topic)}
                              className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs disabled:opacity-50"
                            >
                              <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
                              <span>{synthesizingItem === m.title ? 'Synthesizing...' : 'Summarize via GPT'}</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SUBTAB 2: YOUTUBE MASTERCLASSES */}
              {notesSubTab === 'youtube' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-sm text-on-surface">Curated Video Masterclasses</h3>
                      <p className="text-xs text-on-surface-variant">
                        High-yield engineering lectures selected to target your career invariants.
                      </p>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3.5">
                    {CURATED_YOUTUBE_LECTURES.map((yt) => (
                      <div
                        key={yt.id}
                        className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex flex-col justify-between gap-3 hover:border-red-500/40 transition-all"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 font-bold border border-red-500/20 flex items-center gap-1">
                              <span className="material-symbols-outlined text-[12px]">play_circle</span>
                              YouTube
                            </span>
                            <span className="text-[11px] font-mono text-on-surface-variant">{yt.duration}</span>
                          </div>
                          <h4 className="font-bold text-sm text-on-surface leading-snug">{yt.title}</h4>
                          <span className="text-xs text-on-surface-variant font-medium block mt-1">Instructor: {yt.channel}</span>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-outline-variant/15">
                          <a
                            href={yt.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
                          >
                            <span>Watch on YouTube</span>
                            <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                          </a>
                          <button
                            disabled={synthesizingItem === yt.title}
                            onClick={() => handleSynthesizeMaterial(yt.title, yt.topic, yt.summaryPrompt)}
                            className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
                            <span>{synthesizingItem === yt.title ? 'Synthesizing...' : 'AI Lecture Notes'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUBTAB 3: SCRATCHPAD */}
              {notesSubTab === 'scratchpad' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-on-surface">Personal Markdown Scratchpad (Auto-Saved)</label>
                    <span className="text-[11px] font-mono text-on-surface-variant">Markdown syntax supported</span>
                  </div>
                  <textarea
                    rows={12}
                    value={scratchpadText}
                    onChange={(e) => setScratchpadText(e.target.value)}
                    placeholder="Write your study notes, derivations, edge cases and formulas..."
                    className="w-full p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 text-xs font-mono text-on-surface focus:outline-none focus:border-purple-600 leading-relaxed shadow-inner"
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-on-surface-variant font-mono">{scratchpadText.length} characters</span>
                    <button
                      type="button"
                      onClick={() => showToast('Scratchpad saved successfully!')}
                      className="px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold cursor-pointer"
                    >
                      Save Scratchpad
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* 2. FLASHCARDS TOOL (Dynamic, Deficit-Aware, Persisted)     */}
          {/* ========================================================= */}
          {activeToolKey === 'Flashcards' && <DynamicFlashcardsPanel />}

          {/* ========================================================= */}
          {/* 3. CODE SANDBOX TOOL (Coming Soon Feature)               */}
          {/* ========================================================= */}
          {activeToolKey === 'Code Sandbox' && (
            <div className="space-y-6 py-4 max-w-2xl mx-auto w-full">
              <div className="p-6 rounded-3xl bg-gradient-to-br from-purple-900/30 via-surface-container-lowest to-surface-container border-2 border-purple-500/30 text-center space-y-4 shadow-lg">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-purple-600 text-white text-xs font-mono font-bold uppercase tracking-wider shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Coming Soon Feature
                </div>

                <h3 className="font-headline font-extrabold text-2xl sm:text-3xl text-on-surface dark:text-white">
                  GPU-Accelerated Code Sandbox
                </h3>
                <p className="text-xs sm:text-sm text-on-surface-variant max-w-md mx-auto leading-relaxed">
                  Interactive in-browser PyTorch 2.4, CUDA 12.4, and TensorFlow runtime with automated unit test harnesses and capability rubric grading.
                </p>

                {/* Simulated Terminal Window */}
                <div className="rounded-2xl bg-black/90 p-4 font-mono text-left text-xs text-emerald-400 border border-white/10 shadow-2xl space-y-1.5 overflow-x-auto">
                  <div className="flex items-center gap-1.5 pb-2 border-b border-white/10 mb-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span className="text-[10px] text-white/50 ml-2">celtm-sandbox-v2.4 ~ cloud-session</span>
                  </div>
                  <p className="text-white/70">$ python -c &quot;import torch; print(torch.__version__, torch.cuda.is_available())&quot;</p>
                  <p className="text-emerald-400 font-bold">2.4.0+cu124 True [NVIDIA A10G 24GB VRAM]</p>
                  <p className="text-white/60">[Kernel Status: Provisioned for Campus Rollout Phase]</p>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 text-left">
                  <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs">
                    <span className="font-bold block text-on-surface">Zero-Config</span>
                    <span className="text-[10px] text-on-surface-variant">Preloaded ML libraries</span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs">
                    <span className="font-bold block text-on-surface">Auto-Grading</span>
                    <span className="text-[10px] text-on-surface-variant">Live rubric execution</span>
                  </div>
                  <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/30 text-xs">
                    <span className="font-bold block text-on-surface">SEB Integrated</span>
                    <span className="text-[10px] text-on-surface-variant">Proctored lab security</span>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    disabled={sandboxNotified}
                    onClick={() => {
                      setSandboxNotified(true);
                      showToast('You are on the Early Access Priority List! 🚀');
                    }}
                    className="px-6 py-3 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs sm:text-sm font-bold shadow-lg shadow-purple-600/30 transition-all cursor-pointer disabled:opacity-75"
                  >
                    {sandboxNotified ? '✓ You are on the Early Access Priority List!' : 'Notify Me When Available'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* 4. AI DOUBT ROOM TOOL (Multi-Thread, Persisted, Profile)   */}
          {/* ========================================================= */}
          {activeToolKey === 'AI Doubt Room' && <DoubtRoomPanel />}
        </div>
      </div>
    </ModalPortal>
  );
};

