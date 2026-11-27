import React, {useEffect, useRef, useState} from 'react';
import {api} from '../../lib/api';
import {RecoveryForm} from './RecoveryForm';
import AuthBackdrop from './AuthBackdrop';

type Result={status:string;message?:string;accessToken?:string;destination?:string};
export function EmailActionPage(){
 const [initial]=useState(()=>new URLSearchParams(location.hash.slice(1)||location.search.slice(1)));
 const query=new URLSearchParams(location.search);
 const portal=query.get('portal')||(location.pathname.startsWith('/super-admin')?'super-admin':location.pathname.startsWith('/staff')?'staff':'student');
 const [kind,setKind]=useState(initial.get('type')||'recovery');
 const [email,setEmail]=useState(query.get('email')||'');
 const [code,setCode]=useState('');
 const [error,setError]=useState(initial.get('error_description')||'');
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [passwordToken,setPasswordToken]=useState<string|null>(null);
 const once=useRef(false);
 const destination=portal==='super-admin'?'/super-admin':portal==='staff'?'/staff':'/';
 const finish=(r:Result)=>{if(r.status==='password_required')setPasswordToken(r.accessToken!);else if(r.status==='confirmation_pending')setMessage(r.message||'Check your other inbox to complete confirmation.');else {localStorage.setItem('celtm_app_view',portal==='student'?'dashboard':'institution');location.replace(r.destination||destination);}};
 useEffect(()=>{
  if(once.current)return;once.current=true;
  // Remove credentials from the address bar immediately; keep only in component memory.
  history.replaceState(null,'',location.pathname+'?portal='+portal);
  if(initial.get('error'))return;
  const token=initial.get('access_token');
  if(token && ['recovery','invite'].includes(kind)){setPasswordToken(token);return;}
  const hash=initial.get('token_hash');
  if(!token&&!hash)return;
  setBusy(true);
  const request=hash?api<Result>('/auth/email/verify',{method:'POST',body:JSON.stringify({type:kind,tokenHash:hash,portal})}):api<Result>('/auth/email/session',{method:'POST',body:JSON.stringify({accessToken:token,refreshToken:initial.get('refresh_token'),portal})});
  void request.then(finish).catch(e=>setError(e.message)).finally(()=>setBusy(false));
 },[]);
 if(passwordToken)return <RecoveryForm token={passwordToken} onDone={()=>{localStorage.setItem('celtm_app_view','login');location.replace(destination);}}/>;
 const send=async()=>{setBusy(true);setError('');try{
   const path=kind==='recovery'?(portal==='super-admin'?'/super-admin/recover':'/auth/recover'):kind==='email'?'/auth/otp':'/auth/email/resend';
   if(kind==='invite')throw new Error('Ask your institution to resend the invitation.');
   const r=await api<{message:string}>(path,{method:'POST',body:JSON.stringify({email,portal,type:kind})});setMessage(r.message);
 }catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 return <AuthBackdrop><main className="relative z-10 min-h-screen flex items-center justify-center p-6"><form className="max-w-sm w-full p-7 rounded-[2rem] bg-white text-slate-900 shadow-xl space-y-4" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{finish(await api<Result>('/auth/email/verify',{method:'POST',body:JSON.stringify({type:kind,email,token:code,portal})}));}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
 <h1 className="text-2xl font-bold">Verify your email</h1><p className="text-sm text-slate-500">Use the code or link from the email for this action.</p>
 <label className="block">Email action<select className="auth-input" value={kind} onChange={e=>{setKind(e.target.value);setCode('');setMessage('');}}><option value="recovery">Reset password</option><option value="signup">Confirm signup</option><option value="email">Sign in with code</option><option value="email_change">Confirm email change</option><option value="invite">Accept invitation</option></select></label>
 <label className="block">Email<input required type="email" autoComplete="email" className="auth-input" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label className="block">Verification code<input required autoComplete="one-time-code" inputMode="numeric" maxLength={64} className="auth-input" value={code} onChange={e=>setCode(e.target.value.trim())}/></label>
 {error&&<p role="alert" className="text-red-700">{error}</p>}{message&&<p role="status">{message}</p>}
 <button disabled={busy} className="w-full p-3 rounded-2xl bg-purple-600 text-white">{busy?'Please wait...':'Verify code'}</button>
 <button type="button" disabled={busy||!email} onClick={()=>void send()} className="text-sm text-purple-700">Send a new email</button>
 <a className="block text-sm" href={destination}>Back to sign in</a>
 </form></main></AuthBackdrop>;
}
