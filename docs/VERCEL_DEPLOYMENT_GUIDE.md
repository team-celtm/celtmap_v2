# Deploying CELTMAP V2 to Vercel (Frontend & Backend Guide)

This guide provides step-by-step instructions for deploying **CELTMAP V2** to **Vercel** (`vercel.com/celtmglobal-6283s-projects`) from the GitHub repository:  
[`https://github.com/team-celtm/celtmap_v2`](https://github.com/team-celtm/celtmap_v2)

---

## 1. Architectural Paths on Vercel

```mermaid
flowchart LR
    subgraph "Option A: All-in-One Vercel Monorepo (Included)"
        V1["Vercel Project (team-celtm/celtmap_v2)"] --> V2["Edge CDN: Vite React Frontend"]
        V1 --> V3["Serverless Function: api/index.py (FastAPI)"]
        V3 --> S1["Supabase PostgreSQL (via pooler)"]
    end

    subgraph "Option B: Decoupled Production (Recommended for Real Cohorts)"
        V4["Vercel (Frontend only)"] --> CDN["Global Edge CDN"]
        B1["Dedicated Container (Render / Railway / AWS / VPS)"] --> FASTAPI["Persistent FastAPI Daemon"]
        CDN -.->|/api calls or VITE_API_URL| FASTAPI
        FASTAPI --> S2["Supabase PostgreSQL"]
    end
```

### Option A: All-in-One Full-Stack on Vercel
- **How it works**: Uses the configured [`vercel.json`](../vercel.json) and [`api/index.py`](../api/index.py). Vercel builds the React frontend to `frontend/dist` and spins up the FastAPI backend as a Python Serverless Function under `/api/*`.
- **Ideal for**: Rapid unified deployment, staging, demos, zero extra infrastructure costs.
- **Vercel Hobby Tier Consideration**: Vercel Serverless on the Hobby tier enforces a strict **10-second request timeout**. Audio transcription (OpenAI Whisper) and multi-turn rubric evaluation (GPT-4o) should be monitored for latency.

### Option B: Decoupled Architecture (Enterprise / Real Cohorts)
- **Frontend on Vercel**: High-speed global edge distribution with custom domain (`celtmap.celtm.com`).
- **Backend on Container Host** (Render, Railway, Fly.io, or VPS): Persistent FastAPI process (`uvicorn app.main:app`), persistent connection pooling, no 10-second timeout ceiling, and disk persistence for candidate audio `.webm` recordings.

---

## 2. Step-by-Step Deployment on Vercel

### Step 1: Open Your Vercel Dashboard
Navigate to your team dashboard:  
`https://vercel.com/celtmglobal-6283s-projects`

### Step 2: Import the Repository
1. Click the **"+ Create New"** button in the upper-right corner and select **"Project"**.
2. Under **"Import Git Repository"**, search for or select:  
   👉 **`team-celtm/celtmap_v2`**
3. Click **"Import"**.

---

### Step 3: Configure Project Build Settings

#### For Option A (All-in-One Full-Stack):
The repository contains a pre-configured [`vercel.json`](../vercel.json).
- **Framework Preset**: `Vite` (or `Other`)
- **Root Directory**: `./` (leave as default root)
- **Build Command**: `npm --prefix frontend install && npm --prefix frontend run build` (handled automatically by `vercel.json`)
- **Output Directory**: `frontend/dist` (handled automatically by `vercel.json`)

#### For Option B (Frontend Only on Vercel):
- **Framework Preset**: `Vite`
- **Root Directory**: Click "Edit" and choose `frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`

---

### Step 4: Configure Environment Variables

In the **"Environment Variables"** section during import (or under **Settings > Environment Variables**), add the following keys from your `backend/.env`:

| Variable Name | Environment | Value Description |
|---|---|---|
| `DATABASE_URL` | Production, Preview | Supabase connection pooler URI (`postgresql://postgres:...@aws-0-...pooler.supabase.com:6543/postgres?sslmode=require`) |
| `SUPABASE_URL` | Production, Preview | `https://[YOUR_PROJECT_REF].supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Production, Preview | Supabase anon / publishable API key |
| `SUPABASE_SERVICE_ROLE_KEY` | Production, Preview | Supabase service_role key (for admin & invite provisioning) |
| `OPENAI_API_KEY` | Production, Preview | OpenAI API key (`sk-...`) for Whisper transcription and rubric grading |
| `AI_ENABLED` | Production, Preview | `true` |
| `CORS_ORIGINS` | Production, Preview | `https://celtmap.celtm.com,https://celtmap.vercel.app` (includes your production domain) |
| `PUBLIC_APP_URL` | Production, Preview | `https://celtmap.celtm.com` (or your assigned Vercel URL) |
| `AUTH_REDIRECT_URL` | Production, Preview | `https://celtmap.celtm.com` |
| `COOKIE_SECURE` | Production | `true` |
| `BREVO_API_KEY` | Production, Preview | Brevo REST API key for email delivery |
| `SMTP_HOST` | Production, Preview | `smtp-relay.brevo.com` |
| `SMTP_PORT` | Production, Preview | `587` |
| `SMTP_USER` | Production, Preview | Brevo account username |
| `SMTP_PASSWORD` | Production, Preview | Brevo SMTP master key |
| `SMTP_FROM_EMAIL` | Production, Preview | Authorized sender email (e.g. `noreply@celtm.com` or verified sender) |
| `VITE_API_URL` *(Only for Option B)* | Production, Preview | URL of your external backend container (e.g. `https://api.celtm.com`) |

---

### Step 5: Deploy & Verify
1. Click **"Deploy"**.
2. Vercel will install dependencies, execute `npm run build`, bundle serverless functions for `api/index.py`, and assign a deployment URL (e.g., `https://celtmap-v2-....vercel.app`).
3. Test the deployment:
   - Navigate to `/api/health` to confirm the FastAPI backend responds with database connectivity:
     ```json
     { "status": "ok", "db": "connected" }
     ```
   - Open the web application and verify login, candidate registration, and assessment room navigation.

---

### Step 6: Assign Your Custom Domain
1. In the Vercel project dashboard, go to **Settings > Domains**.
2. Add your custom domain: **`celtmap.celtm.com`** (or replace the older project assignment).
3. If replacing the existing `celtmap-v2` project on `celtmap.celtm.com`:
   - Either navigate to the existing `celtmap-v2` project > **Settings > Git** and change the connected repository to **`team-celtm/celtmap_v2`**, OR
   - Disconnect the domain from the old project and attach it to the new `celtmap_v2` project.
