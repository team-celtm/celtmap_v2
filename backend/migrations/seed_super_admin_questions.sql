-- ==============================================================================
-- CELTM V2 SOVEREIGN QUESTION BANK & MULTI-MODAL INGESTION SCRIPT
-- ==============================================================================
-- This script feeds sovereign benchmark questions directly into PostgreSQL / Supabase.
-- Questions with types 'Short Answer' or 'Long Answer' automatically feed into both:
--   1. celtm.questions & celtm.question_versions (for CBT objective/subjective exams)
--   2. celtm.abl_scenarios (for Oral Defense and CELTM Write sessions)
-- Multiple Choice (MCQ) questions strictly feed the CBT exam engine.
-- ==============================================================================

DO $$
DECLARE
    v_mcq_qid UUID := gen_random_uuid();
    v_short_qid UUID := gen_random_uuid();
    v_long_qid UUID := gen_random_uuid();
BEGIN
    -- --------------------------------------------------------------------------
    -- 1. MCQ QUESTION (CBT Objective Benchmark Exam Only)
    -- --------------------------------------------------------------------------
    INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
    VALUES (v_mcq_qid, NULL, NULL, 'sa_kafka_idemp')
    ON CONFLICT (sample_key) DO UPDATE SET institution_id = NULL
    RETURNING id INTO v_mcq_qid;

    INSERT INTO celtm.question_versions (
        id, question_id, version, skill_id, stem, fingerprint, difficulty,
        question_type, rubric, answer_key, explanation, provenance, status, options, dimension
    ) VALUES (
        gen_random_uuid(),
        v_mcq_qid,
        1,
        celtm.skill_id('sys'),
        'In Apache Kafka, what configuration guarantees exactly-once processing semantics (EOS) across read-process-write stream workflows?',
        md5('in apache kafka, what configuration guarantees exactly-once processing semantics (eos) across read-process-write stream workflows?'),
        'Medium',
        'Multiple Choice (MCQ)',
        '{}'::jsonb,
        '{"index": 0}'::jsonb,
        'Enabling idempotence ensures sequence numbers per PID to prevent duplicate broker writes, and transactional coordination prevents ghost commits in stream pipelines.',
        'Super Admin Sovereign Bank',
        'approved',
        '[
            "acks=all, enable.idempotence=true, and processing.guarantee=exactly_once_v2",
            "acks=1, max.in.flight.requests.per.connection=5, and auto.commit=true",
            "acks=0, retries=0, and isolation.level=read_uncommitted",
            "replication.factor=1, min.insync.replicas=1, and buffer.memory=67108864"
        ]'::jsonb,
        'sys'
    ) ON CONFLICT DO NOTHING;

    -- --------------------------------------------------------------------------
    -- 2. SHORT ANSWER QUESTION (CBT + Oral Defense + CELTM Write Assessment Engine)
    -- --------------------------------------------------------------------------
    INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
    VALUES (v_short_qid, NULL, NULL, 'sa_outbox_pattern')
    ON CONFLICT (sample_key) DO UPDATE SET institution_id = NULL
    RETURNING id INTO v_short_qid;

    INSERT INTO celtm.question_versions (
        id, question_id, version, skill_id, stem, fingerprint, difficulty,
        question_type, rubric, answer_key, explanation, provenance, status, options, dimension
    ) VALUES (
        gen_random_uuid(),
        v_short_qid,
        1,
        celtm.skill_id('fra'),
        'In distributed microservices, which architectural pattern avoids 2-phase commit while preventing dual-write inconsistencies between an ACID relational database and an asynchronous message bus?',
        md5('in distributed microservices, which architectural pattern avoids 2-phase commit while preventing dual-write inconsistencies between an acid relational database and an asynchronous message bus?'),
        'Medium',
        'Short Answer (Deterministic)',
        '{}'::jsonb,
        '{"deterministicAnswer": "Transactional Outbox|Outbox Pattern|CDC Outbox"}'::jsonb,
        'The Transactional Outbox pattern guarantees atomicity between database mutations and outbound message publishing without distributed two-phase locking.',
        'Super Admin Sovereign Bank',
        'approved',
        '[]'::jsonb,
        'fra'
    ) ON CONFLICT DO NOTHING;

    -- Feed into Oral Defense & CELTM Write Scenarios:
    INSERT INTO celtm.abl_scenarios (
        id, career_id, career_name, difficulty, dimension, scenario_title,
        scenario_context, read_time_seconds, verbal_time_seconds,
        rubric_criteria, expected_invariants, sample_solution_outline
    ) VALUES (
        gen_random_uuid(),
        'global',
        'Global Academic Cohort',
        'medium',
        'fra',
        'Transactional Outbox Architecture Defense',
        'In distributed microservices, which architectural pattern avoids 2-phase commit while preventing dual-write inconsistencies between an ACID relational database and an asynchronous message bus? Present your architectural reasoning, transaction boundaries, and failure mitigations.',
        45,
        90,
        '[
            {"criterion": "Pattern Identification", "weight": 35, "description": "Clearly identifies Transactional Outbox and explains local database transaction atomicity."},
            {"criterion": "Dual-Write Failure Analysis", "weight": 35, "description": "Explains why dual-writes fail without distributed transactions (e.g. broker down after DB commit)."},
            {"criterion": "Relay Semantics", "weight": 30, "description": "Articulates CDC log tailing (Debezium) or polling publisher with at-least-once delivery."}
        ]'::jsonb,
        '[
            "Transactional Outbox",
            "Outbox Pattern",
            "Database update and outbox insertion occur within a single ACID transaction.",
            "Message publishing is decoupled from request-response execution path."
        ]'::jsonb,
        '1. Detail application writing both state and event records into local database tables in one transaction.\n2. Explain change data capture (CDC) engine tailing WAL.\n3. Address consumer deduplication with idempotency keys.'
    ) ON CONFLICT DO NOTHING;

    -- --------------------------------------------------------------------------
    -- 3. LONG ANSWER QUESTION (CBT + Oral Defense + CELTM Write Assessment Engine)
    -- --------------------------------------------------------------------------
    INSERT INTO celtm.questions (id, institution_id, author_id, sample_key)
    VALUES (v_long_qid, NULL, NULL, 'sa_raft_split_brain')
    ON CONFLICT (sample_key) DO UPDATE SET institution_id = NULL
    RETURNING id INTO v_long_qid;

    INSERT INTO celtm.question_versions (
        id, question_id, version, skill_id, stem, fingerprint, difficulty,
        question_type, rubric, answer_key, explanation, provenance, status, options, dimension
    ) VALUES (
        gen_random_uuid(),
        v_long_qid,
        1,
        celtm.skill_id('sys'),
        'In a 5-node Raft consensus cluster experiencing an asymmetric network partition isolating 2 nodes from the remaining 3, analyze how leader election, log replication quorum, and term escalation prevent split-brain anomalies and uncommitted dirty reads.',
        md5('in a 5-node raft consensus cluster experiencing an asymmetric network partition isolating 2 nodes from the remaining 3, analyze how leader election, log replication quorum, and term escalation prevent split-brain anomalies and uncommitted dirty reads.'),
        'Hard',
        'Long Answer (Rubric)',
        '{}'::jsonb,
        '{"modelAnswer": "In Raft, consensus requires a strict majority quorum (ceil((N+1)/2)). In a 5-node cluster, quorum is 3 nodes. The 2-node partition cannot form a majority, cannot elect a new leader, and cannot commit log entries. The 3-node partition maintains majority, processes writes, and commits entries. When the partition heals, nodes in the minority partition recognize the higher term and overwrite uncommitted logs."}'::jsonb,
        'Raft guarantees safety through majority quorum. A partition with fewer than (N/2 + 1) nodes can never commit entries because it cannot achieve the required acknowledgment count.',
        'Super Admin Sovereign Bank',
        'approved',
        '[]'::jsonb,
        'sys'
    ) ON CONFLICT DO NOTHING;

    -- Feed into Oral Defense & CELTM Write Scenarios:
    INSERT INTO celtm.abl_scenarios (
        id, career_id, career_name, difficulty, dimension, scenario_title,
        scenario_context, read_time_seconds, verbal_time_seconds,
        rubric_criteria, expected_invariants, sample_solution_outline
    ) VALUES (
        gen_random_uuid(),
        'global',
        'Global Academic Cohort',
        'hard',
        'sys',
        'Raft Consensus & Network Partition Defense',
        'In a 5-node Raft consensus cluster experiencing an asymmetric network partition isolating 2 nodes from the remaining 3, analyze how leader election, log replication quorum, and term escalation prevent split-brain anomalies and uncommitted dirty reads. Deliver your architectural defense covering quorum physics, term escalation, and partition reconciliation.',
        60,
        120,
        '[
            {"criterion": "Quorum & Majority Physics", "weight": 35, "description": "Formulates strict majority requirement (3 of 5 nodes) and demonstrates why minority cannot commit."},
            {"criterion": "Log Replication & Read Safety", "weight": 35, "description": "Explains how dirty reads and split-brain writes are prevented during minority leader isolation."},
            {"criterion": "Reconciliation & Term Monotonicity", "weight": 30, "description": "Details log truncation and term monotonicity when network partition is healed."}
        ]'::jsonb,
        '[
            "Quorum calculation: 3 of 5 nodes required for election and log commit.",
            "Minority partition cannot commit log entries even if an isolated leader exists.",
            "Higher term monotonic numbers force stale leaders to step down immediately upon contact."
        ]'::jsonb,
        '1. Establish cluster quorum formula: Q = floor(5/2) + 1 = 3.\n2. Prove minority partition of 2 nodes cannot win election or commit writes.\n3. Describe client behavior during partition and lease read safety.\n4. Walk through partition recovery and term reconciliation.'
    ) ON CONFLICT DO NOTHING;

END $$;
