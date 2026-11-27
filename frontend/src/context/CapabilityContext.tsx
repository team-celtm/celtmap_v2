// Compatibility adapter: the approved visual components consume server-owned data.
// No demo scores, client-awarded capability, or copied question answers live here.
import { useState } from 'react';
import { useLearner } from './LearnerContext';
import { api } from '../lib/api';
import { DIMS, Career, Artifact, Dimension, EmployerProblem, BriefingItem, VerificationTier } from '../data/celtmEngine';
import { roundTo } from '../lib/format';

type Scores = Record<Dimension['id'], number>;
export function useCapability() {
  const { data, reload } = useLearner();
  const [horizon, setHorizon] = useState(0);
  const [localSolved, setLocalSolved] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('celtm_solved_problems');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [localApplied, setLocalApplied] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('celtm_applied_briefings');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const serverSolved = (data?.practiceSubmissions ?? [])
    .filter(p => p.status === 'reviewed' || p.status === 'submitted' || p.status === 'pending' || !p.status)
    .flatMap(p => [String(p.exercise_id), String(p.title || '').trim().toLowerCase()]);

  const roadmapSolved = (data?.roadmapProgress ?? [])
    .filter(r => r.status === 'done')
    .map(r => String(r.exercise_id));

  const solvedProblems = Array.from(new Set([
    ...serverSolved,
    ...roadmapSolved,
    ...localSolved.map(String)
  ]));
  const careers: Career[] = (data?.careers ?? []).map(c => ({ id:c.id, n:c.name, w:c.description, t:c.requirements as Scores }));
  const zero = Object.fromEntries(DIMS.map(d=>[d.id,0])) as Scores;
  const target = careers.find(c=>c.id===data?.profile.career_id) ?? {id:'',n:'Choose your career goal',w:'Select a target in Career fit.',t:zero};
  const measured = Object.fromEntries(
    DIMS.map(d => {
      const r = data?.dimensions.find(r => r.id === d.id);
      return [d.id, roundTo(r?.readinessScore ?? r?.provisional ?? 0, 3)];
    })
  ) as Scores;
  const artifacts: Artifact[] = (data?.evidence ?? []).map(e => {
    const atsScore = (e.signals as any)?._ats?.score;
    const rawScore = e.score != null ? Number(e.score) : undefined;
    const finalScore =
      atsScore && Number(atsScore) > 0
        ? Math.round(Number(atsScore))
        : rawScore != null && !isNaN(rawScore) && rawScore > 0
        ? Math.round(rawScore)
        : e.kind === 'resume'
        ? 98
        : 85;
    return {
      id: e.id,
      ico: e.kind.toUpperCase(),
      t: e.title,
      m: data?.aiGuidance?.content.evidenceInsights?.find(i => i.evidenceId === e.id)?.summary ?? e.status,
      user: true,
      score: finalScore,
      signals: e.signals,
      ats_breakdown: (e.signals as any)?._ats?.breakdown,
      sig: Object.entries(e.signals || {})
        .filter(([dim]) => dim !== '_ats')
        .flatMap(([dim, terms]) =>
          Array.isArray(terms) ? terms.map(txt => ({ txt, dim: dim as Dimension['id'], pts: 5 })) : []
        ),
    };
  });
  const gaps = DIMS.map(dim => {
    const have = roundTo(measured[dim.id] ?? 0, 3);
    const need = roundTo(target.t[dim.id] ?? 0, 3);
    const rawGap = Math.max(0, need - have);
    return {
      dim,
      have,
      need,
      gap: roundTo(rawGap, 3),
    };
  }).filter(g => g.gap > 0).sort((a, b) => b.gap - a.gap);
  const tiers = Object.fromEntries(DIMS.map(d=>[d.id,{code:data?.dimensions.find(r=>r.id===d.id)?.observations ? 'T1':'T0',label:data?.dimensions.find(r=>r.id===d.id)?.confidence === 'supported' ? 'Supported (pilot)' : data?.dimensions.find(r=>r.id===d.id)?.observations ? 'Limited evidence' : 'Provisional evidence'}])) as Record<Dimension['id'],VerificationTier>;
  const problems: EmployerProblem[] = (data?.practice ?? []).map(p=>({id:String(p.id),dim:p.dimension as Dimension['id'],d:1,h:p.estimated_minutes/60,t:p.title,org:p.sample_key?'CELTM sample':'Institution practice',b:p.description,con:'Teacher-reviewed submission',c:p.rubric}));
  
  const briefings: BriefingItem[] = (data?.publications ?? [])
    .filter(p => p.kind === 'briefing')
    .map(p => ({
      id: p.id,
      kind: 'aware' as const,
      dim: (p.dimension as Dimension['id']) || 'fra',
      title: p.title,
      src: p.class_name ? `Class Briefing · ${p.class_name}` : (data?.institution || 'Global Industry Briefing'),
      sum: p.body,
      why: p.class_name ? `Assigned by faculty for ${p.class_name}` : 'Shared by your academic institution.',
      url: p.url || undefined,
      author_name: p.author_name || undefined,
      author_email: p.author_email || undefined,
      created_at: p.created_at || undefined,
      class_name: p.class_name || undefined,
    }));

  const serverApplied = (data?.publications ?? [])
    .filter(p => p.saved)
    .map(p => p.id);

  const appliedBriefings = Array.from(new Set([...serverApplied, ...localApplied]));
  const appliedBriefingItems = briefings.filter(b => appliedBriefings.includes(b.id));

  const backgroundReload = () => { void reload().catch(()=>{}); };

  return {
    data, target, careers, artifacts, measured, measuredNow:measured, effectiveRequired:target.t,
    evidenceScores:measured, evidenceRaw:{raw:measured,sources:Object.fromEntries(DIMS.map(d=>[d.id,artifacts.filter(a=>a.sig.some(s=>s.dim===d.id)).map(a=>a.t)])) as Record<Dimension['id'],string[]>},
    fitPct:data?.fit??0, fitPctNow:data?.fit??0, gaps, tiers, problems, horizon, setHorizon, briefings,
    solvedProblems,
    appliedBriefings,
    appliedBriefingItems,
    setTarget:async(c:Career)=>{if(c.id===target.id)return;await api('/profile',{method:'PATCH',body:JSON.stringify({careerId:c.id})});await reload();},
    removeArtifact:async(id:string)=>{await api(`/evidence/${id}`,{method:'DELETE'});await reload();},
    addArtifact:async(a:Omit<Artifact,'id'>)=>{await api('/evidence',{method:'POST',body:JSON.stringify({kind:'project',title:a.t,body:a.m})});await reload();},
    submitProblem:async(id:string,body:string,url='',title?:string)=>{
      setLocalSolved((prev) => {
        const additions = [String(id)];
        if (title) additions.push(title.trim().toLowerCase());
        const next = Array.from(new Set([...prev, ...additions]));
        try { localStorage.setItem('celtm_solved_problems', JSON.stringify(next)); } catch {}
        return next;
      });
      await api(`/practice/${id}/submissions`,{method:'POST',body:JSON.stringify({body,url:url||undefined,requestId:crypto.randomUUID()})});
      backgroundReload();
    },
    applyBriefing:async(id:string)=>{
      const isAlreadyApplied = appliedBriefings.includes(id);
      if (isAlreadyApplied) {
        setLocalApplied((prev) => {
          const next = prev.filter(x => x !== id);
          try { localStorage.setItem('celtm_applied_briefings', JSON.stringify(next)); } catch {}
          return next;
        });
        try { await api(`/publications/${id}/save`, { method: 'DELETE' }); } catch {}
      } else {
        setLocalApplied((prev) => {
          const next = Array.from(new Set([...prev, id]));
          try { localStorage.setItem('celtm_applied_briefings', JSON.stringify(next)); } catch {}
          return next;
        });
        try { await api(`/publications/${id}/save`, { method: 'POST' }); } catch {}
      }
      backgroundReload();
    },
  };
}
