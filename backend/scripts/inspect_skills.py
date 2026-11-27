import sys, os
sys.path.insert(0, os.path.abspath('.'))
from app.db import transaction

with transaction() as conn:
    cols = conn.execute("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='celtm' AND table_name='skills'").fetchall()
    print('skills columns:', [(c['column_name'], c['data_type']) for c in cols])
    skills = conn.execute("SELECT * FROM celtm.skills LIMIT 5").fetchall()
    print('sample skills:', skills)
