import os
from contextlib import contextmanager
from psycopg_pool import ConnectionPool
from psycopg.rows import dict_row
from .config import DATABASE_URL

def configure_connection(conn):
    conn.execute("SET search_path TO celtm, public; SET statement_timeout = '15s'")
    conn.commit()

DB_POOL_MIN_SIZE = int(os.getenv("DB_POOL_MIN_SIZE", "1" if os.getenv("VERCEL") else "2"))
DB_POOL_MAX_SIZE = int(os.getenv("DB_POOL_MAX_SIZE", "4" if os.getenv("VERCEL") else "20"))

pool = ConnectionPool(
    DATABASE_URL or "postgresql://localhost/dummy",
    min_size=DB_POOL_MIN_SIZE,
    max_size=DB_POOL_MAX_SIZE,
    open=False,
    check=ConnectionPool.check_connection,
    configure=configure_connection,
    kwargs={"row_factory": dict_row, "connect_timeout": 15},
)


@contextmanager
def transaction():
    if pool.closed:
        pool.open()
    with pool.connection() as conn:
        with conn.transaction():
            yield conn


def read_batch(conn, queries):
    """Queue independent reads in one network round trip; retain transaction scope."""
    with conn.pipeline():
        cursors = [conn.execute(sql, params) for sql, params in queries]
    return [cursor.fetchall() for cursor in cursors]


def audit(conn, actor, action, entity_id, metadata=None):
    from psycopg.types.json import Jsonb
    conn.execute(
        "INSERT INTO audit_events(actor_id,action,entity_id,metadata) VALUES (%s,%s,%s,%s)",
        (actor, action, str(entity_id), Jsonb(metadata or {})),
    )
