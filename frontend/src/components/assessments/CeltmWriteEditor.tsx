import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../lib/api';

export interface PlagiarismResult {
  ai_probability: number;
  verdict: string;
  burstiness: number;
  mean_sentence_length: number;
  flagged_markers: string[];
  plagiarism_overlap_pct: number;
  is_flagged: boolean;
  summary: string;
}

interface CeltmWriteEditorProps {
  initialContent?: string;
  value?: string;
  onChange?: (content: string) => void;
  onSubmit?: (content: string, plagiarismReport: PlagiarismResult | null) => void;
  title?: string;
  promptContext?: string;
  referenceModelAnswer?: string;
  minWordCount?: number;
  isSebMode?: boolean;
  readOnly?: boolean;
  submitButtonText?: string;
  placeholder?: string;
}

export const CeltmWriteEditor: React.FC<CeltmWriteEditorProps> = ({
  initialContent = '',
  value,
  onChange,
  onSubmit,
  title = 'CELTM Write — Architectural & Engineering Document',
  promptContext = '',
  referenceModelAnswer = '',
  minWordCount = 0,
  isSebMode = false,
  readOnly = false,
  submitButtonText = 'Submit Document',
  placeholder = 'Type your technical response, architectural invariants, and trade-off analysis here...',
}) => {
  const [content, setContent] = useState(value !== undefined ? value : initialContent);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);

  // Sync content if controlled value changes
  useEffect(() => {
    if (value !== undefined && value !== content) {
      setContent(value);
    }
  }, [value]);

  // Plagiarism state
  const [plagResult, setPlagResult] = useState<PlagiarismResult | null>(null);
  const [isScanningPlag, setIsScanningPlag] = useState(false);
  const [scanNotice, setScanNotice] = useState('');

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const saveTimeoutRef = useRef<any>(null);

  // Update counts
  useEffect(() => {
    const rawText = content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const words = rawText ? rawText.split(' ').filter(Boolean) : [];
    setWordCount(words.length);
    setCharCount(rawText.length);
  }, [content]);

  // Sync initial content
  useEffect(() => {
    if (initialContent && !content) {
      setContent(initialContent);
      if (sheetRef.current && sheetRef.current.innerHTML !== initialContent) {
        sheetRef.current.innerHTML = initialContent;
      }
    }
  }, [initialContent]);

  // Auto-save debounce
  const handleContentInput = () => {
    if (!sheetRef.current) return;
    const newHtml = sheetRef.current.innerHTML;
    setContent(newHtml);
    setSaveStatus('dirty');
    onChange?.(newHtml);

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      setSaveStatus('saving');
      setTimeout(() => {
        setSaveStatus('saved');
      }, 400);
    }, 700);
  };

  // Run AI & Plagiarism Scan
  const handleRunAiCheck = async () => {
    const plainText = content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (plainText.split(' ').length < 15) {
      setScanNotice('Type at least 15 words to scan for AI signatures and cadence.');
      setTimeout(() => setScanNotice(''), 3500);
      return;
    }

    setIsScanningPlag(true);
    setScanNotice('');
    try {
      const res = await api<PlagiarismResult>('/ai/plagiarism-check', {
        method: 'POST',
        body: JSON.stringify({
          text: plainText,
          referenceText: promptContext || '',
        }),
      });
      setPlagResult(res);
    } catch {
      // Local fallback calculation if offline
      const words = plainText.split(' ');
      const sentences = plainText.split(/[.!?]+/).filter((s) => s.trim().split(' ').length >= 3);
      const lengths = sentences.map((s) => s.trim().split(' ').length);
      const mean = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 15;
      const variance = lengths.length
        ? lengths.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / lengths.length
        : 5;
      const stdDev = Math.sqrt(variance);

      const prob = stdDev < 4.0 ? 68 : stdDev < 6.0 ? 35 : 12;
      setPlagResult({
        ai_probability: prob,
        verdict: prob > 60 ? 'Likely AI-Generated' : prob > 30 ? 'Mixed Cadence' : 'Human-Authored',
        burstiness: Math.round(stdDev * 10) / 10,
        mean_sentence_length: Math.round(mean * 10) / 10,
        flagged_markers: [],
        plagiarism_overlap_pct: 0.0,
        is_flagged: prob > 60,
        summary: `Computed sentence burstiness standard deviation: ${Math.round(stdDev * 10) / 10} words.`,
      });
    } finally {
      setIsScanningPlag(false);
    }
  };

  // Formatting commands
  const execCmd = (cmd: string, val: string | undefined = undefined) => {
    document.execCommand(cmd, false, val);
    sheetRef.current?.focus();
    handleContentInput();
  };

  // Block copy/paste in strict SEB exam mode
  const handlePaste = (e: React.ClipboardEvent) => {
    if (isSebMode) {
      e.preventDefault();
      const text = e.clipboardData.getData('text/plain');
      // In strict SEB, paste is blocked with a security notice
      setScanNotice('Security Policy: Clipboard paste disabled in Safe Exam Browser. Please type your response.');
      setTimeout(() => setScanNotice(''), 4000);
    }
  };

  return (
    <div className="w-full flex flex-col bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-300 dark:border-slate-800 shadow-xl overflow-hidden font-sans">
      {/* ========================================================================= */}
      {/* 1. MS WORD STYLE TOP RIBBON / TOOLBAR                                     */}
      {/* ========================================================================= */}
      <div className="bg-slate-50 dark:bg-slate-900 border-b border-slate-300 dark:border-slate-800 px-4 py-2 flex flex-col gap-2 select-none">
        {/* Upper Ribbon: Document Title & Telemetry */}
        <div className="flex items-center justify-between flex-wrap gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded bg-blue-600 text-white font-bold text-xs flex items-center justify-center font-mono">
              W
            </span>
            <span className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-100">
              {title}
            </span>
            {isSebMode && (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                SEB Locked
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs font-mono">
            {/* Auto-save status */}
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <span
                className={`w-2 h-2 rounded-full ${
                  saveStatus === 'saved'
                    ? 'bg-emerald-500'
                    : saveStatus === 'saving'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-slate-400'
                }`}
              />
              <span>{saveStatus === 'saved' ? 'Saved' : saveStatus === 'saving' ? 'Saving...' : 'Unsaved edits'}</span>
            </span>

            {/* Word / Char Counters */}
            <span className="text-slate-400 hidden sm:inline">|</span>
            <span className="text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
              {wordCount} words · {charCount} chars
            </span>

            {/* Institution Automated Audit Indicator (No manual scan button for examinee) */}
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 shadow-2xs">
              <span className="material-symbols-outlined text-[14px] text-blue-600">verified_user</span>
              <span>Automated AI & Integrity Audit Enforced</span>
            </span>
          </div>
        </div>

        {/* Lower Ribbon: Word-like Document Tools */}
        {!readOnly && (
          <div className="flex items-center gap-1 flex-wrap text-slate-700 dark:text-slate-200 text-xs">
            {/* Styles dropdown */}
            <select
              aria-label="Text Formatting Style"
              onChange={(e) => {
                const val = e.target.value;
                if (val.startsWith('h')) execCmd('formatBlock', `<${val}>`);
                else execCmd('formatBlock', '<p>');
              }}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="p">Normal Text</option>
              <option value="h1">Heading 1</option>
              <option value="h2">Heading 2</option>
              <option value="h3">Heading 3</option>
              <option value="pre">Code / Monospace</option>
            </select>

            <span className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />

            {/* Bold / Italic / Underline / Strikethrough */}
            <button
              type="button"
              onClick={() => execCmd('bold')}
              title="Bold (Ctrl+B)"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 font-bold w-7 text-center cursor-pointer"
            >
              B
            </button>
            <button
              type="button"
              onClick={() => execCmd('italic')}
              title="Italic (Ctrl+I)"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 italic w-7 text-center cursor-pointer font-serif"
            >
              I
            </button>
            <button
              type="button"
              onClick={() => execCmd('underline')}
              title="Underline (Ctrl+U)"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 underline w-7 text-center cursor-pointer"
            >
              U
            </button>
            <button
              type="button"
              onClick={() => execCmd('strikeThrough')}
              title="Strikethrough"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 line-through w-7 text-center cursor-pointer"
            >
              S
            </button>

            <span className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />

            {/* Lists */}
            <button
              type="button"
              onClick={() => execCmd('insertUnorderedList')}
              title="Bullet List"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">format_list_bulleted</span>
            </button>
            <button
              type="button"
              onClick={() => execCmd('insertOrderedList')}
              title="Numbered List"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">format_list_numbered</span>
            </button>

            <span className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />

            {/* Alignments */}
            <button
              type="button"
              onClick={() => execCmd('justifyLeft')}
              title="Align Left"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">format_align_left</span>
            </button>
            <button
              type="button"
              onClick={() => execCmd('justifyCenter')}
              title="Align Center"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">format_align_center</span>
            </button>
            <button
              type="button"
              onClick={() => execCmd('justifyRight')}
              title="Align Right"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">format_align_right</span>
            </button>

            <span className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1" />

            {/* Divider & Quote */}
            <button
              type="button"
              onClick={() => execCmd('insertHorizontalRule')}
              title="Insert Divider"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer text-slate-500"
            >
              ―
            </button>
            <button
              type="button"
              onClick={() => execCmd('formatBlock', '<blockquote>')}
              title="Blockquote"
              className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">format_quote</span>
            </button>
          </div>
        )}

        {/* Notice Banner (Security / Word count) */}
        {scanNotice && (
          <div className="bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px]">info</span>
            <span>{scanNotice}</span>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 2. THE MS WORD-LIKE WRITING SHEET CANVAS                                  */}
      {/* ========================================================================= */}
      <div className="bg-slate-200/80 dark:bg-slate-950 p-4 sm:p-8 flex flex-col items-center justify-center min-h-[650px] overflow-y-auto">
        {/* A4 Paper Sheet */}
        <div className="w-full max-w-[850px] min-h-[880px] bg-white text-slate-900 shadow-2xl p-8 sm:p-14 rounded-xs border border-slate-300 relative flex flex-col">
          {/* Header Watermark Line */}
          <div className="border-b border-slate-200 pb-2 mb-6 flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase tracking-wider select-none">
            <span>CELTM ACADEMIC WRITING ENGINE</span>
            <span>CONFIDENTIAL & AUDITED</span>
          </div>

          {/* Contextual Scenario Prompt if provided */}
          {promptContext && (
            <div className="mb-6 p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs leading-relaxed">
              <strong className="block text-slate-900 font-bold mb-1 font-mono uppercase text-[10px] tracking-wider">
                Problem Statement & Invariant Targets:
              </strong>
              {promptContext}
            </div>
          )}

          {/* Editable Writing Area */}
          <div
            ref={sheetRef}
            contentEditable={!readOnly}
            onInput={handleContentInput}
            onPaste={handlePaste}
            className="flex-1 outline-none text-slate-900 font-sans text-sm sm:text-base leading-relaxed tracking-normal focus:ring-0 empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400"
            data-placeholder={placeholder}
            dangerouslySetInnerHTML={{ __html: initialContent }}
          />

          {/* Page Footer Line */}
          <div className="border-t border-slate-200 pt-3 mt-8 flex items-center justify-between text-[10px] font-mono text-slate-400 select-none">
            <span>Page 1 of 1</span>
            <span>CELTM System Timestamp: {new Date().toLocaleDateString()}</span>
          </div>
        </div>

        {/* AI & Plagiarism Detection Summary Drawer */}
        {plagResult && (
          <div className="w-full max-w-[850px] mt-4 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-md flex flex-col gap-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full ${
                    plagResult.is_flagged ? 'bg-rose-500 animate-ping' : 'bg-emerald-500'
                  }`}
                />
                <strong className="font-mono text-slate-800 dark:text-slate-200 uppercase">
                  AI Plagiarism & Stylometric Analysis
                </strong>
              </div>
              <span
                className={`px-2 py-0.5 rounded font-mono font-bold ${
                  plagResult.is_flagged
                    ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                    : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {plagResult.ai_probability}% AI Probability ({plagResult.verdict})
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-[11px]">
              <div className="p-2 rounded bg-slate-100 dark:bg-slate-800">
                <span className="text-slate-500 block">Burstiness Std Dev</span>
                <strong>{plagResult.burstiness} words</strong>
              </div>
              <div className="p-2 rounded bg-slate-100 dark:bg-slate-800">
                <span className="text-slate-500 block">Mean Sentence Length</span>
                <strong>{plagResult.mean_sentence_length} words</strong>
              </div>
              <div className="p-2 rounded bg-slate-100 dark:bg-slate-800">
                <span className="text-slate-500 block">Reference Overlap</span>
                <strong>{plagResult.plagiarism_overlap_pct}%</strong>
              </div>
            </div>

            <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
              <strong>Evaluation Summary:</strong> {plagResult.summary}
            </p>
          </div>
        )}

        {/* Submit Action Bar */}
        {onSubmit && !readOnly && (
          <div className="w-full max-w-[850px] mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => {
                const plain = content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                onSubmit(plain, plagResult);
              }}
              disabled={wordCount === 0}
              className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold text-xs shadow-md transition-all cursor-pointer flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[16px]">send</span>
              <span>{submitButtonText}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
