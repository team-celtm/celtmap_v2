import {useEffect,useRef,useState} from 'react';
import {api} from '../lib/api';
import {useLearner} from '../context/LearnerContext';
export interface Attempt {
  id:string;assessmentId:string;title:string;status:string;deadline:string;score:number|null;feedbackReleased:boolean;
  answers:Record<string,number|string>;questions:{id:string;stem:string;options:string[];dimension:string;type?:string;correct?:number|string;explanation?:string}[];
}
export function useAssessmentSession(){
  const {reload}=useLearner();
  const [attempt,setAttempt]=useState<Attempt|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[now,setNow]=useState(Date.now());
  const current=useRef(attempt),pending=useRef<Record<string,number|string>>({}),saving=useRef(false),submitting=useRef(false),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const lastExpiryTry=useRef(0);
  current.current=attempt;
  const refresh=()=>{void reload().catch(()=>{});};
  const drain=async()=>{
    if(saving.current||submitting.current||!current.current||!Object.keys(pending.current).length)return;
    const a=current.current;if(a.status!=='in_progress')return;
    saving.current=true;const batch=pending.current;pending.current={};let succeeded=false;
    try{
      const saved=await api<Attempt>(`/attempts/${a.id}/answers`,{method:'POST',keepalive:true,body:JSON.stringify({answers:batch})});
      succeeded=true;
      if(current.current?.id===a.id&&!submitting.current){
        if(saved.status!=='in_progress'){current.current=saved;setAttempt(saved);pending.current={};refresh();}
        setNotice(Object.keys(pending.current).length?'Saving...':'All answers saved');
      }
    }catch(e){pending.current={...batch,...pending.current};setNotice((e as Error).message+' Your selections are retained; retry saving or submit.');}
    finally{saving.current=false;if(succeeded&&Object.keys(pending.current).length)void drain();}
  };
  useEffect(()=>{const t=setInterval(()=>{if(current.current?.status==='in_progress')setNow(Date.now());void drain();},1000);return()=>{clearInterval(t);if(timer.current)clearTimeout(timer.current);void drain();};},[]);
  useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(saving.current||Object.keys(pending.current).length){e.preventDefault();}};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[]);
  const choose=(id:string,value:number|string)=>{
    const a=current.current;if(!a||a.status!=='in_progress'||submitting.current)return;
    const next={...a,answers:{...a.answers,[id]:value}};current.current=next;setAttempt(next);pending.current[id]=value;setNotice('Saving...');
    if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>void drain(),350);
  };
  const open=async(id:string,resume=false,isReattempt=false)=>{
    if(busy)return false;if(saving.current){setNotice('Finishing your answer save. Please try again.');return false;}await drain();if(Object.keys(pending.current).length){setNotice('Save your pending answers before opening another assessment.');return false;}setBusy(true);setNotice(isReattempt?'Starting fresh reattempt...':'Loading assessment...');
    try{
      const url=resume?`/attempts/${id}`:`/assessments/${id}/start${isReattempt?'?reattempt=true':''}`;
      const a=await api<Attempt>(url,resume?{}:{method:'POST'});
      pending.current={};current.current=a;setAttempt(a);setNotice('');return true;
    }
    catch(e){setNotice((e as Error).message);return false;}finally{setBusy(false);}
  };
  const submit=async()=>{
    const a=current.current;if(!a||submitting.current)return;
    submitting.current=true;setBusy(true);setNotice('Submitting...');
    if(timer.current)clearTimeout(timer.current);
    try{const saved=await api<Attempt>(`/attempts/${a.id}/submit`,{method:'POST',body:JSON.stringify({answers:a.answers})});pending.current={};current.current=saved;setAttempt(saved);setNotice(saved.feedbackReleased?`Submitted. Score: ${saved.score}%`:'Submitted. Awaiting feedback release.');refresh();}
    catch(e){setNotice((e as Error).message+' Your selections are retained. Retry submission.');}
    finally{submitting.current=false;setBusy(false);}
  };
  const exit=async()=>{
    const a=current.current;if(submitting.current)return;
    submitting.current=true;setBusy(true);
    if(timer.current)clearTimeout(timer.current);
    try{
      if(a&&a.status==='in_progress'){
        const saved=await api<Attempt>(`/attempts/${a.id}/exit`,{method:'POST',body:JSON.stringify({answers:a.answers})});
        pending.current={};current.current=saved;setAttempt(saved);setNotice('Exam session exited and recorded.');
      }else{
        await api('/attempts/exit-active',{method:'POST'}).catch(()=>{});
      }
      refresh();
    }catch{
      try{await api('/attempts/exit-active',{method:'POST'}).catch(()=>{});refresh();}catch{}
    }finally{submitting.current=false;setBusy(false);}
  };
  useEffect(()=>{if(attempt?.status==='in_progress'&&Date.parse(attempt.deadline)<=now&&!busy&&now-lastExpiryTry.current>10000){lastExpiryTry.current=now;void submit();}},[now,attempt?.status]);
  useEffect(()=>{const report=()=>{const a=current.current;if(document.hidden&&a?.status==='in_progress')void api(`/attempts/${a.id}/events`,{method:'POST',body:JSON.stringify({kind:'hidden'})}).catch(()=>{});};document.addEventListener('visibilitychange',report);return()=>document.removeEventListener('visibilitychange',report);},[]);
  return {attempt,busy,notice,choose,open,submit,exit,remaining:attempt?Math.max(0,Math.ceil((Date.parse(attempt.deadline)-now)/1000)):0};
}
