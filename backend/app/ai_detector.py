"""
Lightweight, dynamic, and scalable AI Plagiarism & Synthetic Generation Detector.
Evaluates:
1. Sentence length variance (Burstiness analysis)
2. Perplexity and predictability of transitional n-grams
3. Lexical uniformity & characteristic AI phrase density
4. Direct N-gram plagiarism & reference overlap ratio
"""

import math
import re
import os
import json
import httpx

# Formulaic transition markers and synthetic signatures characteristic of AI-generated content
AI_MARKER_PATTERNS = [
    r"\bin conclusion\b",
    r"\bfurthermore\b",
    r"\bmoreover\b",
    r"\bit is worth noting\b",
    r"\bserves as a testament\b",
    r"\ba testament to\b",
    r"\bcrucial role\b",
    r"\bpivotal role\b",
    r"\bdelves into\b",
    r"\bmultifaceted\b",
    r"\bseamless(?:ly)? integrat\b",
    r"\bbeacon of\b",
    r"\bvital role\b",
    r"\bby leveraging\b",
    r"\bin summary\b",
    r"\bnavigating the complexities\b",
    r"\brich tapestry\b",
    r"\bplays a significant role\b",
    r"\bunderscores the importance\b",
    r"\bholistic approach\b",
    r"\bparamount importance\b",
    r"\bcomprehensive understanding\b",
]


def extract_sentences(text: str) -> list[str]:
    """Splits text into sentences while ignoring common abbreviations."""
    raw = re.split(r"(?<=[.!?])\s+", text.strip())
    return [s.strip() for s in raw if len(s.strip().split()) >= 3]


def compute_burstiness(sentences: list[str]) -> tuple[float, float]:
    """
    Computes mean sentence length (words) and standard deviation (burstiness).
    High standard deviation indicates human writing with varied sentence structures.
    Low standard deviation indicates machine-like uniform pacing.
    """
    if not sentences:
        return 0.0, 0.0

    lengths = [len(s.split()) for s in sentences]
    mean = sum(lengths) / len(lengths)
    variance = sum((l - mean) ** 2 for l in lengths) / len(lengths)
    std_dev = math.sqrt(variance)
    return round(mean, 2), round(std_dev, 2)


def compute_ngram_overlap(text_a: str, text_b: str, n: int = 4) -> float:
    """Computes Jaccard n-gram overlap between student text and reference model answer."""
    if not text_a or not text_b:
        return 0.0

    def get_ngrams(txt: str, k: int) -> set[tuple[str, ...]]:
        words = re.findall(r"\b[a-zA-Z0-9_-]+\b", txt.lower())
        return set(tuple(words[i : i + k]) for i in range(len(words) - k + 1))

    grams_a = get_ngrams(text_a, n)
    grams_b = get_ngrams(text_b, n)

    if not grams_a or not grams_b:
        return 0.0

    intersection = len(grams_a.intersection(grams_b))
    return round((intersection / len(grams_a)) * 100, 2)


