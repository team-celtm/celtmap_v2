import { useState } from 'react';
import { api } from '../../lib/api';
import { useStaff } from '../../context/StaffContext';

export function ClassroomSetup() {
  const {classes,staffUser,reload}=useStaff();
  const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false);
  const [name,setName]=useState(''); const [code,setCode]=useState('');
  const [email,setEmail]=useState(''); const [role,setRole]=useState('student');
  const [member,setMember]=useState(''); const [classId,setClassId]=useState('');
  if(staffUser.role!=='admin')return null;
  const save=async(path:string,body:unknown,success:string)=>{
    setBusy(true);setMessage('');
    try{await api(path,{method:'POST',body:JSON.stringify(body)});await reload();setMessage(success);}
    catch(e){setMessage(e instanceof Error?e.message:'Unable to save');}finally{setBusy(false);}
  };
  const field='w-full p-3 rounded-xl bg-surface-container border border-outline-variant/30';
  const button='px-4 py-2 rounded-full bg-purple-600 text-white disabled:opacity-50';
  return <details className="p-5 rounded-3xl bg-surface-container-lowest border border-outline-variant/30" open={!classes.length}>
    <summary className="font-bold cursor-pointer">Classroom setup</summary>
    <p role="status" className="text-sm my-3">{message}</p>
    <div className="grid md:grid-cols-3 gap-5 text-sm">
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save('/classes',{name,code,year:new Date().getFullYear()},'Class created.');}}>
        <h3 className="font-semibold">Create a class</h3>
        <input aria-label="Class name" placeholder="Class name" className={field} required value={name} onChange={e=>setName(e.target.value)}/>
        <input aria-label="Class code" placeholder="Class code" className={field} required value={code} onChange={e=>setCode(e.target.value)}/>
        <button className={button} disabled={busy}>Create class</button>
      </form>
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save('/account-invites',{email,role},'Access reserved. Ask this person to sign up, verify their email and sign in. No email was sent.');}}>
        <h3 className="font-semibold">Reserve institution access</h3>
        <input aria-label="Account email" placeholder="Email address" type="email" className={field} required value={email} onChange={e=>setEmail(e.target.value)}/>
        <select aria-label="Account role" className={field} value={role} onChange={e=>setRole(e.target.value)}><option value="student">Student</option><option value="teacher">Teacher</option><option value="admin">Administrator</option></select>
        <button className={button} disabled={busy}>Reserve access</button>
      </form>
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save(`/classes/${classId || classes[0]?.id}/members`,{email:member},'Class member added.');}}>
        <h3 className="font-semibold">Assign a student or teacher</h3>
        <select aria-label="Member class" className={field} required value={classId || classes[0]?.id || ''} onChange={e=>setClassId(e.target.value)}>{classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input aria-label="Member email" placeholder="Verified account email" type="email" className={field} required value={member} onChange={e=>setMember(e.target.value)}/>
        <button className={button} disabled={busy || !classes.length}>Add class member</button>
      </form>
    </div>
  </details>;
}
