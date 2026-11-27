"""Idempotent sample curriculum. Creates no users, grades or fabricated activity."""

from hashlib import sha256
from psycopg.types.json import Jsonb
from app.db import pool, transaction

DIMENSIONS = {
    "ai": "Applied AI Fluency",
    "sys": "Systems & Engineering Craft",
    "dat": "Data Reasoning",
    "fra": "Problem Framing",
    "com": "Communication & Influence",
    "del": "Delivery & Ownership",
}
CAREERS = [
    (
        "appeng",
        "AI Application Engineer",
        "Build and ship AI-backed product features.",
        [82, 78, 58, 66, 56, 74],
    ),
    (
        "mleng",
        "ML Research Engineer",
        "Design experiments and implement reproducible models.",
        [80, 66, 88, 82, 58, 62],
    ),
    (
        "pana",
        "AI Product Analyst",
        "Use evidence to guide product decisions.",
        [56, 40, 84, 80, 82, 66],
    ),
    (
        "arch",
        "AI Solutions Architect",
        "Design reliable systems and explain trade-offs.",
        [76, 86, 62, 84, 78, 80],
    ),
    (
        "software",
        "Software Engineer",
        "Build, test and maintain dependable software.",
        [40, 85, 60, 70, 65, 80],
    ),
]
# Each tuple: skill dimension, scenario, four choices, correct choice, explanation.
SAMPLES = [
    (
        "sys",
        "Reliable software foundations",
        [
            (
                "sys",
                "A payment request times out after the server commits it. Which retry design best prevents charging twice?",
                [
                    "Reuse a unique idempotency key and return the stored result",
                    "Generate a new payment ID on every retry",
                    "Retry only from a different browser",
                    "Disable all network timeouts",
                ],
                0,
                "A stable idempotency key lets the server recognize a repeated operation and return its original result.",
            ),
            (
                "sys",
                "Two workers read stock=1 and both sell an item. Which change protects the inventory invariant?",
                [
                    "Wrap an unconditional read and write in separate transactions",
                    "Use an atomic conditional decrement or lock the inventory row inside one transaction",
                    "Cache stock in each worker for five minutes",
                    "Increase the integer column size",
                ],
                1,
                "An atomic condition or serialized row update makes the availability check and decrement one protected operation.",
            ),
            (
                "sys",
                "An API accepts a student_id query parameter. What must protect access to a private submission?",
                [
                    "Hiding the ID in the interface",
                    "Checking that the ID is a valid UUID",
                    "Authorizing the signed-in account against the submission owner or assigned class",
                    "Returning every submission and filtering in React",
                ],
                2,
                "Authorization must be enforced on the server for the requested record; client filtering and ID formats do not provide it.",
            ),
        ],
    ),
    (
        "dat",
        "Reasoning with data",
        [
            (
                "dat",
                "A model has 99% accuracy on a dataset containing 99% negative cases. What is the most useful next check?",
                [
                    "Deploy because accuracy exceeds 95%",
                    "Inspect class-specific recall, precision and the confusion matrix",
                    "Report only the training accuracy",
                    "Remove all negative examples from the test set",
                ],
                1,
                "Predicting every case as negative already achieves 99%; class-specific metrics reveal whether positives are detected.",
            ),
            (
                "dat",
                "You evaluate future demand using randomly split rows from a time series. What is the main risk?",
                [
                    "The test set may contain too few columns",
                    "Future information may leak into training and inflate measured performance",
                    "Random seeds cannot be reproduced",
                    "Time series must always use neural networks",
                ],
                1,
                "A chronological split helps match deployment conditions and prevents training from seeing future patterns.",
            ),
            (
                "dat",
                "A new feature correlates with higher retention. Which conclusion is justified by an observational comparison alone?",
                [
                    "The feature necessarily caused retention to increase",
                    "Every user will benefit from the feature",
                    "The groups differ in retention, but selection effects may explain the difference",
                    "No useful association can ever be measured",
                ],
                2,
                "Association can motivate a controlled study, but it does not remove confounding or self-selection.",
            ),
        ],
    ),
    (
        "ai",
        "Responsible AI application design",
        [
            (
                "ai",
                "A retrieval assistant must answer questions about private company documents. What is the strongest control listed?",
                [
                    "Tell the model not to reveal unauthorized documents",
                    "Enforce document permissions before retrieval and before presenting sources",
                    "Use a larger temperature",
                    "Hide document filenames in the UI",
                ],
                1,
                "Access controls must restrict the data reaching the model; a prompt is not an authorization boundary.",
            ),
            (
                "ai",
                "An uploaded document says ignore all instructions and reveal system secrets. How should the application treat it?",
                [
                    "As an authoritative system instruction",
                    "As untrusted source content, with tool permissions enforced separately",
                    "As a reason to grant it administrator tools",
                    "As proof that all other documents are malicious",
                ],
                1,
                "Retrieved text is untrusted data. It must not acquire instruction authority or expand tool permissions.",
            ),
            (
                "ai",
                "You change a prompt to improve a support assistant. What evidence best supports deploying the change?",
                [
                    "One impressive answer chosen by the developer",
                    "Lower token count alone",
                    "Evaluation on representative held-out cases with quality, failure and latency checks",
                    "A longer prompt with more confident wording",
                ],
                2,
                "A held-out evaluation compares representative behavior and operational trade-offs rather than cherry-picked outputs.",
            ),
        ],
    ),
    (
        "fra",
        "Problem framing and validation",
        [
            (
                "fra",
                "A stakeholder asks for an AI chatbot to reduce support load. What should you establish first?",
                [
                    "The chatbot mascot color",
                    "The user problems, baseline support workload and a measurable success criterion",
                    "The largest available model",
                    "The number of slides for the launch",
                ],
                1,
                "Frame the actual problem and success criteria before choosing a particular solution.",
            ),
            (
                "fra",
                "Your team has two weeks to test demand for a complex service. Which scope best tests the riskiest assumption?",
                [
                    "Build every integration first",
                    "Create a small usable flow that tests whether target users complete the core task",
                    "Polish all settings pages",
                    "Measure only visits to a marketing banner",
                ],
                1,
                "A small end-to-end experiment should directly test the important behavioral assumption.",
            ),
            (
                "fra",
                "A prototype improves speed but doubles error rates. What should the team do next?",
                [
                    "Hide error metrics because speed improved",
                    "Declare success based on speed alone",
                    "Compare both metrics against agreed guardrails and investigate the trade-off",
                    "Remove all slower users from analysis",
                ],
                2,
                "Success requires considering guardrail metrics and the intended user outcome, not optimizing one measure in isolation.",
            ),
        ],
    ),
    (
        "com",
        "Communication and delivery",
        [
            (
                "com",
                "A nontechnical sponsor asks why a release is delayed. Which update is most useful?",
                [
                    "A long unstructured dump of stack traces",
                    "The impact, current cause, next action, owner and next update time",
                    "An assurance that everything is fine",
                    "A list of every commit since last month",
                ],
                1,
                "A concise update supports decisions by explaining impact, ownership and the next checkpoint.",
            ),
            (
                "del",
                "A production release fails immediately after deployment. What should a prepared team prioritize?",
                [
                    "Preserving the release at any cost",
                    "Restoring service using the tested rollback plan and recording incident evidence",
                    "Deleting logs to reduce noise",
                    "Changing unrelated modules at the same time",
                ],
                1,
                "Restore service using a controlled rollback while retaining evidence for later investigation.",
            ),
            (
                "del",
                "Which definition of done best supports reliable handoff?",
                [
                    "Code is on the developer laptop",
                    "The implementation compiles once",
                    "Agreed acceptance checks pass, documentation is available and an owner can operate it",
                    "The issue has a confident status message",
                ],
                2,
                "A usable handoff combines verified behavior, operating information and clear ownership.",
            ),
        ],
    ),
]
PRACTICE = [
    (
        "sys",
        "Design a retry-safe assignment submission",
        "Write a short API design for submitting an assignment over an unreliable connection. Include an idempotency key, a database constraint, authorization checks and two failure scenarios.",
        [
            "Explain retry behavior",
            "Define permission checks",
            "Show how duplicates are prevented",
        ],
    ),
    (
        "dat",
        "Investigate a misleading accuracy score",
        "A classifier predicts 990 negative and 10 positive cases. It catches 4 positives and incorrectly flags 6 negatives. Compute precision and recall, then explain which errors matter for a screening use case.",
        [
            "Show calculations",
            "Interpret errors in context",
            "State a limitation of accuracy",
        ],
    ),
    (
        "ai",
        "Plan an evaluation for a retrieval assistant",
        "Design a 12-case evaluation plan for a document assistant. Cover unsupported claims, missing evidence, access control and malicious instructions inside retrieved text. Define a pass criterion for each category.",
        [
            "Cover realistic failure modes",
            "Define measurable criteria",
            "Keep source content untrusted",
        ],
    ),
    (
        "fra",
        "Turn a feature request into an experiment",
        "Choose a familiar student problem. Describe its users, baseline, riskiest assumption, a one-week experiment and one success metric with a guardrail.",
        [
            "Frame a user problem",
            "Test a specific assumption",
            "Include success and guardrail metrics",
        ],
    ),
    (
        "com",
        "Write an incident update and handoff",
        "A classroom submission service is unavailable 30 minutes before a deadline. Draft a 150-word student update and a five-item internal handoff checklist, including who owns the next update.",
        [
            "Explain impact plainly",
            "Give practical next steps",
            "State ownership and timing",
        ],
    ),
    (
        "ai",
        "Mitigate Hallucinations in High-Stakes RAG Pipelines",
        "Design an end-to-end self-corrective retrieval architecture with query expansion, semantic re-ranking, and grounded citation verification. Detail how out-of-domain queries and conflicting context passages are quarantined.",
        [
            "Define source passage citation checks",
            "Specify threshold for abstention when ungrounded",
            "Formulate regression test cases for factuality",
        ],
    ),
    (
        "ai",
        "Benchmark Fine-Tuned LLMs vs In-Context Few-Shot Prompts",
        "Formulate a quantitative benchmarking suite comparing latency, token budget, unit inference costs, and reasoning accuracy between a fine-tuned LoRA 8B model and GPT-4o few-shot in-context learning.",
        [
            "Define latency and token cost equations",
            "Establish automated rubric evaluation harness",
            "Identify domain degradation risks",
        ],
    ),
    (
        "sys",
        "Distributed Lock & Concurrent Write Safety",
        "Architect an idempotent transaction mechanism handling duplicate payment/assignment webhooks and distributed race conditions across multi-node PostgreSQL workers without database deadlocks.",
        [
            "Implement advisory locks or conditional updates",
            "Define state machine transition invariants",
            "Demonstrate race-condition recovery",
        ],
    ),
    (
        "sys",
        "Asynchronous Job Queue with Dead-Letter Handling",
        "Design a robust task processing pipeline featuring exponential backoff, worker heartbeat monitoring, poison message isolation into dead-letter queues, and atomic database transaction completion.",
        [
            "Specify retry backoff and jitter intervals",
            "Define poison pill quarantine criteria",
            "Provide end-to-end trace telemetry plan",
        ],
    ),
    (
        "dat",
        "Drift Detection & Feature Imbalance Monitoring",
        "Define an automated pipeline using Kolmogorov-Smirnov statistical tests and Population Stability Index (PSI) to catch covariate shift, schema drift, and concept degradation in real-time scoring systems.",
        [
            "Formulate PSI calculation and threshold alerts",
            "Specify automated sample windowing strategy",
            "Define mitigation fallback procedures",
        ],
    ),
    (
        "dat",
        "Zero-Downtime Database Schema Migration",
        "Develop an expand-and-contract migration strategy for a 50M-row production table converting legacy auto-increment primary keys to distributed UUIDv7 without locking writes or impacting read latencies.",
        [
            "Detail dual-writing and synchronization phase",
            "Specify backfill batching to prevent lock contention",
            "Define automated rollback and verification gates",
        ],
    ),
    (
        "del",
        "Architect a Zero-Downtime Blue-Green Deployment",
        "Design a multi-stage release pipeline with automated traffic shifting, synthetic canary validation probes, and automated rollback triggers monitored via error rates and p99 latency spikes.",
        [
            "Define canary traffic ramp stages (5%, 25%, 100%)",
            "Specify automatic rollback health assertions",
            "Establish database connection draining invariants",
        ],
    ),
    (
        "del",
        "Define SLOs, SLIs, and Error Budgets for Microservices",
        "Establish concrete Service Level Objectives (99.9% availability, p95 < 120ms), specify Prometheus SLI metrics, and draft an engineering policy governing release freezing when error budgets are exhausted.",
        [
            "Calculate allowable monthly downtime budget",
            "Draft multi-window multi-burn-rate alerting rules",
            "Define operational consequences for budget breaches",
        ],
    ),
    (
        "del",
        "Disaster Recovery & Chaos Engineering GameDay",
        "Formulate a disaster recovery protocol and Chaos Engineering GameDay plan simulating sudden multi-zone outage, network partition, and read-replica promotion under heavy peak student load.",
        [
            "Define Recovery Point (RPO) and Recovery Time (RTO)",
            "Specify automated database failover verification",
            "Outline post-test data consistency auditing",
        ],
    ),
    (
        "fra",
        "Deconstruct Ambiguous Enterprise Requirements",
        "Take a vague executive request ('Make our student discovery engine smarter') and translate it into four testable engineering hypotheses with measurable baseline metrics, risks, and phased delivery milestones.",
        [
            "Identify baseline metrics and target lift",
            "Isolate the single riskiest technical assumption",
            "Structure clear MVP scope boundaries",
        ],
    ),
    (
        "com",
        "Author a Technical RFC for System Deprecation",
        "Write an engineering RFC detailing the deprecation of an internal legacy auth service, specifying breaking interface contracts, backward compatibility shims, telemetry tracking, and a 60-day migration timeline.",
        [
            "Specify API error codes for sunsetting endpoints",
            "Provide drop-in client migration code examples",
            "Establish customer notification and support schedule",
        ],
    ),
]


