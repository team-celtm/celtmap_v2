/**
 * CELTM Capability & Skill Decay Engine
 * Ported from simpler v2 draft with mathematical precision:
 * - 6 Orthogonal Capability Dimensions with half-lives and market drift
 * - Saturated evidence curve scoring: 94 * (1 - e^(-raw / 78))
 * - Skill decay half-life equation: DECAY_FLOOR + (1 - DECAY_FLOOR) * (0.5)^(t / hl)
 * - Two-plate registration overlap & gap analysis
 * - 12 Employer-contributed problem statements
 * - 8 Adaptive gap-targeted assessment questions across 3 cognitive layers
 * - 11 Weekly market briefings
 */

export interface Dimension {
  id: 'ai' | 'sys' | 'dat' | 'fra' | 'com' | 'del';
  n: string; // Name
  s: string; // Short code
  hl: number; // Half-life in months
  drift: number; // Market drift rate in points per month
  age0: number; // Base recency in months
}

export const DIMS: Dimension[] = [
  { id: 'ai', n: 'Applied AI Fluency', s: 'AIF', hl: 9, drift: 2.1, age0: 4 },
  { id: 'sys', n: 'Systems & Engineering Craft', s: 'SYS', hl: 26, drift: 0.7, age0: 9 },
  { id: 'dat', n: 'Data Reasoning', s: 'DAT', hl: 30, drift: 0.55, age0: 12 },
  { id: 'fra', n: 'Problem Framing', s: 'FRA', hl: 44, drift: 0.3, age0: 7 },
  { id: 'com', n: 'Communication & Influence', s: 'COM', hl: 60, drift: 0.15, age0: 14 },
  { id: 'del', n: 'Delivery & Ownership', s: 'DEL', hl: 48, drift: 0.25, age0: 10 },
];

export const getDimension = (id: string): Dimension =>
  DIMS.find((d) => d.id === id) || DIMS[0];

export interface EvidenceSignal {
  txt: string;
  dim: Dimension['id'];
  pts: number;
}

export interface Artifact {
  id: string;
  ico: string;
  t: string; // Title
  m: string; // Metadata/description
  sig: EvidenceSignal[];
  user?: boolean;
  score?: number;
  signals?: Record<string, any>;
  ats_breakdown?: {
    technical: number;
    structure: number;
    impact: number;
    alignment: number;
  };
}

export const INITIAL_SAMPLES: Artifact[] = [];

export interface Career {
  id: string;
  n: string; // Name
  w: string; // What it does
  t: Record<Dimension['id'], number>; // Target requirements
}

export const CAREERS: Career[] = [];

export interface QuizQuestion {
  id: string;
  d: Dimension['id'];
  layer: string;
  stem: string;
  ctx: string;
  o: [string, number][]; // [optionText, score]
}

export const QUESTIONS: QuizQuestion[] = [];

export interface EmployerProblem {
  id: string;
  dim: Dimension['id'];
  also?: Dimension['id'];
  d: number; // Difficulty (1 to 3)
  h: number; // Estimated hours
  t: string; // Title
  org: string; // Organization
  b: string; // Brief description
  con: string; // Constraint
  c: string[]; // Passing criteria
}

export const EMPLOYER_PROBLEMS: EmployerProblem[] = [];

export interface BriefingItem {
  id: string;
  kind: 'bar' | 'gap' | 'aware';
  dim: Dimension['id'];
  delta?: number;
  hours?: number;
  title: string;
  src: string;
  sum: string;
  why: string;
  url?: string;
  author_name?: string;
  author_email?: string;
  created_at?: string;
  class_name?: string;
}

export const BRIEFINGS: BriefingItem[] = [];

/* =========================================================================
   MATHEMATICAL SCORING & DECAY ALGORITHMS
   ========================================================================= */

export const DECAY_FLOOR = 0.44;

export const clamp = (v: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, v));

/**
 * Computes raw capability points credited from active evidence artifacts
 */
export const calculateEvidenceRaw = (
  artifacts: Artifact[]
): { raw: Record<Dimension['id'], number>; sources: Record<Dimension['id'], string[]> } => {
  const raw: Record<Dimension['id'], number> = { ai: 0, sys: 0, dat: 0, fra: 0, com: 0, del: 0 };
  const sources: Record<Dimension['id'], string[]> = { ai: [], sys: [], dat: [], fra: [], com: [], del: [] };

  artifacts.forEach((art) => {
    art.sig.forEach((sig) => {
      raw[sig.dim] += sig.pts;
      if (!sources[sig.dim].includes(art.t)) {
        sources[sig.dim].push(art.t);
      }
    });
  });

  return { raw, sources };
};

