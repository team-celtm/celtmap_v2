import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api } from "../lib/api";
import { useAuth, Account } from "./AuthContext";
export interface DimensionReading {
  readinessScore: number; confidence: string; coverageMet: boolean; uniqueQuestions: number; reviewedWork: number;
  id: string;
  name: string;
  score: number | null;
  provisional: number;
  target: number;
  gap: number;
  observations: number;
}
export interface Evidence {
  id: string;
  kind: string;
  title: string;
  url: string | null;
  file_id: string | null;
  status: string;
  created_at: string;
  signals: Record<string, any>;
  score?: number;
  ats_breakdown?: {
    technical: number;
    structure: number;
    impact: number;
    alignment: number;
  };
}
export interface Career {
  id: string;
  name: string;
  description: string;
  requirements: Record<string, number>;
}
export interface Assessment {
  question_count: number;
  id: string;
  title: string;
  description: string;
  dimension: string;
  duration_minutes: number;
  attempt_limit: number;
  sample_key: string | null;
  mode: string;
}
export interface AttemptSummary {
  id: string;
  assessment_id: string;
  title: string;
  status: string;
  score: number | null;
  started_at: string;
  deadline: string;
  submitted_at: string | null;
  feedback_released: boolean;
  mode: string;
  sample_key: string | null;
}
export interface Exercise {
  id: string;
  title: string;
  description: string;
  dimension: string;
  estimated_minutes: number;
  rubric: string[];
  sample_key: string | null;
}
export interface PracticeSubmission {
  id: string;
  exercise_id: string;
  title: string;
  body: string;
  url: string | null;
  status: string;
  score: number | null;
  feedback: string;
  created_at: string;
}
export interface Publication {
  requirements?: Record<string,number>;
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  created_at: string;
  saved: boolean;
  class_id?: string | null;
  class_name?: string | null;
  author_name?: string | null;
  author_email?: string | null;
  dimension?: string | null;
}
export interface Guidance {
  status: string;
  content: {
    summary?: string;
    recommendations?: { exerciseId: string; reason: string }[];
    evidenceInsights?: {
      evidenceId: string;
      summary: string;
      limitation: string;
    }[];
  };
}
export interface PortalData {
  aiGuidance?: Guidance;
  learningSuggestions: {
    id: string;
    title: string;
    url: string;
    reason: string;
  }[];
  profile: Account;
  institution: string;
  unlocked: boolean;
  careers: Career[];
  evidence: Evidence[];
  dimensions: DimensionReading[];
  fit: number | null;
  assessments: Assessment[];
  attempts: AttemptSummary[];
  practice: Exercise[];
  practiceSubmissions: PracticeSubmission[];
  roadmapProgress: { exercise_id: string; status: string }[];
  publications: Publication[];
  scoringVersion: string;
  scoringNote: string;
}

const Context = createContext<{
  data: PortalData | null;
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  preloadedAbl: any | null;
  setPreloadedAbl: (data: any | null) => void;
} | null>(null);

export function LearnerProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [data, setData] = useState<PortalData | null>(null);
  const [guidance, setGuidance] = useState<Guidance>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [preloadedAbl, setPreloadedAbl] = useState<any | null>(null);
  const uid = useRef(user?.id);
  const pending = useRef<{ id: string; promise: Promise<void> } | null>(null);
  uid.current = user?.id;

  const reload = useCallback(async () => {
    if (!user || user.role !== "student") {
      setData(null);setGuidance(undefined);setError("");
      return;
    }
    if (pending.current?.id === user.id) return pending.current.promise;
    const request = (async () => {
      setLoading(true);
      try {
        const d = await api<PortalData>("/learner");
        if (uid.current === user.id) {setData(d);setError("");}
      } catch(e) {
        if(uid.current===user.id)setError(e instanceof Error?e.message:"Unable to load your data. Please retry.");
        throw e;
      } finally {
        if (uid.current === user.id) setLoading(false);
        if (pending.current?.id === user.id) pending.current = null;
      }
    })();
    pending.current = { id: user.id, promise: request };
    return request;
  }, [user?.id, user?.role]);

  useEffect(() => {
    setData(null);setGuidance(undefined);setError("");
    void reload().catch(() => {});
  }, [reload]);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let count = 0;
    setGuidance(undefined);
    if (user?.role === "student" && data?.profile.id === user.id && data?.unlocked) {
      const load = async () => {
        try {
          const result = await api<Guidance>("/ai/guidance", {
            method: "POST",
          });
          if (cancelled) return;
          setGuidance(result);
          if (result.status === "pending" && count++ < 20)
            timer = setTimeout(() => void load(), 6000);
        } catch {
          if (!cancelled) setGuidance({ status: "failed", content: {} });
        }
      };
      void load();
    }
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [data, user?.id]);
  useEffect(() => {
    if (user?.role === "student") {
      api<any>("/abl/session")
        .then((res) => setPreloadedAbl(res))
        .catch(() => {});
    } else {
      setPreloadedAbl(null);
    }
  }, [user?.id, user?.role]);

  return (
    <Context.Provider
      value={{
        data: data && user?.role === "student" && data.profile.id === user.id ? { ...data, aiGuidance: guidance } : null,
        loading,
        error,
        reload,
        preloadedAbl,
        setPreloadedAbl,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useLearner() {
  const value = useContext(Context);
  if (!value) throw new Error("LearnerProvider missing");
  return value;
}
