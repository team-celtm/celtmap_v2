"""Apply checksum-verified, transactional migrations. Never drops application data."""

import hashlib
from pathlib import Path
import psycopg
from app.config import DATABASE_URL


def migrate():
    with psycopg.connect(DATABASE_URL) as conn:
        conn.execute("SELECT pg_advisory_xact_lock(71560701)")
        conn.execute("CREATE SCHEMA IF NOT EXISTS celtm")
        conn.execute("REVOKE ALL ON SCHEMA celtm FROM PUBLIC, anon, authenticated")
        conn.execute(
            "CREATE TABLE IF NOT EXISTS celtm.schema_migrations(name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz DEFAULT now())"
        )
        conn.execute("ALTER TABLE celtm.schema_migrations ENABLE ROW LEVEL SECURITY")
        for path in sorted((Path(__file__).parent / "migrations").glob("*.sql")):
            sql = path.read_text(encoding="utf-8")
            checksum = hashlib.sha256(sql.encode()).hexdigest()
            prior = conn.execute(
                "SELECT checksum FROM celtm.schema_migrations WHERE name=%s",
                (path.name,),
            ).fetchone()
            if prior:
                if prior[0] != checksum:
                    raise RuntimeError(f"Applied migration changed: {path.name}")
                continue
            conn.execute(sql)
            conn.execute(
                "INSERT INTO celtm.schema_migrations(name,checksum) VALUES(%s,%s)",
                (path.name, checksum),
            )
            print("Applied", path.name)
    print("Database migrations verified.")


if __name__ == "__main__":
    migrate()
