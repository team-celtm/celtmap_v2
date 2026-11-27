import {useState} from 'react';
import {api} from '../../lib/api';
export function RecoveryForm({token,onDone}:{token:string;onDone:()=>void}){
 const [nonce,setNonce]=useState('');const [notice,setNotice]=useState('');const [password,setPassword]=useState('');const [confirm,setConfirm]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 return <main className="min-h-screen flex items-center justify-center bg-background text-on-surface p-6"><form className="max-w-sm w-full p-6 rounded-3xl bg-surface-container space-y-4" onSubmit={async e=>{e.preventDefault();if(password!==confirm){setError('Passwords must match.');return;}setBusy(true);setError('');try{await api('/auth/password',{method:'POST',body:JSON.stringify({password,accessToken:token,nonce:nonce||undefined})});onDone();}catch(e){setError(e instanceof Error?e.message:'Reset failed');}finally{setBusy(false);}}}>
 <h1 className="text-xl font-bold">Choose a new password</h1>
 <label className="block">New password<input required type="password" minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="w-full p-3 rounded-xl bg-surface-container-lowest" /></label>
 <label className="block">Confirm password<input required type="password" minLength={8} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} className="w-full p-3 rounded-xl bg-surface-container-lowest" /></label>
 <button type="button" disabled={busy} className="text-sm text-purple-600" onClick={async()=>{setBusy(true);setError('');try{const r=await api<{message:string}>('/auth/reauthenticate',{method:'POST',body:JSON.stringify({accessToken:token})});setNotice(r.message);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>Send reauthentication code if required</button>
 <label className="block">Reauthentication code (if requested)<input autoComplete="one-time-code" inputMode="numeric" value={nonce} onChange={e=>setNonce(e.target.value.trim())} className="w-full p-3 rounded-xl bg-surface-container-lowest" /></label>
 {notice && <p role="status">{notice}</p>}
 {error && <p role="alert">{error}</p>}<button disabled={busy} className="px-4 py-2 bg-purple-600 text-white rounded-full">{busy?'Saving?':'Save password'}</button>
 </form></main>;
}
