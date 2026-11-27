from uuid import uuid4
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from app import auth, main, platform

@pytest.fixture
def client():
    return TestClient(main.app,headers={'Origin':'http://127.0.0.1:5173'})

@pytest.fixture
def identity(monkeypatch):
    user={'id':str(uuid4()),'email':'test@example.invalid','email_confirmed_at':'2026-01-01','role':'student'}
    monkeypatch.setattr(auth,'ensure_profile',lambda _:user)
    return user

@pytest.mark.parametrize('kind',['signup','email','magiclink','recovery','email_change'])
def test_action_type_and_sessions(client,identity,monkeypatch,kind):
    calls=[]
    def provider(method,path,**kwargs):
        calls.append((method,path,kwargs))
        return {'user':identity,'access_token':'a'*32,'refresh_token':'r'*32}
    monkeypatch.setattr(auth,'provider',provider)
    r=client.post('/api/auth/email/verify',json={'type':kind,'email':identity['email'],'token':'12345678'})
    assert r.status_code==200,r.text
    assert calls[0][2]['body']['type']==kind
    if kind=='recovery':
        assert r.json()['status']=='password_required'
        assert 'celtm_access' not in r.cookies
    else: assert 'celtm_access' in r.cookies


def test_wrong_portal_does_not_set_cookie(client,identity,monkeypatch):
    monkeypatch.setattr(auth,'provider',lambda *a,**k:{'user':identity,'access_token':'a'*32,'refresh_token':'r'*32})
    r=client.post('/api/auth/email/verify',json={'type':'email','email':identity['email'],'token':'12345678','portal':'staff'})
    assert r.status_code==403 and not r.cookies


def test_reauth_nonce_forwarded_only_to_password_update(client,monkeypatch):
    calls=[]
    monkeypatch.setattr(auth,'provider',lambda *a,**k:calls.append((a,k)) or {})
    assert client.post('/api/auth/reauthenticate',json={'accessToken':'a'*32}).status_code==200
    assert calls[-1][0]==('GET','reauthenticate')
    assert client.post('/api/auth/password',json={'accessToken':'a'*32,'password':'new-password-test','nonce':'12345678'}).status_code==200
    assert calls[-1][1]['body']['nonce']=='12345678'
    assert client.post('/api/auth/email/verify',json={'type':'reauthentication','email':'test@example.invalid','token':'12345678'}).status_code==422


def test_callback_rejects_mismatched_tokens(client,identity,monkeypatch):
    def provider(method,path,**kwargs):
        if path=='user':return identity
        return {'user':{'id':str(uuid4())},'access_token':'b'*32,'refresh_token':'r'*32}
    monkeypatch.setattr(auth,'provider',provider)
    r=client.post('/api/auth/email/session',json={'accessToken':'a'*32,'refreshToken':'r'*32})
    assert r.status_code==403 and not r.cookies


def test_email_change_partial_confirmation(client,monkeypatch):
    monkeypatch.setattr(auth,'provider',lambda *a,**k:{'message':'Confirm other address'})
    r=client.post('/api/auth/email/verify',json={'type':'email_change','email':'test@example.invalid','token':'12345678'})
    assert r.json()['status']=='confirmation_pending' and not r.cookies


def test_super_admin_gets_only_platform_cookies(client,identity,monkeypatch):
    monkeypatch.setattr(platform,'check_platform',lambda _:None)
    monkeypatch.setattr(auth,'provider',lambda *a,**k:{'user':identity,'access_token':'a'*32,'refresh_token':'r'*32})
    r=client.post('/api/auth/email/verify',json={'type':'email','email':identity['email'],'token':'12345678','portal':'super-admin'})
    assert r.status_code==200 and 'celtm_platform_access' in r.cookies and 'celtm_access' not in r.cookies


def test_expired_code_returns_error_without_session(client,monkeypatch):
    def provider(*a,**k): raise HTTPException(400,'Token expired')
    monkeypatch.setattr(auth,'provider',provider)
    r=client.post('/api/auth/email/verify',json={'type':'recovery','email':'test@example.invalid','token':'12345678'})
    assert r.status_code==400 and not r.cookies