/**
 * Saturated logarithmic evidence curve: 94 * (1 - e^(-raw / 78))
 */
export const calculateEvidenceScore = (
  raw: Record<Dimension['id'], number>
): Record<Dimension['id'], number> => {
  const scores: Record<Dimension['id'], number> = { ai: 0, sys: 0, dat: 0, fra: 0, com: 0, del: 0 };
  DIMS.forEach((d) => {
    scores[d.id] = Math.round(94 * (1 - Math.exp(-raw[d.id] / 78)));
  });
  return scores;
};

/**
 * Half-life decay curve calculation
 */
export const decayCurve = (dim: Dimension, months: number): number => {
  return DECAY_FLOOR + (1 - DECAY_FLOOR) * Math.pow(0.5, Math.max(0, months) / dim.hl);
};

export const decayMultiplier = (dimId: Dimension['id'], horizonMonths: number): number => {
  const dim = getDimension(dimId);
  return decayCurve(dim, dim.age0 + horizonMonths) / decayCurve(dim, dim.age0);
};

/**
 * Computes combined measured score per dimension:
 * base = evidence * 0.55 + assessment * 0.45 + boosts
 */
export const calculateMeasuredScores = (
  evidenceScores: Record<Dimension['id'], number>,
  quizScores: Partial<Record<Dimension['id'], number>>,
  solvedProblemBoosts: Record<Dimension['id'], number>
): Record<Dimension['id'], number> => {
  const measured: Record<Dimension['id'], number> = { ai: 0, sys: 0, dat: 0, fra: 0, com: 0, del: 0 };

  DIMS.forEach((d) => {
    const qScore = quizScores[d.id];
    const base = qScore != null ? evidenceScores[d.id] * 0.55 + qScore * 0.45 : evidenceScores[d.id] * 0.9;
    const boost = solvedProblemBoosts[d.id] || 0;
    measured[d.id] = clamp(Math.round(base + boost), 0, 99);
  });

  return measured;
};

/**
 * Two-Plate Registration Fit % calculation
 */
export const calculateFitPercentage = (
  measured: Record<Dimension['id'], number>,
  required: Record<Dimension['id'], number>
): number => {
  const dimensions = DIMS.filter(d => required[d.id] > 0);
  if (!dimensions.length) return 0;
  return Math.round(dimensions.reduce((sum, d) => sum + Math.min(1, (measured[d.id] || 0) / required[d.id]), 0) / dimensions.length * 100);
};

export interface GapInfo {
  dim: Dimension;
  gap: number;
  need: number;
  have: number;
}

export const calculateGaps = (
  measured: Record<Dimension['id'], number>,
  required: Record<Dimension['id'], number>
): GapInfo[] => {
  return DIMS.map((d) => {
    const need = Math.round(((required[d.id] || 0) + Number.EPSILON) * 1000) / 1000;
    const have = Math.round(((measured[d.id] || 0) + Number.EPSILON) * 1000) / 1000;
    const rawGap = Math.max(0, need - have);
    const gap = Math.round((rawGap + Number.EPSILON) * 1000) / 1000;
    return {
      dim: d,
      gap,
      need,
      have,
    };
  })
    .filter((g) => g.gap > 0)
    .sort((a, b) => b.gap * b.need - a.gap * a.need);
};

export interface VerificationTier {
  code: 'T0' | 'T1' | 'T2';
  label: string;
}

export const getVerificationTier = (
  sourcesCount: number,
  isTested: boolean
): VerificationTier => {
  if (isTested && sourcesCount >= 2) return { code: 'T2', label: 'Simulation verified' };
  if (sourcesCount >= 2) return { code: 'T1', label: 'Evidence verified' };
  if (isTested || sourcesCount === 1) return { code: 'T1', label: sourcesCount ? 'Single source' : 'Assessment only' };
  return { code: 'T0', label: 'Not evidenced' };
};

export interface RoleItem {
  id: string;
  n: string; // Role Title
  c: string; // Company / Location / Comp
  need: Partial<Record<Dimension['id'], number>>;
  open?: boolean;
  why?: string;
}

export const ROLES: RoleItem[] = [];
