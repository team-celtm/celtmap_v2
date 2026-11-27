"""Browser UI against real transactional API handlers; auth identity is test-only.
Requires running Vite at 127.0.0.1:5173 and an installed Edge browser.
All DB writes roll back via the env fixture. No real signup emails are sent.
"""

from pathlib import Path
from urllib.parse import urlparse
import re
import pytest
from test_classroom import env

playwright = pytest.importorskip("playwright.sync_api")


def test_browser_first_login_evidence_assessment_and_practice(env):
    c, use, users = env
    client = use("student")
    with playwright.sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        page.set_default_timeout(30000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        def route_api(route):
            request = route.request
            path = urlparse(request.url).path
            headers = {"Origin": "http://localhost:5173"}
            if "content-type" in request.headers:
                headers["Content-Type"] = request.headers["content-type"]
            response = client.request(
                request.method, path, content=request.post_data_buffer, headers=headers
            )
            route.fulfill(
                status=response.status_code,
                body=response.content,
                content_type=response.headers.get("content-type", "application/json"),
            )

        page.route("**/api/**", route_api)
        page.add_init_script("localStorage.setItem('celtm_app_view','dashboard')")
        page.goto("http://127.0.0.1:5173", wait_until="networkidle")
        gate = page.get_by_role("dialog")
        playwright.expect(gate).to_be_visible()
        assert page.locator("[inert]").count() == 1
        output = Path(__file__).resolve().parents[2] / "scratch"
        output.mkdir(exist_ok=True)
        page.screenshot(path=str(output / "first-login-gate.png"))
        gate.get_by_role("button", name="Add evidence", exact=True).click()
        page.get_by_label("Career goal").fill("Software engineer")
        page.get_by_role("button",name="Add Evidence",exact=False).first.click()
        modal=page.get_by_role("dialog")
        modal.locator('input[type="text"]').first.fill("Browser test evidence")
        modal.locator('textarea').fill("I built a Python API and SQL database project with testing, documentation and deployment experience.")
        modal.get_by_role("button",name="Submit for Intake",exact=True).click()
        playwright.expect(modal).to_have_count(0,timeout=30000)
        page.locator('aside button[aria-label="CELTM Dashboard (Home)"]').click()
        playwright.expect(page.get_by_role("heading",name="Welcome, student")).to_be_visible()
        playwright.expect(page.get_by_text("Learning Progress",exact=True)).to_be_visible()
        playwright.expect(page.get_by_role("heading",name="Your Calendar",exact=True)).to_be_visible()
        page.screenshot(path=str(output/"restored-dashboard.png"),full_page=True)
        page.reload(wait_until="networkidle")
        playwright.expect(page.get_by_role("dialog")).to_have_count(0)
        page.locator('aside button[aria-label="03. Assessment"]').click()
        page.get_by_role("button",name=re.compile("Enter Test Lobby")).click()
        page.get_by_role("dialog").get_by_role("button",name=re.compile("Begin Assessment")).click()
        for index in range(3):
            playwright.expect(page.get_by_role("radio").first).to_be_visible(timeout=30000)
            page.get_by_role("radio").first.click()
            playwright.expect(page.get_by_role("radio").first).to_have_attribute("aria-checked","true")
            if index<2:
                # Advancing is never disabled while autosave is in flight.
                page.get_by_role("button",name="Next Question",exact=True).click()
        page.get_by_role("button",name="Submit Assessment",exact=True).click()
        playwright.expect(page.get_by_role("dialog")).to_contain_text("Submitted. Score:",timeout=30000)
        attempt=c.execute("SELECT status,answers FROM attempts WHERE student_id=%s",(users["student"]["id"],)).fetchone()
        assert attempt["status"]=="submitted" and len(attempt["answers"])==3
        page.get_by_role("button",name="Close Review",exact=True).click()
        page.locator('aside button[aria-label="10. Practice"]').click()
        page.get_by_role("button",name=re.compile("^Submit.*")).first.click()
        modal=page.get_by_role("dialog")
        modal.locator('textarea').fill("This browser test solution explains the assumptions, failure cases and verification steps in enough detail for a teacher review.")
        modal.get_by_role("button",name=re.compile("Submit")).click()
        playwright.expect(modal).to_contain_text("Submission saved for teacher review.",timeout=30000)
        submission=c.execute("SELECT status,score FROM practice_submissions WHERE student_id=%s",(users["student"]["id"],)).fetchone()
        assert submission["status"]=="pending" and submission["score"] is None
        modal.get_by_role("button",name="Cancel",exact=True).click()
        # Every restored student section renders with live, scoped data.
        for title in ['02. Career fit','04. Capability reading','05. Roadmap','06. Skills Passport','07. Opportunities','08. Freshness','09. Weekly briefing']:
            page.locator(f'aside button[aria-label="{title}"]').click()
            playwright.expect(page.locator('main h1').first).to_be_visible()
        page.set_viewport_size({'width':390,'height':844})
        page.screenshot(path=str(output/'restored-mobile.png'),full_page=True)
        assert not errors, errors
        page.screenshot(path=str(output / "live-practice.png"))
        browser.close()


def test_signup_institution_selector_and_staff_pages(env):
    c, use, users = env
    from test_classroom import make_class
    from test_portal import unlock
    from uuid import uuid4
    make_class(env)
    unlock(env)
    exercise = use('student').get('/api/learner').json()['practice'][0]
    response = use('student').post(f"/api/practice/{exercise['id']}/submissions", json={'body':'A complete practice response explaining reasoning, permissions and failure handling for teacher review.','requestId':str(uuid4())})
    assert response.status_code == 201, response.text
    submission_id = response.json()['id']
    client = use('student')
    with playwright.sync_playwright() as p:
        browser = p.chromium.launch(channel='msedge', headless=True)
        errors = []

        def route_api(route):
            request = route.request
            response = client.request(request.method, urlparse(request.url).path, content=request.post_data_buffer,
                                      headers={'Origin': 'http://localhost:5173', 'Content-Type': request.headers.get('content-type', 'application/json')})
            route.fulfill(status=response.status_code, body=response.content, content_type=response.headers.get('content-type', 'application/json'))

        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        page.route('**/api/**', route_api)
        page.add_init_script("localStorage.setItem('celtm_app_view','login')")
        page.goto('http://127.0.0.1:5173', wait_until='networkidle')
        assert page.get_by_label('Institution', exact=True).count() == 0
        page.get_by_role('button', name='Create account', exact=True).click()
        playwright.expect(page.get_by_label('Institution', exact=True)).to_be_visible()
        assert page.get_by_label('Institution', exact=True).locator('option').count() >= 2
        page.get_by_role('button', name='Back to sign in', exact=True).click()
        playwright.expect(page.get_by_label('Institution', exact=True)).to_have_count(0)
        page.close()
        client = use('admin')
        tabs = ['overview', 'students', 'classes', 'assignments', 'assessments', 'learning-materials', 'question-bank', 'reports', 'admin-settings']
        for tab in tabs:
            page = browser.new_page(viewport={'width': 1440, 'height': 1000})
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.route('**/api/**', route_api)
            page.add_init_script(f"localStorage.setItem('celtm_app_view','institution');localStorage.setItem('celtm_institution_tab','{tab}')")
            page.goto('http://127.0.0.1:5173/staff', wait_until='networkidle')
            playwright.expect(page.locator('main h1')).to_be_visible()
            assert not page.locator('main [role=alert]').count(), page.locator('main').inner_text()
            if tab == 'assignments':
                page.get_by_role('button', name='Launch Side-by-Side Review').click()
                dialog = page.get_by_role('dialog')
                dialog.locator('input[type="range"]').fill('80')
                dialog.locator('textarea').fill('Good reasoning; explain the retry edge cases more fully.')
                dialog.get_by_role('button', name='Publish Evaluation & Verify Points').click()
                playwright.expect(dialog).to_have_count(0, timeout=30000)
                saved = c.execute('SELECT status,score FROM practice_submissions WHERE id=%s',(submission_id,)).fetchone()
                assert saved['status'] == 'reviewed' and saved['score'] == 80
            page.close()
        assert not errors, errors
        browser.close()


def test_separate_super_admin_and_staff_login(env,monkeypatch):
    from app import platform
    from uuid import uuid4
    c,use,users=env
    client=use('student')
    email=f'{uuid4()}@example.invalid'
    c.execute('INSERT INTO platform_admins(email) VALUES(%s)',(email,))
    owner={'id':str(uuid4()),'email':email,'email_confirmed_at':'2026-01-01'}
    def provider(method,path,**kwargs):
        if path=='user':return owner
        return {'user':owner,'access_token':'test-platform','refresh_token':'test-platform-refresh'}
    monkeypatch.setattr(platform,'provider',provider)
    with playwright.sync_playwright() as p:
        browser=p.chromium.launch(channel='msedge',headless=True)
        page=browser.new_page(viewport={'width':1440,'height':1000})
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        def route_api(route):
            request=route.request
            response=client.request(request.method,urlparse(request.url).path,content=request.post_data_buffer,headers={'Origin':'http://localhost:5173','Content-Type':'application/json'})
            route.fulfill(status=response.status_code,body=response.content,content_type=response.headers.get('content-type','application/json'))
        page.route('**/api/**',route_api)
        page.goto('http://127.0.0.1:5173/super-admin',wait_until='networkidle')
        page.get_by_label('Work Email',exact=True).fill(email)
        page.locator('input[autocomplete="current-password"]').fill('test-password-only')
        page.get_by_role('button',name='Sign into Platform',exact=True).click()
        playwright.expect(page.get_by_role('heading',name='Platform Administration')).to_be_visible(timeout=20000)
        page.get_by_label('Institution name',exact=True).fill('Browser platform institution')
        page.get_by_role('button',name=re.compile('Create Institution')).click()
        playwright.expect(page.get_by_role('heading',name='Browser platform institution')).to_be_visible(timeout=20000)
        page.get_by_label('Staff work email').fill(f'{uuid4()}@example.invalid')
        page.get_by_role('button',name=re.compile('Generate Activation Invite')).click()
        playwright.expect(page.get_by_label('Staff activation link')).to_be_visible(timeout=20000)
        assert '/staff/activate?token=' in page.get_by_label('Staff activation link').input_value()
        page.screenshot(path=str(Path(__file__).resolve().parents[2]/'scratch/super-admin.png'),full_page=True)
        page.get_by_role('button',name=re.compile('Sign out')).click()
        playwright.expect(page.get_by_role('button',name='Sign into Platform')).to_be_visible(timeout=20000)
        page.goto('http://127.0.0.1:5173/staff',wait_until='networkidle')
        playwright.expect(page.get_by_label('Staff email')).to_be_visible()
        assert page.get_by_role('button',name='Create account',exact=True).count()==0
        page.screenshot(path=str(Path(__file__).resolve().parents[2]/'scratch/staff-login.png'))
        assert not errors,errors
        browser.close()
