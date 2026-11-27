import sys
import os
sys.path.insert(0, os.path.abspath('.'))
from app.db import transaction

with transaction() as conn:
    with open('migrations/seed_super_admin_questions.sql', 'r', encoding='utf-8') as f:
        sql = f.read()
    conn.execute(sql)
    rows = conn.execute("""
        SELECT q.id, qv.stem, qv.question_type, qv.difficulty,
               EXISTS(SELECT 1 FROM celtm.abl_scenarios a WHERE a.scenario_context = qv.stem) as is_abl_ready
        FROM celtm.questions q 
        JOIN celtm.question_versions qv ON qv.question_id = q.id 
        WHERE q.institution_id IS NULL
    """).fetchall()
    print('Seeded sovereign questions count:', len(rows))
    for r in rows:
        print(f" - [{r['question_type']}] (ABL Ready: {r['is_abl_ready']}): {r['stem'][:65]}...")
