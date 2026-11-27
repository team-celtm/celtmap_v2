from test_classroom import env
from app import ai_guidance


def test_ai_goal_corrects_spelling_and_drives_targets(env,monkeypatch):
    c,use,users=env
    monkeypatch.setenv('AI_ENABLED','true')
    monkeypatch.setattr(ai_guidance,'request_json',lambda *args,**kwargs:'{"title":"Robotics Engineer","requirements":{"ai":65,"sys":80,"dat":55,"fra":70,"com":50,"del":65},"note":"AI-suggested pilot targets, not an industry standard."}')
    r=use('student').post('/api/career-goal',json={'text':'I want to be a robotcs enginer'})
    assert r.status_code==200 and r.json()['goal']=='Robotics Engineer'
    profile=c.execute('SELECT * FROM profiles WHERE id=%s',(users['student']['id'],)).fetchone()
    assert profile['career_goal_profile']['original']=='I want to be a robotcs enginer'
    r=use('student').post('/api/evidence',json={'kind':'project','title':'Prototype','body':'Built and tested a small robot using Python, documented the research and deployment.'})
    assert r.status_code==201,r.text
    data=use('student').get('/api/learner').json()
    assert data['unlocked'] and data['profile']['career_goal']=='Robotics Engineer'
    assert next(d for d in data['dimensions'] if d['id']=='sys')['target']==80
    assert data['fit'] is not None
    report=use('admin').get('/api/staff/portal').json()
    student=next(s for s in report['students'] if s['id']==str(users['student']['id']))
    assert student['fit']==data['fit'] and student['dimensions']==data['dimensions']
    assert use('teacher').post('/api/career-goal',json={'text':'Another goal'}).status_code==403


def test_ai_outage_preserves_goal_without_fake_targets(env):
    c,use,users=env
    r=use('student').post('/api/career-goal',json={'text':'Wildlife conservation researcher'})
    assert r.status_code==200 and r.json()['goal']=='Wildlife conservation researcher'
    assert use('student').post('/api/evidence',json={'kind':'project','title':'Conservation study','body':'Documented field research and analysis of population samples for a conservation project.'}).status_code==201
    data=use('student').get('/api/learner').json()
    assert data['unlocked'] and data['fit'] is None
    assert all(d['target']==0 for d in data['dimensions'])
    assert use('student').post('/api/career-goal',json={'text':'   '}).status_code==422


def test_upload_box_opens_picker_and_shows_loading(env):
    from playwright.sync_api import sync_playwright,expect
    from urllib.parse import urlparse
    c,use,users=env;client=use('student')
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='msedge',headless=True)
        page=browser.new_page(viewport={'width':1440,'height':1000})
        held=[]
        def route_api(route):
            req=route.request
            if urlparse(req.url).path=='/api/files':held.append(route);return
            response=client.request(req.method,urlparse(req.url).path,content=req.post_data_buffer,headers={'Origin':'http://127.0.0.1:5173','Content-Type':req.headers.get('content-type','application/json')})
            route.fulfill(status=response.status_code,body=response.content,content_type=response.headers.get('content-type','application/json'))
        page.route('**/api/**',route_api)
        page.add_init_script("localStorage.setItem('celtm_app_view','dashboard')")
        page.goto('http://127.0.0.1:5173')
        page.get_by_role('button',name='Add evidence',exact=True).click()
        page.get_by_label('Career goal',exact=True).fill('Robotics engineer')
        box=page.get_by_role('button',name='Upload resume',exact=True)
        with page.expect_file_chooser() as choice:
            box.click(position={'x':25,'y':25})
        choice.value.set_files({'name':'resume.txt','mimeType':'text/plain','buffer':b'A project involving Python APIs, testing and data analysis.'})
        expect(page.get_by_text('Uploading resume.txt...',exact=True)).to_be_visible(timeout=15000)
        expect(box).to_have_attribute('aria-busy','true')
        assert held
        held[0].fulfill(status=503,content_type='application/json',body='{"detail":"Temporary upload outage"}')
        expect(page.get_by_role('alert')).to_contain_text('Temporary upload outage')
        expect(box).to_have_attribute('aria-busy','false')
        browser.close()
