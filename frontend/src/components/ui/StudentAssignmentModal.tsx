import React, { useState, useEffect, useRef } from 'react';
import { useStaff, AssignmentItem, StudentSubmission } from '../../context/StaffContext';
import { useAuth } from '../../context/AuthContext';
import { uploadFile } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { ModalPortal } from './ModalPortal';
import { 
  FileText, 
  ExternalLink, 
  UploadCloud, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Award, 
  BookOpen, 
  Github, 
  Sparkles,
  Send,
  X
} from 'lucide-react';

interface StudentAssignmentModalProps {
  assignment: AssignmentItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export const StudentAssignmentModal: React.FC<StudentAssignmentModalProps> = ({
  assignment,
  isOpen,
  onClose,
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const requestId = useRef(crypto.randomUUID());
  const { submissions, submitStudentAssignment, recommendations } = useStaff();

  const [submissionType, setSubmissionType] = useState<'link' | 'file' | 'text' | 'notebook'>('link');
  const [submissionUrl, setSubmissionUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [submissionContent, setSubmissionContent] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  useEffect(() => {
    setSubmissionType(assignment?.submissionFormat || 'text');
    setSubmissionUrl('');
    setLinkedinUrl('');
    setSubmissionContent('');
    setFile(null);
    setError('');
    setSubmitSuccess(false);
    requestId.current = crypto.randomUUID();
  }, [assignment?.id]);
  if (!assignment) return null;

  // Check if current student (stu-1) has submitted this assignment
  const studentSubmissionsForAsg = submissions.filter(
    (s) => s.assignmentId === assignment.id && s.studentId === user?.id
  );
  const existingSubmission = [...studentSubmissionsForAsg].sort((a, b) => (b.version || 1) - (a.version || 1))[0];
  const canResubmit = !existingSubmission || assignment.resubmissionAllowed || existingSubmission.gradingStatus === 'returned-for-revision';

  // Check if there is an approved recommendation for this student
  const activeRec = recommendations.find(
    (r) => r.studentId === user?.id && r.submissionId === existingSubmission?.id && r.status === 'approved'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); if (isSubmitting) return;
    setIsSubmitting(true); setError('');
    try {
      const uploaded = file ? await uploadFile(file) : undefined;
      let combinedUrl = submissionUrl.trim();
      if (linkedinUrl.trim()) {
        combinedUrl = combinedUrl
          ? `${combinedUrl} | LinkedIn: ${linkedinUrl.trim()}`
          : linkedinUrl.trim();
      }

      let contentToSave = submissionContent.trim();
      if (file && !contentToSave) {
        contentToSave = `Attached solution file: ${file.name} (File ID: ${uploaded?.id})`;
      } else if (combinedUrl && !contentToSave) {
        contentToSave = `Solution artifact provided via links: ${combinedUrl}`;
      }

      await submitStudentAssignment(
        assignment.id,
        submissionType,
        contentToSave || 'Solution submitted for evaluation',
        combinedUrl || undefined,
        file?.name,
        uploaded?.id,
        requestId.current
      );
      setSubmitSuccess(true);
      requestId.current = crypto.randomUUID();
      showToast('Assignment submitted successfully! Your teacher can now review it.');
      onClose();
    } catch(e) { setError(e instanceof Error ? e.message : 'Submission failed'); }
    finally { setIsSubmitting(false); }
  };

  return (
    <ModalPortal isOpen={isOpen} onClose={onClose}>
      <div 
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-surface-container-lowest dark:bg-[#121215] rounded-[2.5rem] border border-outline-variant/30 dark:border-white/10 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-on-surface"
      >
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex flex-col gap-6 pr-5 sm:pr-7">
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-outline-variant/20 dark:border-white/10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                {assignment.className}
              </span>
              <span className="text-[10px] font-mono text-on-surface-variant flex items-center gap-1">
                <Clock className="w-3 h-3 text-amber-500" />
                Due {assignment.dueDate}
              </span>
            </div>
            <h2 className="font-headline font-bold text-xl sm:text-2xl text-on-surface dark:text-white">
              {assignment.title}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Existing Submission Status Banner if Graded or Submitted */}
        {existingSubmission && (
          <div className={`p-4 rounded-2xl border flex flex-col gap-2 ${
            existingSubmission.gradingStatus === 'graded'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
              : existingSubmission.gradingStatus === 'returned-for-revision'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
              : 'bg-purple-500/10 border-purple-500/30 text-purple-900 dark:text-purple-200'
          }`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {existingSubmission.gradingStatus === 'graded'
                    ? `Graded: ${existingSubmission.totalScore} / ${assignment.maxScore} Pts`
                    : existingSubmission.gradingStatus === 'returned-for-revision'
                    ? 'Returned for Revision'
                    : 'Submitted — Awaiting Faculty Evaluation'}
                </span>
              </div>
              <span className="text-[11px] font-mono opacity-80">
                Submitted {existingSubmission.submittedAt} (v{existingSubmission.version})
              </span>
            </div>

            {existingSubmission.feedback && (
              <div className="mt-2 pt-2 border-t border-black/10 dark:border-white/10 text-xs leading-relaxed">
                <span className="font-bold block text-[11px] uppercase tracking-wider mb-0.5">
                  Evaluator Feedback ({existingSubmission.evaluatorName || 'Faculty'}):
                </span>
                <p className="italic">"{existingSubmission.feedback}"</p>
              </div>
            )}
          </div>
        )}

        {/* Evaluation-Triggered Recommended Material Alert */}
        {activeRec && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-500/15 to-indigo-500/15 border border-purple-500/30 flex items-start gap-3">
            <BookOpen className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-purple-900 dark:text-purple-200">
                  Targeted Learning Recommendation Available
                </span>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-600 text-white font-mono font-bold uppercase">
                  Faculty Approved
                </span>
              </div>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {activeRec.reason} Recommended resource: <strong>{activeRec.materialTitle}</strong>
              </p>
            </div>
          </div>
        )}

        {/* Assignment Instructions & Rubric */}
        <div className="space-y-3">
          <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-on-surface-variant">
            Instructions
          </h4>
          <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed bg-surface-container-low dark:bg-white/[0.02] p-4 rounded-2xl border border-outline-variant/20 dark:border-white/5">
            {assignment.instructions}
          </p>

          <div className="space-y-2 mt-4">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-on-surface-variant">
              Grading Rubric Criteria
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {assignment.rubric.map((r, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-surface-container dark:bg-white/5 border border-outline-variant/20 dark:border-white/5 text-xs flex flex-col justify-between">
                  <span className="font-bold text-on-surface dark:text-white">{r.criterion}</span>
                  <div className="flex justify-between items-center mt-2 text-[11px] text-on-surface-variant">
                    <span>{r.description}</span>
                    <strong className="text-purple-600 dark:text-purple-400 font-mono font-bold">{r.maxPts} pts</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Submission Form */}
        <form onSubmit={handleSubmit} className="space-y-5 pt-4 border-t border-outline-variant/20 dark:border-white/10">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-on-surface-variant">
              {existingSubmission ? 'Submit Revised Version' : 'Submit Your Solution'}
            </h4>
            <span className="text-[11px] text-on-surface-variant">Select solution format & attach evidence links</span>
          </div>

          {/* Submission Format Selector - All Formats Available */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { type: 'text', label: 'Written Solution', icon: FileText },
              { type: 'link', label: 'GitHub / LinkedIn', icon: Github },
              { type: 'file', label: 'File Upload', icon: UploadCloud },
              { type: 'notebook', label: 'Jupyter Notebook', icon: BookOpen },
            ].map((fmt) => (
              <button
                key={fmt.type}
                type="button"
                onClick={() => setSubmissionType(fmt.type as any)}
                className={`p-3 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  submissionType === fmt.type
                    ? 'border-purple-600 bg-purple-500/15 text-purple-700 dark:text-purple-300 font-bold shadow-xs'
                    : 'border-outline-variant/30 text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <fmt.icon className="w-4 h-4" />
                <span>{fmt.label}</span>
              </button>
            ))}
          </div>

          {/* Dynamic Link Inputs (GitHub + LinkedIn scanning options) */}
          {submissionType === 'link' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-surface-container-low dark:bg-white/[0.02] border border-outline-variant/30">
              <div className="space-y-1.5">
                <label className="text-xs text-on-surface font-semibold flex items-center gap-1.5">
                  <Github className="w-3.5 h-3.5 text-purple-600" />
                  <span>GitHub Link (Profile or Project)</span>
                </label>
                <input
                  type="url"
                  value={submissionUrl}
                  onChange={(e) => setSubmissionUrl(e.target.value)}
                  className="w-full bg-surface-container-lowest dark:bg-black/30 border border-outline-variant/30 dark:border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-on-surface dark:text-white outline-none focus:border-purple-500 font-mono"
                  placeholder="https://github.com/username or repository URL"
                />
                <span className="text-[10px] text-on-surface-variant block">
                  Scanned by faculty and CELTM verification pipeline.
                </span>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-on-surface font-semibold flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5 text-blue-500" />
                  <span>LinkedIn Profile / Post URL</span>
                </label>
                <input
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  className="w-full bg-surface-container-lowest dark:bg-black/30 border border-outline-variant/30 dark:border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-on-surface dark:text-white outline-none focus:border-purple-500 font-mono"
                  placeholder="https://linkedin.com/in/username"
                />
                <span className="text-[10px] text-on-surface-variant block">
                  Optional professional profile or post artifact for verification.
                </span>
              </div>
            </div>
          )}

          {/* Dynamic File Upload */}
          {(submissionType === 'file' || submissionType === 'notebook') && (
            <div className="p-5 rounded-2xl bg-surface-container-low dark:bg-white/[0.02] border-2 border-dashed border-outline-variant/30 flex flex-col items-center justify-center gap-2 text-center">
              <UploadCloud className="w-8 h-8 text-purple-600 dark:text-purple-400" />
              <div>
                <span className="text-xs font-bold text-on-surface block">
                  {submissionType === 'notebook' ? 'Select Jupyter Notebook (.ipynb)' : 'Upload Code, Document, or Archive'}
                </span>
                <span className="text-[11px] text-on-surface-variant">Maximum file size: 25 MB</span>
              </div>
              <input
                type="file"
                id="assignment-file-upload"
                className="hidden"
                accept={submissionType === 'notebook' ? '.ipynb' : undefined}
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <label
                htmlFor="assignment-file-upload"
                className="px-4 py-2 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-xs font-semibold text-on-surface cursor-pointer shadow-xs"
              >
                {file ? `Selected: ${file.name}` : 'Browse Files'}
              </label>
            </div>
          )}

          {/* Spacious Writer / Solution Notes Box */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <label className="font-semibold text-on-surface">Solution Notes, Defense & Architecture Report:</label>
              <span className="font-mono text-[11px]">{submissionContent.length} chars</span>
            </div>
            <textarea
              rows={8}
              value={submissionContent}
              onChange={(e) => setSubmissionContent(e.target.value)}
              className="w-full bg-surface-container-lowest dark:bg-black/30 border border-outline-variant/30 dark:border-white/15 rounded-2xl p-4 text-xs sm:text-sm text-on-surface dark:text-white outline-none focus:border-purple-500 font-sans leading-relaxed min-h-[160px] resize-y"
              placeholder="Outline your technical solution, key architecture invariants, mathematical justifications, and testing results..."
            />
          </div>

          {error && <p role="alert" className="text-red-500 text-sm">{error}</p>}
          {submitSuccess && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Solution saved. Your teacher can now review it.</span>
            </div>
          )}

          {!canResubmit && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs">
              Resubmission is not permitted for this assignment per course policy.
            </div>
          )}

          {/* Submit Actions */}
          <div className="flex items-center justify-end gap-3 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !canResubmit}
              className="px-6 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-lg shadow-purple-600/30 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{isSubmitting ? 'Transmitting Solution...' : !canResubmit ? 'Resubmission Not Allowed' : existingSubmission ? 'Submit Revision' : 'Submit Solution'}</span>
            </button>
          </div>
        </form>
        </div>
      </div>
    </ModalPortal>
  );
};

