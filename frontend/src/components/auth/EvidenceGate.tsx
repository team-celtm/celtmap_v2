import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useNavigation } from "../../context/NavigationContext";
import { useAuth } from "../../context/AuthContext";
import { button } from "../ui/PortalUI";
export function EvidenceGate() {
  const { setActiveTab, navigateToLanding } = useNavigation();
  const { logout } = useAuth();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.querySelector("button")?.focus();
  }, []);
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-background/50 backdrop-blur-sm p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="evidence-gate-title"
      ref={panel}
      onKeyDown={(e) => {
        if (e.key === "Tab") {
          const buttons = panel.current?.querySelectorAll("button");
          if (!buttons) return;
          const first = buttons[0],
            last = buttons[buttons.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }}
    >
      <section className="max-w-md w-full rounded-[2rem] border border-outline-variant/30 bg-surface-container-lowest shadow-2xl p-8 text-center space-y-5">
        <span className="material-symbols-outlined text-5xl text-purple-600">
          lock_open
        </span>
        <h2 id="evidence-gate-title" className="text-2xl font-bold">
          Add evidence to unlock all features of CELTM
        </h2>
        <p className="text-sm text-on-surface-variant">
          Upload your resume or add a profile link and choose your career goal.
          Your dashboard will then reflect your own evidence and activity.
        </p>
        <button
          className={`${button} w-full`}
          onClick={() => setActiveTab("evidence-intake")}
        >
          Add evidence
        </button>
        <button
          className="text-sm text-on-surface-variant"
          onClick={() => void logout().then(navigateToLanding)}
        >
          Sign out
        </button>
      </section>
    </div>,
    document.body,
  );
}
