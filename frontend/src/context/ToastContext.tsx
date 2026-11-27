import React, { createContext, useContext, useState, useCallback } from 'react';

export type ToastType = 'success' | 'info' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Floating Toast Notification Container */}
      <div
        aria-live="polite"
        className="fixed top-20 right-4 sm:right-6 z-[99999] flex flex-col gap-2.5 max-w-md pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            onClick={() => removeToast(toast.id)}
            className={`pointer-events-auto flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl backdrop-blur-xl border text-xs sm:text-sm font-semibold transition-all transform animate-tab-fade cursor-pointer hover:opacity-90 ${
              toast.type === 'error'
                ? 'bg-rose-950/95 border-rose-500/50 text-rose-100 shadow-rose-950/50'
                : toast.type === 'info'
                ? 'bg-blue-950/95 border-blue-500/50 text-blue-100 shadow-blue-950/50'
                : 'bg-gradient-to-r from-purple-950/95 to-[#1f0d3d]/95 border-purple-500/50 text-white shadow-purple-950/60'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[20px] shrink-0 ${
                toast.type === 'error'
                  ? 'text-rose-400'
                  : toast.type === 'info'
                  ? 'text-blue-400'
                  : 'text-emerald-400'
              }`}
            >
              {toast.type === 'error' ? 'error' : toast.type === 'info' ? 'info' : 'check_circle'}
            </span>
            <span className="leading-snug">{toast.message}</span>
            <span className="material-symbols-outlined text-[16px] ml-auto opacity-60 hover:opacity-100 shrink-0">
              close
            </span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

