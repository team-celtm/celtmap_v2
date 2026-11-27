import React, { useState, useEffect, useRef } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { FormattedMessage } from '../ui/FormattedMessage';
import { formatNum } from '../../lib/format';

export interface DoubtSession {
  id: string;
  title: string;
  target_role: string;
  message_count: number;
  last_message?: string;
  created_at: string;
  updated_at: string;
}

export interface DoubtMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  file_name?: string | null;
  file_size?: string | null;
  created_at: string;
}

interface StudentContextSummary {
  student_name: string;
  role_name: string;
  institution: string;
  top_gap_name: string;
  top_gap_code: string;
  top_gap_pts: number;
}

export const DoubtRoomPanel: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [sessions, setSessions] = useState<DoubtSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DoubtMessage[]>([]);
  const [studentContext, setStudentContext] = useState<StudentContextSummary | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [userInput, setUserInput] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedText, setAttachedText] = useState<string | null>(null);
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // 1. Fetch sessions list on mount
  const loadSessions = async () => {
    try {
      setLoadingSessions(true);
      const res = await api<{ sessions: DoubtSession[]; studentContext: StudentContextSummary }>(
        '/ai/doubt-room/sessions'
      );
      setSessions(res.sessions || []);
      setStudentContext(res.studentContext || null);

      if (res.sessions && res.sessions.length > 0) {
        // Select first or current active
        const targetId = activeSessionId || res.sessions[0].id;
        setActiveSessionId(targetId);
        loadSessionMessages(targetId);
      }
    } catch {
      showToast('Offline fallback: AI Academic Tutor ready.', 'info');
    } finally {
      setLoadingSessions(false);
    }
  };

  // 2. Fetch messages for active session
  const loadSessionMessages = async (sessionId: string) => {
    try {
      setLoadingMessages(true);
      const res = await api<{ messages: DoubtMessage[] }>(
        `/ai/doubt-room/sessions/${sessionId}/messages`
      );
      setMessages(res.messages || []);
    } catch {
      // Keep existing messages on offline fallback
    } finally {
      setLoadingMessages(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  // Auto scroll to bottom
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isAiTyping]);

  // 3. Switch Session
  const handleSelectSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    if (window.innerWidth < 768) {
      setShowHistoryDrawer(false);
    }
    loadSessionMessages(sessionId);
  };

  // 4. Create New Session
  const handleCreateSession = async () => {
    try {
      const res = await api<DoubtSession>('/ai/doubt-room/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: 'New Doubt Session',
          targetRole: studentContext?.role_name,
        }),
      });
      setSessions((prev) => [res, ...prev]);
      setActiveSessionId(res.id);
      setShowHistoryDrawer(false);
      loadSessionMessages(res.id);
      showToast('Started new doubt session.');
    } catch (err) {
      showToast('Failed to start session: ' + (err as Error).message, 'error');
    }
  };

  // 5. Delete Session
  const handleDeleteSession = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    try {
      await api(`/ai/doubt-room/sessions/${sessionId}`, { method: 'DELETE' });
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast('Session removed.');
      if (activeSessionId === sessionId) {
        const remaining = sessions.filter((s) => s.id !== sessionId);
        if (remaining.length > 0) {
          setActiveSessionId(remaining[0].id);
          loadSessionMessages(remaining[0].id);
        } else {
          handleCreateSession();
        }
      }
    } catch (err) {
      showToast('Could not delete session: ' + (err as Error).message, 'error');
    }
  };

  // 6. Handle File Attachment
  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachedFile(file);

    if (file.type.startsWith('text/') || /\.(py|ts|js|jsx|tsx|json|md|txt|sql|cpp|java|c|h)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        setAttachedText(reader.result as string);
        showToast(`Attached ${file.name} for AI analysis.`);
      };
      reader.readAsText(file);
    } else {
      showToast(`Attached ${file.name}.`);
      setAttachedText(`[File attachment: ${file.name}, size: ${Math.round(file.size / 1024)} KB]`);
    }
  };

  // 7. Send Message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = userInput.trim();
    if (!clean && !attachedFile) return;

    const fileNamePayload = attachedFile?.name;
    const fileSizePayload = attachedFile ? `${Math.round(attachedFile.size / 1024)} KB` : undefined;
    const fileContentPayload = attachedText;

    const tempUserMsg: DoubtMessage = {
      id: Math.random().toString(36).substring(2, 9),
      role: 'user',
      content: clean || `Please analyze this file: ${fileNamePayload}`,
      file_name: fileNamePayload,
      file_size: fileSizePayload,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    setUserInput('');
    setAttachedFile(null);
    setAttachedText(null);
    setIsAiTyping(true);

    try {
      const res = await api<{
        reply: string;
        messageId: string;
        sessionId: string;
        studentContext: StudentContextSummary;
      }>('/ai/doubt-room/chat', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: activeSessionId,
          message: tempUserMsg.content,
          fileContent: fileContentPayload,
          fileName: fileNamePayload,
          fileSize: fileSizePayload,
          targetRole: studentContext?.role_name,
        }),
      });

      const assistantMsg: DoubtMessage = {
        id: res.messageId || Math.random().toString(36).substring(2, 9),
        role: 'assistant',
        content: res.reply,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);

      // Update session title in list if this was first message
      if (activeSessionId) {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSessionId
              ? { ...s, title: s.title.includes('New Doubt') ? clean.slice(0, 40) : s.title, updated_at: new Date().toISOString() }
              : s
          )
        );
      }
    } catch {
      const fallbackMsg: DoubtMessage = {
        id: Math.random().toString(36).substring(2, 9),
        role: 'assistant',
        content: `### 💡 Academic Tutor Invariant\n\nRegarding: *"${clean}"*\n\n1. **Core Mental Model**: Isolate state transitions strictly within bounded transactional scopes.\n2. **Deficit Check**: Trace runtime boundaries to ensure your top deficit gap is addressed.`,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsAiTyping(false);
    }
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId);

  return (
    <div className="flex flex-col h-[580px] bg-surface-container-lowest dark:bg-[#101013] rounded-3xl border border-outline-variant/30 overflow-hidden relative shadow-sm">
      {/* Top Header Bar */}
      <div className="p-4 sm:p-5 border-b border-outline-variant/20 bg-surface-container-low/40 dark:bg-[#141418] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {/* History Toggle Button */}
          <button
            type="button"
            onClick={() => setShowHistoryDrawer(!showHistoryDrawer)}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              showHistoryDrawer
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
            }`}
            title="Toggle Session History"
          >
            <span className="material-symbols-outlined text-[18px]">history</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300">
                AI Academic Tutor
              </span>
              {studentContext && (
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  {studentContext.role_name}
                </span>
              )}
              {studentContext && studentContext.top_gap_pts > 0 && (
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 hidden sm:inline">
                  Deficit: {studentContext.top_gap_name} (-{formatNum(studentContext.top_gap_pts)} pts)
                </span>
              )}
            </div>
            <h4 className="font-headline font-bold text-sm sm:text-base text-on-surface truncate mt-0.5">
              {activeSession?.title || 'Academic Doubt Room'}
            </h4>
          </div>
        </div>

        {/* New Thread Button */}
        <button
          type="button"
          onClick={handleCreateSession}
          className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          <span className="hidden sm:inline">New Thread</span>
        </button>
      </div>

      {/* Main Chat Area with History Sidebar */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* History Sidebar: permanent on md+, sliding overlay on mobile */}
        <div
          className={`${
            showHistoryDrawer ? 'flex' : 'hidden md:flex'
          } absolute md:relative inset-y-0 left-0 z-20 w-72 bg-surface-container dark:bg-[#18181c] border-r border-outline-variant/30 flex-col shadow-xl md:shadow-none shrink-0 transition-all`}
        >
          <div className="p-3 border-b border-outline-variant/20 flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-purple-600 dark:text-purple-400">forum</span>
              Doubt History ({sessions.length})
            </span>
            <button
              type="button"
              onClick={() => setShowHistoryDrawer(false)}
              className="w-7 h-7 rounded-full bg-surface-container-high hover:bg-surface-container-highest flex md:hidden items-center justify-center text-on-surface-variant cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">close</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {sessions.map((sess, idx) => (
              <div
                key={sess.id}
                onClick={() => handleSelectSession(sess.id)}
                className={`p-3 rounded-xl transition-all cursor-pointer flex items-center justify-between gap-2 group ${
                  sess.id === activeSessionId
                    ? 'bg-purple-600 text-white font-bold shadow-xs'
                    : 'hover:bg-surface-container-high text-on-surface'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono opacity-70">#{idx + 1}</span>
                    <p className="text-xs truncate">{sess.title}</p>
                  </div>
                  <span className="text-[10px] font-mono opacity-70 block mt-0.5">
                    {new Date(sess.updated_at).toLocaleDateString()} · {sess.message_count || 1} msgs
                  </span>
                </div>
                {sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSession(e, sess.id)}
                    className="opacity-0 group-hover:opacity-100 hover:text-rose-400 p-1 transition-opacity cursor-pointer"
                    title="Delete thread"
                  >
                    <span className="material-symbols-outlined text-[14px]">delete</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Message Thread */}
        <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {loadingMessages ? (
            <div className="p-12 text-center space-y-2">
              <div className="w-7 h-7 rounded-full border-2 border-purple-600 border-t-transparent animate-spin mx-auto" />
              <p className="text-xs font-mono text-on-surface-variant">Loading conversation history...</p>
            </div>
          ) : messages.length === 0 ? (
            <div className="p-8 text-center text-xs text-on-surface-variant">
              No messages yet in this session. Ask any doubt below.
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {/* Avatar */}
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                    msg.role === 'user'
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <span>{user?.name?.slice(0, 1) || 'U'}</span>
                  ) : (
                    <span className="material-symbols-outlined text-[16px]">smart_toy</span>
                  )}
                </div>

                {/* Bubble */}
                <div
                  className={`max-w-[85%] sm:max-w-[78%] rounded-2xl p-4 text-xs leading-relaxed space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-purple-600 text-white rounded-tr-none shadow-xs'
                      : 'bg-surface-container border border-outline-variant/30 text-on-surface rounded-tl-none shadow-xs'
                  }`}
                >
                  {/* File chip */}
                  {msg.file_name && (
                    <div
                      className={`p-2 rounded-xl flex items-center gap-2 font-mono text-[11px] ${
                        msg.role === 'user'
                          ? 'bg-white/15 text-white border border-white/20'
                          : 'bg-surface-container-high text-on-surface border border-outline-variant/40'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">attachment</span>
                      <span className="font-bold truncate">{msg.file_name}</span>
                      {msg.file_size && <span className="opacity-70 text-[10px]">({msg.file_size})</span>}
                    </div>
                  )}

                  {/* Formatted Content */}
                  <FormattedMessage content={msg.content} isUser={msg.role === 'user'} />

                  <span
                    className={`block text-[10px] font-mono text-right mt-1 ${
                      msg.role === 'user' ? 'text-white/70' : 'text-on-surface-variant'
                    }`}
                  >
                    {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ))
          )}

          {isAiTyping && (
            <div className="flex items-center gap-2 text-xs text-on-surface-variant font-mono p-2">
              <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping" />
              <span>AI Academic Tutor is analyzing your doubt...</span>
            </div>
          )}
        </div>
      </div>

      {/* Suggested Quick Question Chips */}
      <div className="px-4 py-2 bg-surface-container-low dark:bg-[#141418] border-t border-outline-variant/20 flex items-center gap-2 overflow-x-auto shrink-0">
        <span className="text-[10px] font-mono font-bold text-on-surface-variant uppercase shrink-0">
          Suggested:
        </span>
        {[
          studentContext?.top_gap_name ? `How to fix my ${studentContext.top_gap_name} gap?` : 'How to close my top deficit?',
          'Debug a runtime deadlock',
          'Explain KV-Cache & Attention math',
          'Analyze idempotent payment locks',
        ].map((prompt, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setUserInput(prompt)}
            className="px-2.5 py-1 rounded-full bg-surface-container hover:bg-surface-container-high text-[11px] text-on-surface-variant whitespace-nowrap border border-outline-variant/20 transition-colors cursor-pointer"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Attachment Pill if Selected */}
      {attachedFile && (
        <div className="px-4 py-1.5 bg-purple-500/10 border-t border-purple-500/20 flex items-center justify-between text-xs text-purple-700 dark:text-purple-300">
          <div className="flex items-center gap-2 truncate">
            <span className="material-symbols-outlined text-[15px]">attachment</span>
            <span className="font-mono font-semibold truncate">{attachedFile.name}</span>
            <span className="text-[10px] opacity-70">({Math.round(attachedFile.size / 1024)} KB)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setAttachedFile(null);
              setAttachedText(null);
            }}
            className="hover:text-rose-500 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* Chat Input Bar */}
      <form
        onSubmit={handleSendMessage}
        className="p-3 bg-surface-container-low/90 dark:bg-[#141418] border-t border-outline-variant/20 flex items-center gap-2 shrink-0"
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-9 h-9 rounded-xl bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-purple-600 transition-colors cursor-pointer shrink-0"
          title="Attach code file, log, or prompt"
        >
          <span className="material-symbols-outlined text-[18px]">attach_file</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".py,.ts,.js,.jsx,.tsx,.json,.md,.txt,.sql,.cpp,.java,.c,.h,.pdf"
          className="hidden"
          onChange={handleFileAttach}
        />

        <input
          type="text"
          value={userInput}
          onChange={(e) => setUserInput(e.target.value)}
          placeholder="Ask any question, conceptual doubt, formula derivation, or paste code..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-surface-container text-xs text-on-surface placeholder:text-on-surface-variant/60 border border-outline-variant/20 focus:outline-purple-500 focus:bg-surface-container-lowest"
        />

        <button
          type="submit"
          disabled={(!userInput.trim() && !attachedFile) || isAiTyping}
          className="w-10 h-10 rounded-xl bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-md shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]">send</span>
        </button>
      </form>
    </div>
  );
};

export default DoubtRoomPanel;

