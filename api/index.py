import sys
import os

# Put backend directory on sys.path for Vercel Serverless execution
root_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
backend_dir = os.path.join(root_dir, "backend")
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.main import app

# Export ASGI application handler for Vercel
handler = app
