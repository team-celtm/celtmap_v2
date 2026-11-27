import sys, os
sys.path.insert(0, os.path.abspath('.'))
from app.db import transaction

with transaction() as conn:
    conn.execute("""
    CREATE OR REPLACE FUNCTION celtm.skill_id(p_name text) RETURNS UUID AS $$
    DECLARE
        v_id UUID;
        v_norm TEXT := lower(trim(p_name));
    BEGIN
        SELECT id INTO v_id FROM celtm.skills 
        WHERE normalized_name = v_norm 
           OR normalized_name LIKE '%' || v_norm || '%' 
           OR lower(name) = v_norm 
        LIMIT 1;

        IF v_id IS NULL THEN
            INSERT INTO celtm.skills (id, name, normalized_name)
            VALUES (gen_random_uuid(), p_name, v_norm)
            RETURNING id INTO v_id;
        END IF;
        RETURN v_id;
    END;
    $$ LANGUAGE plpgsql;
    """)
    res = conn.execute("SELECT celtm.skill_id('sys') as id").fetchone()
    print("Function celtm.skill_id installed successfully. Test lookup for 'sys':", res['id'])
