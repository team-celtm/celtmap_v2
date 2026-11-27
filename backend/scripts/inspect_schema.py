import sys
import os
sys.path.insert(0, os.path.abspath('.'))
from app.db import transaction

with transaction() as conn:
    q_cols = conn.execute("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='celtm' AND table_name='questions'").fetchall()
    qv_cols = conn.execute("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='celtm' AND table_name='question_versions'").fetchall()
    abl_cols = conn.execute("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='celtm' AND table_name='abl_scenarios'").fetchall()
    print('questions:', [(c['column_name'], c['data_type']) for c in q_cols])
    print('question_versions:', [(c['column_name'], c['data_type']) for c in qv_cols])
    print('abl_scenarios:', [(c['column_name'], c['data_type']) for c in abl_cols])