def test_browser_recovery_code_and_nonce(client,monkeypatch):
    from playwright.sync_api import sync_playwright
    from urllib.parse import urlparse
    calls=[]
    identity={'id':str(uuid4()),'email':'test@example.invalid','role':'student','email_confirmed_at':'2026-01-01'}
    monkeypatch.setattr(auth,'ensure_profile',lambda _:identity)
    def provider(method,path,**kwargs):
        calls.append((method,path,kwargs))
        if path=='verify':return {'user':identity,'access_token':'a'*32,'refresh_token':'r'*32}
        return {}
    monkeypatch.setattr(auth,'provider',provider)
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='msedge',headless=True)
        page=browser.new_page()
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        def route_api(route):
            req=route.request
            result=client.request(req.method,urlparse(req.url).path,content=req.post_data_buffer,headers={'Origin':'http://127.0.0.1:5173','Content-Type':'application/json'})
            route.fulfill(status=result.status_code,body=result.content,content_type='application/json')
        page.route('**/api/**',route_api)
        page.goto('http://127.0.0.1:5173/auth/verify?type=recovery&portal=student&email=test%40example.invalid')
        page.get_by_label('Verification code',exact=True).fill('12345678')
        page.get_by_role('button',name='Verify code',exact=True).click()
        page.get_by_label('New password',exact=True).fill('synthetic-password')
        page.get_by_label('Confirm password',exact=True).fill('synthetic-password')
        page.get_by_role('button',name='Send reauthentication code if required').click()
        page.get_by_label('Reauthentication code (if requested)',exact=True).fill('87654321')
        page.get_by_role('button',name='Save password',exact=True).click()
        page.wait_for_url('http://127.0.0.1:5173/')
        update=next(c for c in calls if c[0]=='PUT' and c[1]=='user')
        assert update[2]['body']['nonce']=='87654321'
        assert not errors
        browser.close()


def test_hash_link_verification(client,identity,monkeypatch):
    calls=[]
    def provider(*args,**kwargs):
        calls.append(kwargs['body'])
        return {'user':identity,'access_token':'a'*32,'refresh_token':'r'*32}
    monkeypatch.setattr(auth,'provider',provider)
    r=client.post('/api/auth/email/verify',json={'type':'recovery','tokenHash':'valid-provider-token-hash'})
    assert r.status_code==200
    assert calls==[{'type':'recovery','token_hash':'valid-provider-token-hash'}]


def test_hosted_invite_uses_private_key_and_staff_redirect(monkeypatch):
    from app import mailer
    calls=[]
    class Client:
        def __init__(self,**kwargs):pass
        def __enter__(self):return self
        def __exit__(self,*args):pass
        def post(self,url,**kwargs):
            calls.append((url,kwargs))
            return type('Reply',(),{'is_success':True})()
    monkeypatch.setattr(mailer,'SUPABASE_SERVICE_ROLE_KEY','test-private-key')
    monkeypatch.setattr(mailer.httpx,'Client',Client)
    result=mailer.send_staff_invite_email('test@example.invalid','teacher','Test campus','http://127.0.0.1:5173/staff/activate?token=example')
    assert result['sent'] and result['method']=='supabase_admin'
    assert calls[0][1]['params']['redirect_to'].endswith('/staff')
    assert 'test-private-key' not in str(result)


def test_hosted_smtp_button_tests_only_owner_mailbox(client,monkeypatch):
    calls=[]
    main.app.dependency_overrides[platform.platform_user]=lambda:{'email':'owner@example.invalid'}
    monkeypatch.setattr(platform,'get_smtp_status',lambda:{'has_supabase_admin':True,'has_direct_smtp':False})
    monkeypatch.setattr(platform,'provider',lambda *a,**k:calls.append((a,k)) or {})
    try:
        r=client.post('/api/super-admin/smtp/test',json={'email':'other@example.invalid'})
        assert r.status_code==200
        assert calls[0][1]['body']['email']=='owner@example.invalid'
        assert 'unchanged' in r.json()['message']
    finally:
        main.app.dependency_overrides.pop(platform.platform_user,None)
