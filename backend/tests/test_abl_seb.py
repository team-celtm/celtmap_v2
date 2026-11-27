from test_classroom import env
from test_portal import unlock


def test_abl_session_preloading_and_preservation(env):
    c, use, users = env
    unlock(env)

    # 1. First session call (preloads/generates assessment)
    res1 = use('student').get('/api/abl/session')
    assert res1.status_code == 200, res1.text
    data1 = res1.json()
    assert 'attempt' in data1
    assert 'scenarios' in data1
    assert len(data1['scenarios']) == 3
    attempt1_id = data1['attempt']['id']
    created_at1 = data1['attempt']['created_at']

    # 2. Second session call simulating next login without completing test
    # MUST return the exact same attempt and timestamp (no duplicate generation)
    res2 = use('student').get('/api/abl/session')
    assert res2.status_code == 200
    data2 = res2.json()
    assert data2['attempt']['id'] == attempt1_id
    assert data2['attempt']['created_at'] == created_at1


def test_abl_generate_new_on_demand(env):
    c, use, users = env
    unlock(env)

    # User generates assessment at will
    res = use('student').post('/api/abl/generate-new')
    assert res.status_code == 200, res.text
    data = res.json()
    assert data.get('isOnDemand') is True
    assert len(data['scenarios']) == 3
    assert data['attempt']['status'] == 'in_progress'


def test_abl_evaluation_and_readiness_impact(env):
    c, use, users = env
    unlock(env)

    session = use('student').get('/api/abl/session').json()
    attempt_id = session['attempt']['id']
    scenarios = session['scenarios']

    # Answer all 3 scenarios
    for idx, sc in enumerate(scenarios):
        res = use('student').post(
            '/api/abl/evaluate',
            data={
                'attempt_id': attempt_id,
                'scenario_id': sc['id'],
                'transcript': 'We enforce strict ACID invariants with optimistic locking, partition across consistent hashes, and establish fallback circuits.',
            },
        )
        assert res.status_code == 200, res.text
        eval_data = res.json()
        assert eval_data['ok'] is True
        if idx == len(scenarios) - 1:
            assert eval_data['isCompleted'] is True
            assert eval_data['readinessImpact'] is not None
            assert eval_data['readinessImpact'] > 0


def test_seb_config_download_and_ticket_exchange(env):
    c, use, users = env
    unlock(env)

    # 1. Download ABL SEB configuration
    config_res = use('student').get('/api/abl/seb-config')
    assert config_res.status_code == 200
    assert config_res.headers['content-type'] == 'application/seb'
    content = config_res.text
    assert '<key>allowAudioCapture</key>' in content
    assert '<true/>' in content
    assert 'seb_ticket=' in content

    # Extract ticket from startURL in XML
    import re
    match = re.search(r'seb_ticket=([A-Za-z0-9_-]+)', content)
    assert match is not None
    ticket = match.group(1)

    # 2. Exchange ticket inside SEB (unauthenticated client using ticket)
    exchange_res = use('student').post('/api/seb/exchange-ticket', json={'ticket': ticket})
    assert exchange_res.status_code == 200, exchange_res.text
    ex_data = exchange_res.json()
    assert ex_data['ok'] is True
    assert ex_data['user']['email'] == users['student']['email']
    assert ex_data['targetType'] == 'abl'
