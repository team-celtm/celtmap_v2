"""Trusted operator CLI for the super-admin institution registry."""

import argparse
from pathlib import Path
from secrets import token_urlsafe
from hashlib import sha256
from app.db import pool, transaction

p = argparse.ArgumentParser()
p.add_argument("--add", help="Create an institution available at signup")
p.add_argument(
    "--grant-platform-admin",
    help="Reserve a separate platform owner email and issue a private setup link",
)
a = p.parse_args()
pool.open()
pool.wait()
try:
    with transaction() as c:
        if a.add:
            name = a.add.strip()
            if not 2 <= len(name) <= 160:
                raise SystemExit("Institution name must be 2-160 characters.")
            row = c.execute(
                "INSERT INTO institutions(name) VALUES(%s) RETURNING id", (name,)
            ).fetchone()
            print("Institution created:", row["id"])
        if a.grant_platform_admin:
            email = a.grant_platform_admin.strip().lower()
            if c.execute(
                "SELECT 1 FROM profiles WHERE email=%s", (email,)
            ).fetchone():
                raise SystemExit(
                    "Use a separate platform email that is not a student or institution profile."
                )
            c.execute(
                "INSERT INTO platform_admins VALUES(%s) ON CONFLICT DO NOTHING",
                (email,),
            )
            c.execute("UPDATE platform_activations SET used_at=now() WHERE email=%s AND used_at IS NULL",(email,))
            token=token_urlsafe(32)
            c.execute("INSERT INTO platform_activations(token_hash,email) VALUES(%s,%s)",(sha256(token.encode()).hexdigest(),email))
            target=Path(__file__).resolve().parents[1]/'docs/SUPER_ADMIN_SETUP.private.txt'
            target.write_text('Platform email: '+email+'\nPrivate setup link (seven days):\nhttp://127.0.0.1:5173/super-admin?activation='+token+'\n',encoding='utf-8')
            print("Platform access reserved. Private setup link written to docs/SUPER_ADMIN_SETUP.private.txt. No email sent.")
        if not a.add and not a.grant_platform_admin:
            for row in c.execute(
                "SELECT id,name,signup_enabled FROM institutions ORDER BY name"
            ).fetchall():
                print(row)
finally:
    pool.close()
