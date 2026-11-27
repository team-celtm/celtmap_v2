import sys, os
sys.path.insert(0, os.path.abspath('.'))
from app.db import transaction
from app.platform import list_super_admin_questions

with transaction() as conn:
    # Test list_super_admin_questions directly
    res = list_super_admin_questions(user={"id": "mock_admin", "email": "celtm.global@gmail.com"})
    questions = res["questions"]
    print(f"Total super admin questions returned: {len(questions)}")
    for q in questions[:5]:
        print(f" - [{q['question_type']}] ABL Ready: {q['is_abl_ready']} | Stem: {q['stem'][:50]}...")
