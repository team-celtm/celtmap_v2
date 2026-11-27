from uuid import uuid4
from test_classroom import env, make_class
from test_portal import unlock


def test_system_assessments_require_seb(env):
    """
    Asserts that:
    1. System and institution assessments in SEB mode reject attempts from standard web browsers with HTTP 403.
    2. The exact same assessment succeeds when initiated through Safe Exam Browser (SEB User-Agent or ticket).
    """
    c, use, users = env
    cid = make_class(env)
    unlock(env)

    # 1. Fetch available assessments for the student
    learner_data = use('student').get('/api/learner').json()
    assert 'assessments' in learner_data
    assessments = learner_data['assessments']
    assert len(assessments) > 0
    target_assessment = assessments[0]
    aid = target_assessment['id']

    # 2. Attempt to start from standard web browser (Chrome / Edge / Safari default test client)
    # MUST be rejected with HTTP 403 Forbidden
    normal_browser_res = use('student').post(f'/api/assessments/{aid}/start')
    assert normal_browser_res.status_code == 403, f"Expected 403, got {normal_browser_res.status_code}: {normal_browser_res.text}"
    assert "Safe Exam Browser required" in normal_browser_res.json().get('detail', '')

    # 3. Attempt to start inside Safe Exam Browser
    seb_ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 SafeExamBrowser/3.10.2"
    seb_browser_res = use('student').post(
        f'/api/assessments/{aid}/start',
        headers={"User-Agent": seb_ua},
    )
    assert seb_browser_res.status_code == 200, f"Expected 200, got {seb_browser_res.status_code}: {seb_browser_res.text}"
    attempt_data = seb_browser_res.json()
    assert 'id' in attempt_data
    assert attempt_data['assessmentId'] == aid
    assert attempt_data['status'] == 'in_progress'


def test_practice_and_assignments_exempt_from_seb(env):
    """
    Asserts that:
    1. Practice exercises (/api/practice/...) remain fully accessible in standard browsers.
    2. Teacher assignments (/api/classes/.../assignments) remain fully accessible in standard browsers.
    """
    c, use, users = env
    cid = make_class(env)
    unlock(env)

    # 1. Practice submission from standard browser (no SEB headers)
    learner_data = use('student').get('/api/learner').json()
    practice_list = learner_data.get('practice', [])
    assert len(practice_list) > 0
    eid = practice_list[0]['id']

    practice_res = use('student').post(
        f'/api/practice/{eid}/submissions',
        json={
            'body': 'This is a self-paced practice problem submitted from standard Google Chrome.',
            'requestId': str(uuid4()),
        },
    )
    assert practice_res.status_code in (200, 201), practice_res.text
    assert practice_res.json().get('id') is not None

    # 2. Teacher assignment creation and student submission from standard browser
    teacher_assign_res = use('teacher').post(
        '/api/assignments',
        json={
            'classId': cid,
            'title': 'Homework Assignment 1',
            'instructions': 'Standard homework assignment completed in web browser',
            'submissionFormat': 'text',
            'maxScore': 100,
            'status': 'published',
            'rubric': [{'criterion': 'Code Quality', 'maxPts': 100}],
        },
    )
    assert teacher_assign_res.status_code == 201, teacher_assign_res.text
    assign_id = teacher_assign_res.json()['id']

    # Student submits homework in standard browser without SEB
    assign_sub_res = use('student').post(
        f'/api/assignments/{assign_id}/submissions',
        json={
            'submissionType': 'text',
            'submissionContent': 'Homework repository code submitted via web portal.',
            'notes': 'Submitted on time.',
            'requestId': str(uuid4()),
        },
    )
    assert assign_sub_res.status_code in (200, 201), assign_sub_res.text