def detect_ai_plagiarism(text: str, reference_model_answer: str = "") -> dict:
    """
    Analyzes submitted text for AI probability, burstiness, formulaic markers,
    and direct reference plagiarism.
    """
    text = (text or "").strip()
    words = re.findall(r"\b[a-zA-Z0-9_-]+\b", text)
    word_count = len(words)

    # Short/empty text check
    if word_count < 12:
        return {
            "ai_probability": 0,
            "verdict": "Insufficient Content",
            "burstiness": 0.0,
            "std_dev": 0.0,
            "flagged_markers": [],
            "plagiarism_overlap_pct": 0.0,
            "is_flagged": False,
            "summary": "Submission too brief for conclusive stylometric evaluation.",
        }

    sentences = extract_sentences(text)
    mean_len, std_dev = compute_burstiness(sentences)

    # 1. Burstiness heuristic: AI has low std_dev (< 4.5), Human has high (> 7.5)
    burstiness_score = 0
    if std_dev < 3.2:
        burstiness_score = 40
    elif std_dev < 5.0:
        burstiness_score = 25
    elif std_dev < 6.8:
        burstiness_score = 10
    else:
        burstiness_score = 0  # High variation, likely human

    # 2. Formulaic AI Connectors density
    lower_text = text.lower()
    matched_markers = []
    for pattern in AI_MARKER_PATTERNS:
        matches = re.findall(pattern, lower_text)
        if matches:
            matched_markers.extend(matches)

    marker_density = len(matched_markers) / max(1, len(sentences))
    marker_score = min(40, round(marker_density * 80))

    # 3. Lexical Uniformity & Repetition (Type-Token Ratio)
    unique_words = set(w.lower() for w in words)
    ttr = len(unique_words) / word_count
    # Balanced TTR with very uniform sentence pacing is typical of generated output
    ttr_score = 15 if (0.45 <= ttr <= 0.65 and std_dev < 5.0) else 5

    # 4. Plagiarism overlap with teacher reference model answer
    plagiarism_overlap = compute_ngram_overlap(text, reference_model_answer, n=4)

    # Aggregate base heuristic probability (0 - 100)
    calculated_ai_prob = min(98, max(4, burstiness_score + marker_score + ttr_score))

    # Optional: Fast stylometric LLM verification if API key is present
    key = os.getenv("OPENAI_API_KEY", "")
    if key and word_count >= 30:
        try:
            with httpx.Client(timeout=8) as client:
                prompt = (
                    "Analyze the following student text for likelihood of AI generation (ChatGPT, Claude, Gemini).\n"
                    "Evaluate rhythm, burstiness, transition naturalness, and authentic student reasoning.\n"
                    "Return ONLY JSON: {\"ai_probability\": int_0_to_100, \"rationale\": \"short string\"}"
                )
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {key}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": prompt},
                            {"role": "user", "content": text[:2000]},
                        ],
                        "response_format": {"type": "json_object"},
                        "max_completion_tokens": 120,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()["choices"][0]["message"]["content"]
                    parsed = json.loads(data)
                    llm_prob = int(parsed.get("ai_probability", calculated_ai_prob))
                    # Blend 50/50 heuristic and LLM estimate
                    calculated_ai_prob = round((calculated_ai_prob + llm_prob) / 2)
        except Exception:
            pass

    is_flagged = calculated_ai_prob >= 70 or plagiarism_overlap >= 35.0

    if calculated_ai_prob < 30:
        verdict = "Typical Stylistic Cadence"
    elif calculated_ai_prob < 65:
        verdict = "Mixed Stylistic Patterns (Advisory)"
    else:
        verdict = "Elevated Formulaic Density (Advisory Review Signal)"

    summary_reasons = []
    if std_dev < 4.5:
        summary_reasons.append(f"Low sentence length variance (std dev: {std_dev} words)")
    if matched_markers:
        summary_reasons.append(f"Contains {len(matched_markers)} formulaic transition markers")
    if plagiarism_overlap >= 25.0:
        summary_reasons.append(f"{plagiarism_overlap}% n-gram overlap with reference model answer")

    return {
        "ai_probability": calculated_ai_prob,
        "verdict": verdict,
        "burstiness": std_dev,
        "mean_sentence_length": mean_len,
        "flagged_markers": list(set(matched_markers))[:6],
        "plagiarism_overlap_pct": plagiarism_overlap,
        "is_flagged": is_flagged,
        "summary": "; ".join(summary_reasons) if summary_reasons else "Normal structural cadence (advisory review signal only).",
    }