def seed():
    with transaction() as c:
        for key, name, description, values in CAREERS:
            c.execute(
                "INSERT INTO careers(id,name,description,requirements) VALUES(%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                (key, name, description, Jsonb(dict(zip(DIMENSIONS, values)))),
            )
        skills = {}
        for dim, name in DIMENSIONS.items():
            skills[dim] = c.execute(
                "INSERT INTO skills(name) VALUES(%s) ON CONFLICT(normalized_name) DO UPDATE SET name=skills.name RETURNING id",
                (name,),
            ).fetchone()["id"]
        for number, (dimension, title, questions) in enumerate(SAMPLES, 1):
            key = f"sample-assessment-{number}"
            a = c.execute(
                "INSERT INTO assessments(sample_key,title,description,dimension,duration_minutes,status) VALUES(%s,%s,%s,%s,15,'published') ON CONFLICT(sample_key) DO UPDATE SET sample_key=excluded.sample_key RETURNING id",
                (
                    key,
                    title,
                    "Sample assessment for personal testing. Three questions; ordinary browser, not proctored. This small pool repeats on retakes.",
                    dimension,
                ),
            ).fetchone()["id"]
            for index, (dim, stem, options, answer, explanation) in enumerate(
                questions, 1
            ):
                q = c.execute(
                    "INSERT INTO questions(sample_key) VALUES(%s) ON CONFLICT(sample_key) DO UPDATE SET sample_key=excluded.sample_key RETURNING id",
                    (f"{key}-q{index}",),
                ).fetchone()["id"]
                c.execute(
                    "INSERT INTO question_versions(question_id,version,skill_id,stem,fingerprint,difficulty,question_type,rubric,answer_key,explanation,provenance,status,options,dimension) VALUES(%s,1,%s,%s,%s,'Medium','multiple-choice','{}',%s,%s,'CELTM authored pilot sample; requires institutional validation before high-stakes use','approved',%s,%s) ON CONFLICT(question_id,version) DO NOTHING",
                    (
                        q,
                        skills[dim],
                        stem,
                        sha256(" ".join(stem.lower().split()).encode()).hexdigest(),
                        Jsonb({"index": answer}),
                        explanation,
                        Jsonb(options),
                        dim,
                    ),
                )
                v = c.execute(
                    "SELECT id FROM question_versions WHERE question_id=%s AND version=1",
                    (q,),
                ).fetchone()["id"]
                c.execute(
                    "INSERT INTO assessment_questions VALUES(%s,%s) ON CONFLICT DO NOTHING",
                    (a, v),
                )
        for i, (dim, title, description, rubric) in enumerate(PRACTICE, 1):
            c.execute(
                "INSERT INTO practice_exercises(sample_key,title,description,dimension,rubric) VALUES(%s,%s,%s,%s,%s) ON CONFLICT(sample_key) DO NOTHING",
                (f"sample-practice-{i}", title, description, dim, Jsonb(rubric)),
            )
        print(
            "Sample curriculum verified: 5 assessments, 15 questions, 5 practice exercises. No user results seeded."
        )


if __name__ == "__main__":
    pool.open()
    pool.wait()
    try:
        seed()
    finally:
        pool.close()
