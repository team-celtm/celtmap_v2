from hashlib import sha256
from test_classroom import env
from test_portal import unlock
from app import mailer


def test_smtp_requires_tls(monkeypatch):
    for name,value in {"SMTP_HOST":"example.invalid","SMTP_USER":"login","SMTP_PASSWORD":"test","SMTP_PORT":587}.items():
        monkeypatch.setattr(mailer,name,value)
    class Server:
        def __init__(self,*args,**kwargs): pass
        def ehlo(self): pass
        def starttls(self,**kwargs): raise RuntimeError("TLS unavailable")
        def login(self,*args): raise AssertionError("Must not authenticate without TLS")
    monkeypatch.setattr(mailer.smtplib,"SMTP",Server)
    result=mailer._send_direct_smtp("recipient@example.invalid","Test","body")
    assert result["sent"] is False
    assert "TLS unavailable" not in result["message"]


def test_private_share_rotation_and_expiry(env):
    c,use,users=env
    unlock(env)
    first=use('student').post('/api/passport/share')
    assert first.status_code==200,first.text
    token=first.json()['url'].split('/')[-1]
    response=use('peer').get('/api/passport/shared/'+token)
    assert response.status_code==200 and response.content.startswith(b'%PDF')
    second=use('student').post('/api/passport/share')
    assert second.status_code==200
    second_token=second.json()['url'].split('/')[-1]
    assert use('peer').get('/api/passport/shared/'+token).status_code==404
    c.execute("UPDATE passport_shares SET expires_at=now()-interval '1 day' WHERE student_id=%s",(users['student']['id'],))
    assert use('peer').get('/api/passport/shared/'+second_token).status_code==404


def test_institution_access_changes_are_scoped(env):
    c,use,users=env
    teacher=str(users['teacher']['id'])
    assert use('teacher').patch('/api/staff/members/'+teacher+'/access',json={'suspended':True}).status_code==403
    assert use('outsider').patch('/api/staff/members/'+teacher+'/access',json={'suspended':True}).status_code==404
    assert use('admin').patch('/api/staff/members/'+teacher+'/access',json={'suspended':True}).status_code==200
    from app.auth import ensure_profile
    from fastapi import HTTPException
    import pytest
    with pytest.raises(HTTPException) as exc:
        ensure_profile({'id':teacher,'email':users['teacher']['email'],'email_confirmed_at':'2026-01-01'})
    assert exc.value.status_code==403 and 'suspended' in exc.value.detail
    assert use('admin').patch('/api/staff/members/'+teacher+'/access',json={'suspended':False}).status_code==200


def test_ai_daily_reservation_cap(env,monkeypatch):
    from app.ai_guidance import reserve_usage
    import pytest
    c,use,users=env
    monkeypatch.setenv('AI_DAILY_REQUEST_LIMIT','1')
    assert reserve_usage(users['student']['id'],'test')
    with pytest.raises(ValueError,match='budget'):
        reserve_usage(users['teacher']['id'],'test')


def test_pool_rotation_and_opening_window(env):
    from test_classroom import make_class
    c,use,users=env
    cid=make_class(env);unlock(env)
    qids=[str(r['id']) for r in c.execute("SELECT v.id FROM question_versions v JOIN questions q ON q.id=v.question_id WHERE q.sample_key IS NOT NULL AND v.dimension='sys' AND v.status='approved' LIMIT 3").fetchall()]
    body={'title':'Rotating pool','classId':str(cid),'dimension':'sys','questionIds':qids,'questionsPerAttempt':1,'attemptLimit':3,'feedbackReleased':True}
    response=use('admin').post('/api/staff/assessments',json=body)
    assert response.status_code==201,response.text
    aid=response.json()['id'];seen=set()
    for _ in range(3):
        attempt=use('student').post(f'/api/assessments/{aid}/start').json()
        q=attempt['questions'][0]['id'];assert q not in seen;seen.add(q)
        assert use('student').post(f"/api/attempts/{attempt['id']}/submit",json={'answers':{q:0}}).status_code==200
    c.execute("UPDATE assessments SET opens_at=now()+interval '1 day' WHERE id=%s",(aid,))
    assert use('student').post(f'/api/assessments/{aid}/start').status_code==403
