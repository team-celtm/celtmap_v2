import { useState } from "react";
export const card =
  "rounded-[2rem] border border-outline-variant/30 bg-surface-container-lowest p-6 shadow-xs";
export const field =
  "w-full rounded-xl border border-outline-variant/30 bg-surface-container p-3 text-on-surface";
export const button =
  "rounded-full bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed";
export function Page({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="max-w-[1450px] mx-auto space-y-6 pb-12 text-on-surface">
      <header>
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        {description && (
          <p className="mt-2 text-sm text-on-surface-variant">{description}</p>
        )}
      </header>
      {children}
    </div>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="p-5 rounded-2xl bg-surface-container text-sm text-on-surface-variant">
      {children}
    </p>
  );
}
export function useOperation() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const run = async (task: () => Promise<unknown>, success = "Saved.") => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await task();
      setMessage(success);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    run,
    notice: (
      <>
        {error && (
          <p role="alert" className="p-3 rounded-xl bg-red-500/10 text-red-600">
            {error}
          </p>
        )}
        {message && (
          <p
            role="status"
            className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600"
          >
            {message}
          </p>
        )}
      </>
    ),
  };
}
export function when(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString() : "Not yet";
}