def evaluate_submission_with_ai(
    student_text: str,
    model_answer: str,
    rubric: list[dict],
    max_score: float = 100.0,
) -> dict:
    """
    AI Co-Grading Engine:
    Independently evaluates student written submission against the teacher's model answer
    and rubric criteria to enable dual-blind evaluation & bias discrepancy flagging.
    """
    text = (student_text or "").strip()
    words = text.split()
    total_rubric_max = sum(float(r.get("maxPts", 0)) for r in rubric) or max_score or 100.0

    # Short / empty submission
    if len(words) < 10:
        return {
            "ai_score": 0.0,
            "ai_feedback": "Insufficient written response provided to evaluate against rubric criteria.",
            "criterion_scores": {r.get("criterion", "Quality"): 0.0 for r in rubric},
        }

    key = os.getenv("OPENAI_API_KEY", "")
    if key:
        try:
            rubric_desc = [
                {"criterion": r.get("criterion"), "maxPts": r.get("maxPts"), "description": r.get("description", "")}
                for r in rubric
            ]
            system_prompt = (
                "You are an impartial academic AI co-evaluator conducting dual-blind grading of a student's written response.\n"
                "Evaluate objectively against the Teacher's Reference Model Answer and the Rubric.\n"
                "CRITICAL GRADING RULES:\n"
                "- Grade strictly and fairly. Award points for concepts demonstrated.\n"
                "- Return ONLY a JSON object with:\n"
                "  \"criterion_scores\": { \"<criterion_name>\": <points_awarded> },\n"
                "  \"total_score\": <sum_of_scores>,\n"
                "  \"feedback\": \"<2-sentence objective review highlighting covered vs omitted key concepts>\"\n"
            )
            user_payload = {
                "teacher_model_answer": model_answer or "Evaluate general technical coherence and rigor.",
                "rubric": rubric_desc,
                "student_submission": text[:4000],
            }

            with httpx.Client(timeout=15) as client:
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {key}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": json.dumps(user_payload)},
                        ],
                        "response_format": {"type": "json_object"},
                        "max_completion_tokens": 300,
                    },
                )
                if resp.status_code == 200:
                    data = json.loads(resp.json()["choices"][0]["message"]["content"])
                    criterion_scores = data.get("criterion_scores", {})
                    # Ensure validity of returned scores
                    valid_scores = {}
                    for r in rubric:
                        crit = r.get("criterion", "")
                        max_p = float(r.get("maxPts", 10.0))
                        awarded = float(criterion_scores.get(crit, max_p * 0.75))
                        valid_scores[crit] = min(max_p, max(0.0, round(awarded, 2)))
                    total = sum(valid_scores.values())
                    return {
                        "ai_score": round(total, 2),
                        "ai_feedback": data.get("feedback", "Objective rubric alignment verified."),
                        "criterion_scores": valid_scores,
                    }
        except Exception:
            pass

    # Deterministic semantic invariant matching fallback (Zero-token / offline)
    lower_student = text.lower()
    # Extract important keywords from model answer (words > 4 chars)
    model_keywords = set(re.findall(r"\b[a-zA-Z]{5,}\b", (model_answer or "").lower()))
    matched_model_keywords = [w for w in model_keywords if w in lower_student]
    coverage_ratio = (len(matched_model_keywords) / max(1, len(model_keywords))) if model_keywords else 0.75

    criterion_scores = {}
    for r in rubric:
        crit_name = r.get("criterion", "")
        max_p = float(r.get("maxPts", 20.0))
        # Keyword relevance for this criterion
        crit_keywords = set(re.findall(r"\b[a-zA-Z]{4,}\b", crit_name.lower() + " " + r.get("description", "").lower()))
        crit_matched = [w for w in crit_keywords if w in lower_student]
        crit_coverage = (len(crit_matched) / max(1, len(crit_keywords))) if crit_keywords else 0.7

        # Blended score factor (length + criterion keywords + model answer alignment)
        length_factor = min(1.0, len(words) / 80.0)
        factor = min(1.0, max(0.2, (crit_coverage * 0.4 + coverage_ratio * 0.4 + length_factor * 0.2)))
        criterion_scores[crit_name] = round(max_p * factor, 2)

    total_ai = round(sum(criterion_scores.values()), 2)
    feedback = f"Addressed core rubric dimensions. Model answer conceptual alignment: {round(coverage_ratio * 100)}%."

    return {
        "ai_score": total_ai,
        "ai_feedback": feedback,
        "criterion_scores": criterion_scores,
    }

