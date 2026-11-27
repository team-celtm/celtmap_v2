import json
import os
import re
from uuid import UUID
from datetime import datetime, timezone
import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from psycopg.types.json import Jsonb
from .auth import current_user
from .db import transaction
from .ai_detector import detect_ai_plagiarism


def fail(status_code: int, detail: str):
    raise HTTPException(status_code=status_code, detail=detail)

router = APIRouter(prefix="/api/abl", tags=["application-based-learning"])


def normalize_career_slug(career_name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", career_name.lower()).strip("-")
    return slug or "engineering-systems"


def get_curated_scenarios_fallback(career_name: str, slug: str) -> list[dict]:
    """
    Role-specific, non-generic engineering scenarios across 3 difficulty tiers (Easy, Medium, Hard).
    Strictly tailored to each specific career specialization so questions are never generic across students.
    """
    norm = slug.lower().replace("-", " ")
    
    # 1. AI Application Engineer / LLM Systems
    if any(k in norm for k in ["ai", "application", "llm", "appeng"]):
        return [
            {
                "career_id": slug,
                "career_name": career_name,
                "difficulty": "easy",
                "dimension": "ai",
                "scenario_title": "Level 1: Vector Search Latency & Index Tradeoffs",
                "scenario_context": (
                    "Your RAG retrieval pipeline experiences severe p99 latency spikes (over 2.4s) when querying an 8-million vector collection. "
                    "The current setup uses exact flat cosine indexing in pgvector, which exhausts CPU cores during concurrent user queries. "
                    "Explain your strategy to migrate to approximate nearest neighbor (HNSW vs IVFFlat), including indexing memory overhead and recall evaluation."
                ),
                "read_time_seconds": 60,
                "verbal_time_seconds": 90,
                "rubric_criteria": [
                    "Articulates tradeoffs between HNSW (high RAM, fast query) vs IVFFlat (lower RAM, periodic re-clustering)",
                    "Specifies m and ef_construction parameter tuning for recall preservation",
                    "Details hybrid search combining BM25 keyword filtering with dense vector similarity",
                ],
                "expected_invariants": ["hnsw", "ivfflat", "recall vs latency", "pgvector", "ef_search", "quantization"],
                "sample_solution_outline": "Build an HNSW index with calibrated ef_construction=64 and m=16. Add scalar quantization to reduce RAM by 75% and evaluate recall against ground-truth cosine."
            },
            {
                "career_id": slug,
                "career_name": career_name,
                "difficulty": "medium",
                "dimension": "ai",
                "scenario_title": "Level 2: Streaming Token Timeout & RAG Hallucination Defense",
                "scenario_context": (
                    "Users report that during long-context generation, client WebSockets disconnect before token generation finishes. "
                    "Simultaneously, evaluation benchmarks reveal the model occasionally fabricates citations not present in retrieved context chunks. "
                    "How do you architect an asynchronous chunk streaming pipeline with continuous groundedness validation and partial response recovery?"
                ),
                "read_time_seconds": 75,
                "verbal_time_seconds": 105,
                "rubric_criteria": [
                    "Designs keep-alive heartbeat framing for streaming LLM HTTP/WebSocket connections",
                    "Implements post-retrieval reranking (e.g. Cohere rerank or cross-encoder) to maximize context relevance",
                    "Establishes strict citation verification guardrails that abort ungrounded claims before emitting to client",
                ],
                "expected_invariants": ["reranking", "groundedness guardrail", "websocket heartbeat", "token budget", "hallucination check"],
                "sample_solution_outline": "Implement cross-encoder reranking before prompt synthesis. Stream tokens through an active sliding buffer that checks entity assertions against chunks."
            },
            {
                "career_id": slug,
                "career_name": career_name,
                "difficulty": "hard",
                "dimension": "ai",
                "scenario_title": "Level 3: Multi-Model Inference Serving & Cold-Start Starvation",
                "scenario_context": (
                    "Your enterprise platform routes requests across multiple fine-tuned 70B parameter models deployed on Kubernetes GPU clusters. "
                    "During morning burst traffic, cold model instances take up to 45 seconds to load weights from object storage into VRAM, "
                    "causing GPU queue starvation and cascading HTTP 504 gateway timeouts. Detail your GPU orchestration, PagedAttention memory pooling, and pre-warming architecture."
                ),
                "read_time_seconds": 90,
                "verbal_time_seconds": 120,
                "rubric_criteria": [
                    "Proposes vLLM / TensorRT-LLM PagedAttention continuous batching to maximize KV-cache utilization",
                    "Uses speculative decoding or LoRA dynamic adapter hot-swapping instead of loading separate full 70B weights",
                    "Designs predictive pre-warming and local NVMe checkpoint caching to eliminate S3 pull latency",
                ],
                "expected_invariants": ["pagedattention", "lora adapter hot-swap", "kv-cache", "nvme cache", "continuous batching"],
                "sample_solution_outline": "Serve a unified base 70B model with dynamically loaded LoRA adapters per customer in GPU memory. Cache adapters locally on high-speed NVMe."
            }
        ]

    # 2. Cloud & Distributed Systems Engineer
    if any(k in norm for k in ["cloud", "distributed", "systems", "disteng", "infra"]):
        return [
            {
                "career_id": slug,
                "career_name": career_name,
                "difficulty": "easy",
                "dimension": "sys",
                "scenario_title": "Level 1: Cross-AZ Latency & Connection Pool Exhaustion",
                "scenario_context": (
                    "Microservices communicating across AWS Availability Zones observe unexpected 35ms latency overhead and database connection pool starvation. "
                    "Services deployed in us-east-1a are connecting to PostgreSQL primary instances in us-east-1b over un-routed default subnets. "
                    "Explain your network architecture adjustments, read-replica pooling, and AZ-affinity routing to mitigate cross-AZ egress costs and latency."
                ),
                "read_time_seconds": 60,
                "verbal_time_seconds": 90,
                "rubric_criteria": [
                    "Introduces AZ-aware load balancing / service mesh topology routing",
                    "Positions read replicas in each AZ with local connection proxies (PgBouncer)",
                    "Implements connection pool resizing with keepalive heartbeats",
                ],
                "expected_invariants": ["az-affinity", "pgbouncer", "read replica", "cross-az egress", "connection pooling"],
                "sample_solution_outline": "Route write traffic through dedicated AZ-local PgBouncer proxies and direct reads to local replicas. Enforce AZ-affinity in Kubernetes service routing."
            },
            {
                "career_id": slug,
                "career_name": career_name,
                "difficulty": "medium",
                "dimension": "sys",
                "scenario_title": "Level 2: Split-Brain Network Partition in Raft Consensus Cluster",
                "scenario_context": (
                    "A transient network partition isolates 2 nodes of a 5-node distributed consensus cluster from the remaining 3. "
                    "Clients on the isolated network partition attempt to commit write transactions, while the majority partition elects a new leader. "
                    "Walk through how Raft terms and quorum invariants prevent dirty writes, and how state reconciliation occurs when the network heals."
                ),
                "read_time_seconds": 75,
                "verbal_time_seconds": 105,
                "rubric_criteria": [
                    "Explains quorum write requirements (majority: (N/2)+1) preventing split-brain writes on minority node set",
                    "Details log replication terms, log matching invariant, and leader election pre-vote mechanism",
                    "Describes leader unseating and uncommitted entry truncation upon partition re-convergence",
                ],
                "expected_invariants": ["quorum majority", "raft term", "log matching", "split-brain", "heartbeat timeout"],
                "sample_solution_outline": "Minority partition cannot satisfy quorum of 3/5 votes, rejecting write requests. When partition merges, minority logs are rewritten to match the authoritative leader term."
            },
            {
                "career_id": slug,
                "career_name": career_name,
                "difficulty": "hard",
                "dimension": "sys",
                "scenario_title": "Level 3: Multi-Region Active-Active Database Failover with Conflict Resolution",
                "scenario_context": (
                    "Your global financial services platform must support active-active writes in both Frankfurt (eu-central-1) and Northern Virginia (us-east-1). "
                    "Under transatlantic fiber cuts, both regions must continue processing transactions locally without downtime. "
                    "Design your conflict-free data replication model (CRDT vs Last-Write-Wins), vector clock tracking, and invariant enforcement for financial balances."
                ),
                "read_time_seconds": 90,
                "verbal_time_seconds": 120,
                "rubric_criteria": [
                    "Differentiates between commutative CRDTs (for counters/sets) and distributed transactional consensus",
                    "Rejects naive Last-Write-Wins due to clock drift; proposes hybrid logical clocks (HLC) or account reservation escrow",
                    "Explains asynchronous cross-region reconciliation and ledger auditing invariants",
                ],
                "expected_invariants": ["crdt", "hybrid logical clock", "active-active", "escrow reservation", "reconciliation"],
                "sample_solution_outline": "Partition account balance spending quotas across regions via balance reservation tokens. Use delta-state CRDTs for independent regional updates."
            }
        ]

    # 3. Cybersecurity Analyst / Security Engineer
    if any(k in norm for k in ["security", "cyber", "analyst", "pentest"]):
        return [
            {
                "career_id": slug,
                "career_name": career_name,
                "difficulty": "easy",
                "dimension": "sys",
                "scenario_title": "Level 1: Cloud Metadata SSRF & IAM Credential Exfiltration",
                "scenario_context": (
                    "Security telemetry detects an external IP exploiting an image preview service to query http://169.254.169.254/latest/meta-data/. "
                    "The vulnerability allows Server-Side Request Forgery (SSRF) to dump temporary EC2 IAM role credentials. "
                    "Explain immediate incident containment steps, implementation of IMDSv2 session tokens, and network egress egress controls."
                ),
                "read_time_seconds": 60,
                "verbal_time_seconds": 90,
                "rubric_criteria": [
                    "Immediately revokes active STS credentials tied to the compromised IAM role",
                    "Enforces IMDSv2 with mandatory PUT token session headers and hop count limit of 1",
                    "Implements URL validation whitelist, DNS rebinding defenses, and egress firewall rules",
                ],
                "expected_invariants": ["imdsv2", "ssrf", "sts token revocation", "hop limit", "dns rebinding"],
                "sample_solution_outline": "Enforce IMDSv2 requiring token headers and set metadata token response hop limit to 1. Revoke the IAM role's active sessions immediately."
            },
            {
                "career_id": slug,
                "career_name": career_name,
                "difficulty": "medium",
                "dimension": "sys",
                "scenario_title": "Level 2: JWT Algorithm Confusion & Public Key Substitution Attack",
                "scenario_context": (
                    "Penetration testing discovers that the API gateway's JWT validation routine accepts tokens with algorithm header 'HS256' "
                    "signed with the identity provider's RS256 public key. Attackers successfully forge administrative access tokens. "
                    "Detail the cryptographic breakdown, why public keys can be misused as HMAC secrets, and how to harden verification libraries."
                ),
                "read_time_seconds": 75,
                "verbal_time_seconds": 105,
                "rubric_criteria": [
                    "Explains algorithm confusion where RS256 public key is treated as symmetric HMAC shared secret",
                    "Explicitly restricts accepted algorithms at verification time (whitelist RS256 only)",
                    "Enforces strict JWKS key ID validation and prevents runtime algorithm header switching",
                ],
                "expected_invariants": ["algorithm confusion", "jwks", "rs256 vs hs256", "key id validation", "cryptographic agility"],
                "sample_solution_outline": "Enforce a hardcoded algorithm whitelist expecting only RS256. Ignore the header's 'alg' claim and use isolated public key instances."
            },
            {
                "career_id": slug,
                "career_name": career_name,
                "difficulty": "hard",
                "dimension": "del",
                "scenario_title": "Level 3: Compromised CI/CD Runner & Supply Chain Injection",
                "scenario_context": (
                    "An audit of your GitHub Actions self-hosted runners reveals an attacker executed code injection via an untrusted pull request workflow. "
                    "The adversary may have accessed build secrets and injected backdoored dependencies into container images deployed to production. "
                    "Outline your forensic containment procedure, SLSA Level 3 provenance verification, and zero-trust runner re-architecture."
                ),
                "read_time_seconds": 90,
                "verbal_time_seconds": 120,
                "rubric_criteria": [
                    "Isolates and replaces all self-hosted runners with ephemeral, isolated firewalled VMs",
                    "Rotates all deployment keys, container registry credentials, and cloud secrets immediately",
                    "Implements cryptographic image signing (Cosign/Sigstore) and SBOM verification in admissions controllers",
                ],
                "expected_invariants": ["slsa", "cosign/sigstore", "ephemeral runners", "sbom", "admission controller"],
                "sample_solution_outline": "Rotate all pipeline secrets and deploy ephemeral single-use runners. Enforce Cosign cryptographic container signature checks in Kubernetes."
            }
        ]

    # 4. Full Stack Architect / Software Engineer
    return [
        {
            "career_id": slug,
            "career_name": career_name,
            "difficulty": "easy",
            "dimension": "sys",
            "scenario_title": f"Level 1: Read-Heavy Cache Invalidation for {career_name}",
            "scenario_context": (
                f"Your production application for {career_name} experiences intermittent stale reads following database mutations. "
                "A Redis cache sits in front of PostgreSQL with a 15-minute TTL. Users report seeing updated state only after refreshing repeatedly. "
                "Explain your approach to eliminate stale reads while preventing cache stampede under heavy load."
            ),
            "read_time_seconds": 60,
            "verbal_time_seconds": 90,
            "rubric_criteria": [
                "Identifies write-through or cache-aside explicit invalidation on DB commit",
                "Explains prevention of cache stampede (mutex, probabilistic early expiration, or staggered TTL)",
                "Defines fallback when Redis is temporarily unreachable",
            ],
            "expected_invariants": ["cache-aside", "write-through", "cache stampede", "ttl", "atomic invalidation"],
            "sample_solution_outline": "Mutate primary DB first. Upon commit, explicitly evict the cache key. Use single-flight mutexes to prevent stampedes on cache misses."
        },
        {
            "career_id": slug,
            "career_name": career_name,
            "difficulty": "medium",
            "dimension": "dat",
            "scenario_title": f"Level 2: Duplicate Webhook & Idempotent Processing in {career_name}",
            "scenario_context": (
                f"External webhook providers deliver updates to your {career_name} ingestion pipeline. "
                "Due to network retries, identical webhook payloads are delivered multiple times within seconds. "
                "Duplicate processing leads to double-billing or corrupted state machine transitions. How do you design an idempotent ingestion layer?"
            ),
            "read_time_seconds": 75,
            "verbal_time_seconds": 105,
            "rubric_criteria": [
                "Proposes idempotency keys or message fingerprinting (SHA-256)",
                "Uses database unique constraints or distributed locks (Redis SETNX / PostgreSQL advisory locks)",
                "Distinguishes between in-flight duplicate suppression vs permanent duplicate deduplication",
            ],
            "expected_invariants": ["idempotency key", "advisory lock", "deduplication window", "transaction boundary", "exponential backoff"],
            "sample_solution_outline": "Compute deterministic payload hash. Insert into an idempotent ledger table with a unique constraint before executing business logic."
        },
        {
            "career_id": slug,
            "career_name": career_name,
            "difficulty": "hard",
            "dimension": "del",
            "scenario_title": f"Level 3: Zero-Downtime Database Migration & Failover for {career_name}",
            "scenario_context": (
                f"You need to alter a critical 40-million row table in your {career_name} platform to replace a 32-bit integer primary key "
                "with distributed UUIDv7 without write downtime or table locks over 50ms. "
                "Walk through your step-by-step expand-and-contract migration strategy and automated rollback triggers."
            ),
            "read_time_seconds": 90,
            "verbal_time_seconds": 120,
            "rubric_criteria": [
                "Details the Expand/Contract dual-writing pattern without long table locks",
                "Specifies asynchronous backfill in small batched transactions with throttling",
                "Defines automated canary verification and cutover health invariants",
            ],
            "expected_invariants": ["expand-and-contract", "dual-write", "batched backfill", "lock timeout", "cutover validation"],
            "sample_solution_outline": "Add nullable UUIDv7 column. Deploy app dual-writing both columns. Backfill batches asynchronously, verify parity, and switch reads."
        }
    ]


def generate_scenarios_with_ai(career_name: str, slug: str) -> list[dict] | None:
    model = os.getenv("OPENAI_CHAT_MODEL", "gpt-4o-mini")
    key = os.getenv("OPENAI_API_KEY", "")
    if not key:
        return None
    try:
        prompt = (
            f"You are a Principal Software Architect conducting an oral engineering examination for a candidate targeting the role: '{career_name}'.\n"
            "Generate exactly 3 progressive, realistic verbal defense scenarios:\n"
            "1. easy: A fundamental production issue (e.g. caching, latency, indexing, race condition)\n"
            "2. medium: A distributed system or pipeline challenge (e.g. idempotency, event ordering, partition failure, rate limiting)\n"
            "3. hard: A critical high-stakes architectural crisis (e.g. zero-downtime migration, multi-region failover, consensus breakdown, split-brain recovery)\n\n"
            "Return a strict JSON object with a 'scenarios' list containing exactly 3 items with fields:\n"
            "- difficulty: 'easy' | 'medium' | 'hard'\n"
            "- dimension: 'sys' | 'ai' | 'dat' | 'fra' | 'del'\n"
            "- scenario_title: short punchy technical incident title\n"
            "- scenario_context: a realistic 3-to-4 sentence production crisis scenario detailing the architecture, symptoms, and constraints\n"
            "- read_time_seconds: 45 for easy, 60 for medium, 75 for hard\n"
            "- verbal_time_seconds: 90 for easy, 105 for medium, 120 for hard\n"
            "- rubric_criteria: list of 3 specific technical expectations (evaluated strictly post-exam, NOT shown during exam)\n"
            "- expected_invariants: list of 4-5 technical concepts\n"
            "- sample_solution_outline: 2-sentence summary of the ideal architectural resolution"
        )
        with httpx.Client(timeout=25) as client:
            resp = client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {key}"},
                json={
                    "model": model,
                    "messages": [
                        {"role": "system", "content": "You output strict JSON with a 'scenarios' array of exactly 3 scenarios."},
                        {"role": "user", "content": prompt},
                    ],
                    "response_format": {"type": "json_object"},
                    "max_completion_tokens": 1400,
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                content = json.loads(data["choices"][0]["message"]["content"])
                if "scenarios" in content and len(content["scenarios"]) == 3:
                    return content["scenarios"]
    except Exception:
        pass
    return None


def get_or_create_scenarios_for_career(c, career_name: str, force_new: bool = False) -> list[dict]:
    """
    SaaS-Grade Token Optimization with On-Demand Dynamic Generation:
    Reuses existing cached scenarios in PostgreSQL to minimize token consumption.
    When force_new=True, dynamically calls OpenAI to generate 3 novel scenarios.
    """
    slug = normalize_career_slug(career_name)
    existing = []
    if not force_new:
        existing = c.execute(
            """SELECT * FROM abl_scenarios
               WHERE career_id=%s OR career_id='global' OR dimension=%s
               ORDER BY created_at DESC, CASE difficulty WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 WHEN 'hard' THEN 3 ELSE 4 END
               LIMIT 3""",
            (slug, slug),
        ).fetchall()

        if len(existing) >= 3:
            order = {"easy": 1, "medium": 2, "hard": 3}
            existing.sort(key=lambda s: order.get(s.get("difficulty", "medium"), 2))
            return existing[:3]

    generated = generate_scenarios_with_ai(career_name, slug)
    if not generated:
        generated = get_curated_scenarios_fallback(career_name, slug)

    saved_scenarios = []
    if not force_new and existing:
        saved_scenarios.extend(existing)

    for s in generated:
        if len(saved_scenarios) >= 3:
            break
        row = c.execute(
            """INSERT INTO abl_scenarios(career_id, career_name, difficulty, dimension, scenario_title,
                                         scenario_context, read_time_seconds, verbal_time_seconds,
                                         rubric_criteria, expected_invariants, sample_solution_outline)
               VALUES(%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               RETURNING *""",
            (
                slug,
                career_name,
                s.get("difficulty", "medium"),
                s.get("dimension", "sys"),
                s.get("scenario_title", "Engineering Scenario"),
                s.get("scenario_context", "Explain your architectural trade-offs."),
                s.get("read_time_seconds", 45),
                s.get("verbal_time_seconds", 90),
                Jsonb(s.get("rubric_criteria", [])),
                Jsonb(s.get("expected_invariants", [])),
                s.get("sample_solution_outline", ""),
            ),
        ).fetchone()
        saved_scenarios.append(row)

    order = {"easy": 1, "medium": 2, "hard": 3}
    saved_scenarios.sort(key=lambda s: order.get(s.get("difficulty", "medium"), 2))
    return saved_scenarios[:3]


import random


def sanitize_scenario_for_student(s: dict, include_answers: bool = False) -> dict:
    sanitized = {
        "id": str(s["id"]),
        "career_id": s.get("career_id"),
        "career_name": s.get("career_name"),
        "difficulty": s.get("difficulty"),
        "dimension": s.get("dimension") or "sys",
        "scenario_title": s.get("scenario_title"),
        "scenario_context": s.get("scenario_context"),
        "constraints": s.get("constraints") or [],
        "deliverable": s.get("deliverable") or "Defend your architectural approach and technical invariants.",
        "submission_mode": s.get("submission_mode", "verbal"),
        "read_time_seconds": s.get("read_time_seconds", 45),
        "verbal_time_seconds": s.get("verbal_time_seconds", 90),
        "write_time_seconds": s.get("write_time_seconds", 300),
        "time_limit_seconds": s.get("time_limit_seconds", 120),
        "invariant_count": len(s.get("expected_invariants") or []),
    }
    if include_answers:
        sanitized["expected_invariants"] = s.get("expected_invariants")
        sanitized["sample_solution_outline"] = s.get("sample_solution_outline")
        sanitized["rubric_criteria"] = s.get("rubric_criteria")
        sanitized["eval_criteria"] = s.get("eval_criteria")
    return sanitized


@router.get("/session")
def get_abl_session(assessmentId: str | None = None, user=Depends(current_user)):
    """
    Returns the student's active ABL session and past completed history.
    Reuses existing cached scenarios in PostgreSQL to minimize token consumption.
    Assigns randomized alternating modes (verbal vs written) per question, or follows teacher instructions.
    Withholds sample solutions and expected invariants from active candidate sessions.
    """
    with transaction() as c:
        career_name = ""
        if assessmentId:
            try:
                a_row = c.execute("SELECT title, description, dimension FROM assessments WHERE id=%s", (assessmentId,)).fetchone()
                if a_row:
                    title = a_row.get("title", "")
                    if "]" in title:
                        cand = title.split("]")[-1].strip()
                        if cand:
                            career_name = cand
                    elif a_row.get("description"):
                        desc = a_row["description"]
                        for prefix in ["Role: ", "Target Role: ", "Specialization: "]:
                            if prefix in desc:
                                career_name = desc.split(prefix)[1].split("\n")[0].strip()
                                break
            except Exception:
                pass

        if not career_name:
            profile = c.execute(
                "SELECT career_goal, career_id FROM profiles WHERE id=%s", (user["id"],)
            ).fetchone()
            career_name = (profile.get("career_goal") or "").strip() or "Senior Software Engineer"

        slug = normalize_career_slug(career_name)

        # 1. Check for active in-progress attempt
        active_attempt = c.execute(
            "SELECT * FROM abl_attempts WHERE student_id=%s AND status='in_progress' ORDER BY created_at DESC LIMIT 1",
            (user["id"],),
        ).fetchone()

        # If active attempt exists with scenarios, preserve it and its timestamps across logins
        if active_attempt and active_attempt.get("scenario_ids"):
            s_ids = active_attempt["scenario_ids"]
            scenarios = c.execute(
                "SELECT * FROM abl_scenarios WHERE id=ANY(%s::uuid[])",
                (s_ids,),
            ).fetchall()
            order = {"easy": 1, "medium": 2, "hard": 3}
            scenarios.sort(key=lambda s: order.get(s.get("difficulty", "medium"), 2))
        else:
            # First visit or starting fresh proctored exam drill
            scenarios = get_or_create_scenarios_for_career(c, career_name)
            scenario_ids = [str(s["id"]) for s in scenarios]
            active_attempt = c.execute(
                """INSERT INTO abl_attempts(student_id, career_id, career_name, scenario_ids, current_index, status, responses)
                   VALUES(%s, %s, %s, %s, 0, 'in_progress', '[]'::jsonb)
                   RETURNING *""",
                (user["id"], slug, career_name, Jsonb(scenario_ids)),
            ).fetchone()

        # 3. Fetch past completed attempts for history
        history = c.execute(
            "SELECT id, career_name, total_score, feedback_summary, created_at, completed_at, readiness_impact FROM abl_attempts WHERE student_id=%s AND status='completed' ORDER BY completed_at DESC LIMIT 5",
            (user["id"],),
        ).fetchall()

        # 4. Mandatory Institutional Composition: Exactly 2/3 Audio (verbal) and 1 Written
        seed_val = str(active_attempt["id"])
        rng = random.Random(seed_val)
        pattern_choices = [
            ["verbal", "verbal", "written"],
            ["verbal", "written", "verbal"],
        ]
        assigned_modes = rng.choice(pattern_choices)

        for idx, s in enumerate(scenarios):
            mode = assigned_modes[idx % len(assigned_modes)]
            s["submission_mode"] = mode

        # Global fallback mode represents the current active question's mode
        curr_idx = min(active_attempt.get("current_index", 0), len(scenarios) - 1) if scenarios else 0
        current_question_mode = scenarios[curr_idx].get("submission_mode", "verbal") if scenarios and curr_idx < len(scenarios) else "verbal"

        is_completed = active_attempt.get("status") == "completed" or user.get("role") in ("admin", "teacher")
        safe_scenarios = [sanitize_scenario_for_student(s, include_answers=is_completed) for s in scenarios]

        return {
            "attempt": active_attempt,
            "scenarios": safe_scenarios,
            "currentIndex": active_attempt["current_index"],
            "careerName": career_name,
            "submissionMode": current_question_mode,
            "history": history,
            "isPreloaded": True,
        }


@router.post("/generate-new")
def generate_new_abl_session(assessmentId: UUID | None = None, user=Depends(current_user)):
    """
    Generates a brand new situational assessment drill on demand at will,
    even if the learner already took one today. Re-randomizes per-question modes.
    """
    with transaction() as c:
        career_name = ""
        if assessmentId:
            try:
                a_row = c.execute("SELECT title, description, dimension FROM assessments WHERE id=%s", (assessmentId,)).fetchone()
                if a_row:
                    title = a_row.get("title", "")
                    if "]" in title:
                        cand = title.split("]")[-1].strip()
                        if cand:
                            career_name = cand
                    elif a_row.get("description"):
                        desc = a_row["description"]
                        for prefix in ["Role: ", "Target Role: ", "Specialization: "]:
                            if prefix in desc:
                                career_name = desc.split(prefix)[1].split("\n")[0].strip()
                                break
            except Exception:
                pass

        if not career_name:
            profile = c.execute(
                "SELECT career_goal, career_id FROM profiles WHERE id=%s", (user["id"],)
            ).fetchone()
            career_name = (profile.get("career_goal") or "").strip() or "Senior Software Engineer"

        slug = normalize_career_slug(career_name)

        # 1. Complete/archive existing active attempt
        c.execute(
            """UPDATE abl_attempts
               SET status='completed', feedback_summary='Completed on-demand drill reset', completed_at=now()
               WHERE student_id=%s AND status='in_progress'""",
            (user["id"],),
        )

        # 2. Fetch or create scenarios for this career
        scenarios = get_or_create_scenarios_for_career(c, career_name)
        scenario_ids = [str(s["id"]) for s in scenarios]

        new_attempt = c.execute(
            """INSERT INTO abl_attempts(student_id, career_id, career_name, scenario_ids, current_index, status, responses, is_on_demand)
               VALUES(%s, %s, %s, %s, 0, 'in_progress', '[]'::jsonb, true)
               RETURNING *""",
            (user["id"], slug, career_name, Jsonb(scenario_ids)),
        ).fetchone()

        # 3. Mandatory Institutional Composition: Exactly 2/3 Audio (verbal) and 1 Written
        seed_val = str(new_attempt["id"])
        rng = random.Random(seed_val)
        pattern_choices = [
            ["verbal", "verbal", "written"],
            ["verbal", "written", "verbal"],
        ]
        assigned_modes = rng.choice(pattern_choices)
        for idx, s in enumerate(scenarios):
            s["submission_mode"] = assigned_modes[idx % len(assigned_modes)]

        history = c.execute(
            "SELECT id, career_name, total_score, feedback_summary, created_at, completed_at, readiness_impact FROM abl_attempts WHERE student_id=%s AND status='completed' ORDER BY completed_at DESC LIMIT 5",
            (user["id"],),
        ).fetchall()

        safe_scenarios = [sanitize_scenario_for_student(s, include_answers=False) for s in scenarios]

        return {
            "attempt": new_attempt,
            "scenarios": safe_scenarios,
            "currentIndex": 0,
            "careerName": career_name,
            "submissionMode": scenarios[0]["submission_mode"] if scenarios else "verbal",
            "history": history,
            "isPreloaded": True,
            "isOnDemand": True,
        }


@router.post("/session/reset")
def reset_abl_session(user=Depends(current_user)):
    """
    Closes the current in-progress attempt and starts a clean verbal defense attempt.
    """
    with transaction() as c:
        c.execute(
            "UPDATE abl_attempts SET status='completed', completed_at=now() WHERE student_id=%s AND status='in_progress'",
            (user["id"],),
        )
    return {"ok": True}


@router.post("/session/exit")
def exit_abl_session(user=Depends(current_user)):
    """
    Marks any active in-progress verbal/written session as completed/attempted on exam exit.
    """
    with transaction() as c:
        c.execute(
            """UPDATE abl_attempts 
               SET status='completed', completed_at=now(), feedback_summary=COALESCE(NULLIF(feedback_summary,''), 'Oral Architectural Defense attempted and exited by candidate')
               WHERE student_id=%s AND status='in_progress'""",
            (user["id"],),
        )
    return {"ok": True}


@router.post("/evaluate")
async def evaluate_abl_verbal_answer(
    attempt_id: UUID = Form(...),
    scenario_id: UUID = Form(...),
    transcript: str = Form(""),
    audio: UploadFile | None = File(None),
    submission_mode: str = Form("verbal"),
    user=Depends(current_user),
):
    """
    Evaluates the student's verbal or written response with:
    - Robust audio transcription error handling (no silent swallowing of failures).
    - Concurrency row locking (SELECT FOR UPDATE) to prevent race conditions.
    - Idempotency checks to prevent duplicate responses or progression corruption on retry.
    - Strict enforcement that submitted scenario matches the active current_index.
    - Non-blocking external AI processing outside of database transactions.
    """
    spoken_text = transcript.strip()

    # 1. Transcribe audio with Whisper if audio file provided and transcript empty
    key = os.getenv("OPENAI_API_KEY", "")
    audio_bytes = None
    if audio:
        try:
            audio_bytes = await audio.read()
            if audio_bytes and len(audio_bytes) > 25 * 1024 * 1024:
                fail(413, "Audio recording exceeds maximum allowed size (25 MB).")
            # Persist audio recording to disk for teacher verification
            if audio_bytes:
                os.makedirs(os.path.join("uploads", "abl_recordings"), exist_ok=True)
                save_dest = os.path.join("uploads", "abl_recordings", f"{attempt_id}_{scenario_id}.webm")
                with open(save_dest, "wb") as f:
                    f.write(audio_bytes)
        except HTTPException:
            raise
        except Exception as e:
            fail(500, f"Failed to process audio recording: {str(e)}")

    if not spoken_text and audio_bytes:
        if not key:
            fail(503, "OpenAI API key not configured for audio transcription.")
        try:
            with httpx.Client(timeout=30) as client:
                files = {"file": (audio.filename or "recording.webm", audio_bytes, audio.content_type or "audio/webm")}
                data = {"model": "whisper-1"}
                whisper_resp = client.post(
                    "https://api.openai.com/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {key}"},
                    files=files,
                    data=data,
                )
                if whisper_resp.status_code == 200:
                    spoken_text = whisper_resp.json().get("text", "").strip()
                else:
                    fail(502, f"Audio transcription service error (status {whisper_resp.status_code}). Please retry your submission.")
        except httpx.HTTPError:
            fail(502, "Speech transcription network timeout. Please retry your recording.")
        except HTTPException:
            raise
        except Exception as e:
            fail(500, f"Failed to transcribe audio: {str(e)}")

    if not spoken_text:
        spoken_text = "No substantive verbal response provided by candidate."

    # 2. Fast DB check to validate ownership, current question sequence, and idempotency
    with transaction() as c:
        scenario = c.execute("SELECT * FROM abl_scenarios WHERE id=%s", (scenario_id,)).fetchone()
        attempt = c.execute("SELECT * FROM abl_attempts WHERE id=%s AND student_id=%s", (attempt_id, user["id"])).fetchone()

        if not scenario or not attempt:
            fail(404, "Scenario or Attempt record not found.")

        if attempt.get("status") == "completed":
            fail(400, "Exam session is completed. Exactly 3 questions are allowed per oral defense session.")

        curr_idx = attempt.get("current_index", 0)
        scenario_ids = [str(s) for s in (attempt.get("scenario_ids") or [])]

        # Idempotency check: if this question was already evaluated, return the existing evaluation safely
        existing_resp = next(
            (r for r in (attempt.get("responses") or []) if str(r.get("scenario_id")) == str(scenario_id)),
            None,
        )
        if existing_resp:
            return {
                "ok": True,
                "evaluation": existing_resp,
                "isCompleted": attempt.get("status") == "completed",
                "nextIndex": curr_idx,
                "overallScore": float(attempt.get("total_score") or 0),
                "readinessImpact": float(attempt.get("readiness_impact") or 0) if attempt.get("status") == "completed" else None,
            }

        if curr_idx >= len(scenario_ids) or scenario_ids[curr_idx] != str(scenario_id):
            fail(409, f"Submitted scenario does not match the current assigned question (expected index {curr_idx}).")

    # 3. Grade using AI Evaluator OUTSIDE the database transaction
    model = os.getenv("OPENAI_CHAT_MODEL", "gpt-4o-mini")
    criteria = scenario.get("rubric_criteria") or []
    invariants = scenario.get("expected_invariants") or []
    eval_result = None

    words = spoken_text.strip().split()
    if len(words) < 5 or spoken_text == "No substantive verbal response provided by candidate.":
        eval_result = {
            "technical_score": 0,
            "tradeoff_score": 0,
            "communication_score": 0,
            "total_score": 0,
            "feedback": "No substantive verbal response provided. Candidate must speak aloud to defend architectural invariants.",
            "matched_invariants": [],
        }
    elif key:
        try:
            system_prompt = (
                "You are a rigorous Staff Software Architect and exam proctor evaluating a student's spoken response to an architectural engineering scenario.\n"
                "CRITICAL GRADING RULES - DO NOT INFLATE SCORES:\n"
                "- If the student gave no substantive response, spoke gibberish, or failed to address the technical prompt, award 0 points across all categories.\n"
                "- Grade STRICTLY and REALISTICALLY on a 100-point scale based solely on concrete evidence in the transcript:\n"
                "  1. technical_score (0 to 40): Did they correctly identify the required invariants, data structures, and architectural mechanisms?\n"
                "  2. tradeoff_score (0 to 30): Did they explicitly analyze trade-offs, failure modes, scale, consistency, or rollback guardrails?\n"
                "  3. communication_score (0 to 30): Was the verbal delivery structured, concise, and professional?\n"
                "Return strict JSON with:\n"
                "- technical_score (int 0-40)\n"
                "- tradeoff_score (int 0-30)\n"
                "- communication_score (int 0-30)\n"
                "- total_score (int 0-100, exactly sum of the three)\n"
                "- feedback (a concise 2-sentence objective assessment of demonstrated knowledge vs missing invariants)\n"
                "- matched_invariants (list of exact invariant strings from expected that were genuinely demonstrated in the transcript)"
            )
            user_payload = {
                "scenario_title": scenario["scenario_title"],
                "scenario_context": scenario["scenario_context"],
                "expected_invariants": invariants,
                "passing_criteria": criteria,
                "candidate_transcript": spoken_text,
            }

            with httpx.Client(timeout=25) as client:
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {key}"},
                    json={
                        "model": model,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": json.dumps(user_payload)},
                        ],
                        "response_format": {"type": "json_object"},
                        "max_completion_tokens": 500,
                    },
                )
                if resp.status_code == 200:
                    eval_result = json.loads(resp.json()["choices"][0]["message"]["content"])
        except Exception:
            eval_result = None

    if not eval_result:
        # Deterministic keyword-matching heuristic fallback (strict, non-inflated)
        lower = spoken_text.lower()
        matched = [inv for inv in invariants if inv.lower() in lower]
        tech = min(40, round(len(matched) * 10))
        tradeoff = min(30, round(len(words) * 0.4)) if len(matched) > 0 else 0
        comm = min(30, round(len(words) * 0.3)) if len(words) >= 10 else 5
        total = tech + tradeoff + comm
        eval_result = {
            "technical_score": tech,
            "tradeoff_score": tradeoff,
            "communication_score": comm,
            "total_score": total,
            "feedback": f"Addressed {len(matched)} of {len(invariants)} key invariants. Ensure rollback and failure modes are explicitly detailed.",
            "matched_invariants": matched,
        }

    # AI Plagiarism & Synthetic Generation check (non-blocking)
    plag_report = detect_ai_plagiarism(spoken_text, scenario.get("sample_solution_outline", ""))

    response_entry = {
        "scenario_id": str(scenario_id),
        "difficulty": scenario["difficulty"],
        "title": scenario["scenario_title"],
        "transcript": spoken_text,
        "submission_mode": submission_mode,
        "audio_url": f"/api/abl/recordings/{attempt_id}/{scenario_id}" if audio_bytes else None,
        "scores": {
            "technical": eval_result.get("technical_score", 0),
            "tradeoff": eval_result.get("tradeoff_score", 0),
            "communication": eval_result.get("communication_score", 0),
            "total": eval_result.get("total_score", 0),
        },
        "feedback": eval_result.get("feedback", "Assessment recorded."),
        "matched_invariants": eval_result.get("matched_invariants", []),
        "ai_probability": plag_report.get("ai_probability", 0),
        "plagiarism_report": plag_report,
        "submitted_at": datetime.now(timezone.utc).isoformat(),
    }

    # 4. Fast, isolated DB write with ROW LOCK (FOR UPDATE) to prevent race conditions
    with transaction() as c:
        attempt = c.execute(
            "SELECT * FROM abl_attempts WHERE id=%s AND student_id=%s FOR UPDATE",
            (attempt_id, user["id"]),
        ).fetchone()

        if not attempt or attempt.get("status") == "completed":
            fail(400, "Attempt is no longer active.")

        curr_idx = attempt.get("current_index", 0)
        scenario_ids = [str(s) for s in (attempt.get("scenario_ids") or [])]

        # Double check idempotency under row lock
        existing_resp = next(
            (r for r in (attempt.get("responses") or []) if str(r.get("scenario_id")) == str(scenario_id)),
            None,
        )
        if existing_resp:
            return {
                "ok": True,
                "evaluation": existing_resp,
                "isCompleted": attempt.get("status") == "completed",
                "nextIndex": curr_idx,
                "overallScore": float(attempt.get("total_score") or 0),
                "readinessImpact": float(attempt.get("readiness_impact") or 0) if attempt.get("status") == "completed" else None,
            }

        if curr_idx >= len(scenario_ids) or scenario_ids[curr_idx] != str(scenario_id):
            fail(409, "Concurrent submission conflict detected. The active question has already advanced.")

        updated_responses = (attempt.get("responses") or []) + [response_entry]
        next_index = curr_idx + 1
        total_scenarios = len(scenario_ids)
        is_completed = next_index >= total_scenarios

        overall_score = round(
            sum(r["scores"]["total"] for r in updated_responses) / len(updated_responses), 1
        ) if updated_responses else 0.0

        if is_completed:
            readiness_impact = round(max(3.0, overall_score * 0.15), 1)
            c.execute(
                """UPDATE abl_attempts
                   SET responses=%s, current_index=%s, status='completed',
                       total_score=%s, readiness_impact=%s, feedback_summary=%s, completed_at=now()
                   WHERE id=%s""",
                (
                    Jsonb(updated_responses),
                    next_index,
                    overall_score,
                    readiness_impact,
                    f"Completed 3-scenario oral defense with overall capability score {overall_score}%. Readiness impact: +{readiness_impact}%.",
                    attempt_id,
                ),
            )
        else:
            readiness_impact = None
            c.execute(
                """UPDATE abl_attempts
                   SET responses=%s, current_index=%s, total_score=%s
                   WHERE id=%s""",
                (Jsonb(updated_responses), next_index, overall_score, attempt_id),
            )

    return {
        "ok": True,
        "evaluation": response_entry,
        "isCompleted": is_completed,
        "nextIndex": next_index,
        "overallScore": overall_score,
        "readinessImpact": readiness_impact,
    }


@router.get("/recordings/{attempt_id}/{scenario_id}")
def get_abl_recording(attempt_id: UUID, scenario_id: UUID, user=Depends(current_user)):
    recording_path = os.path.join("uploads", "abl_recordings", f"{attempt_id}_{scenario_id}.webm")
    if not os.path.exists(recording_path):
        fail(404, "Recording audio file not found on server.")
    return FileResponse(recording_path, media_type="audio/webm")

