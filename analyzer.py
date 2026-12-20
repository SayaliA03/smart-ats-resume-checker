"""
SmartATS — Pure Python Resume Keyword & ATS Score Analyzer
Zero external dependencies (uses only Python standard library).

Scoring Breakdown (0 to 100):
  1. Keyword & Skill Match (40 pts)  — overlap with JD skills & top terms
  2. TF-IDF Cosine Similarity (25 pts) — NLP document similarity
  3. Section Completeness (20 pts)   — checks standard ATS sections & contact info
  4. Impact & Action Quality (15 pts) — strong action verbs & quantified metrics
"""

from __future__ import annotations

import math
import re
from collections import Counter
from typing import Dict, List, Set, Tuple

STOP_WORDS: Set[str] = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "have",
    "in", "is", "it", "of", "on", "or", "that", "the", "this", "to", "was", "were",
    "will", "with", "we", "you", "your", "our", "their", "they", "them", "been",
    "being", "can", "could", "should", "would", "may", "might", "must", "shall",
    "into", "over", "under", "about", "after", "before", "between", "through",
    "during", "using", "used", "use", "work", "working", "worked", "experience",
    "experienced", "knowledge", "strong", "good", "excellent", "ability", "able",
    "skills", "skill", "team", "role", "job", "looking", "seeking", "candidate",
    "responsibilities", "requirements", "required", "preferred", "plus", "years",
    "year", "etc", "such", "also", "well", "who", "all", "any", "more", "most",
    "not", "but", "both", "than", "then", "when", "where", "which", "while",
    "help", "build", "building", "develop", "developing", "create", "creating",
    "including", "across", "within", "new", "make", "making", "per", "via",
    "high", "level", "hands", "understanding", "familiarity", "proficiency",
}

TECH_SKILLS_VOCAB: Set[str] = {
    "python", "java", "javascript", "typescript", "c", "c++", "c#", "sql", "mysql",
    "postgresql", "mongodb", "sqlite", "html", "css", "react", "angular", "vue",
    "nodejs", "node.js", "express", "flask", "django", "fastapi", "streamlit",
    "pandas", "numpy", "scipy", "matplotlib", "seaborn", "scikit-learn", "sklearn",
    "tensorflow", "pytorch", "keras", "nlp", "opencv", "git", "github", "docker",
    "kubernetes", "aws", "azure", "gcp", "linux", "bash", "excel", "powerbi",
    "power bi", "tableau", "rest", "api", "apis", "graphql", "json", "redis",
    "machine learning", "deep learning", "data analysis", "data science",
    "data visualization", "feature engineering", "cross-validation", "statistics",
    "regression", "classification", "clustering", "computer vision", "tailwind",
    "bootstrap", "responsive design", "redux", "next.js", "nextjs", "pytest",
    "unit testing", "ci/cd", "agile", "scrum", "oop", "dsa", "algorithms",
    "data structures", "etl", "spark", "airflow", "langchain", "rag", "llm",
    "figma", "postman", "jira", "vscode", "jupyter",
}

ACTION_VERBS: Set[str] = {
    "achieved", "analyzed", "architected", "automated", "built", "collaborated",
    "created", "debugged", "delivered", "deployed", "designed", "developed",
    "engineered", "enhanced", "evaluated", "executed", "generated", "implemented",
    "improved", "increased", "integrated", "launched", "led", "managed", "migrated",
    "modeled", "optimized", "organized", "presented", "reduced", "refactored",
    "researched", "resolved", "scaled", "simplified", "streamlined", "tested",
    "trained", "transformed", "visualized", "wrote",
}

SECTION_PATTERNS: Dict[str, List[str]] = {
    "Summary / Objective": [r"\bsummary\b", r"\bobjective\b", r"\bprofile\b", r"\babout me\b"],
    "Skills": [r"\bskills\b", r"\btechnical skills\b", r"\btechnologies\b", r"\btech stack\b"],
    "Projects": [r"\bprojects\b", r"\bacademic projects\b", r"\bkey projects\b"],
    "Education": [r"\beducation\b", r"\bbachelor\b", r"\bb\.?tech\b", r"\bb\.?e\.?\b", r"\bmca\b", r"\bdegree\b", r"\buniversity\b"],
    "Experience / Internships": [r"\bexperience\b", r"\binternship\b", r"\bintern\b", r"\bemployment\b", r"\bwork history\b"],
    "Certifications / Achievements": [r"\bcertifications?\b", r"\bachievements?\b", r"\bawards?\b", r"\bhackathon\b"],
}


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").lower()).strip()


def tokenize(text: str) -> List[str]:
    """Extract clean alphanumeric tokens while keeping tech terms like c++, c#, node.js."""
    cleaned = normalize_text(text)
    raw = re.findall(r"[a-z][a-z0-9+#.\-/]*", cleaned)
    tokens: List[str] = []
    for tok in raw:
        tok = tok.strip(".-/")
        if len(tok) <= 1 and tok not in {"c", "r"}:
            continue
        if tok in STOP_WORDS:
            continue
        tokens.append(tok)
    return tokens


def extract_vocab_skills(text: str) -> Set[str]:
    """Find known technical skills (single- and multi-word phrases) present in text."""
    norm = normalize_text(text)
    found: Set[str] = set()
    for skill in TECH_SKILLS_VOCAB:
        pattern = r"(?<![a-z0-9])" + re.escape(skill) + r"(?![a-z0-9])"
        if re.search(pattern, norm):
            found.add(skill)
    return found


def tfidf_cosine_similarity(doc_a: str, doc_b: str) -> float:
    """
    Compute classic TF-IDF cosine similarity between two documents (0.0 to 1.0)
    using only Python stdlib math & collections.
    """
    toks_a = tokenize(doc_a)
    toks_b = tokenize(doc_b)
    if not toks_a or not toks_b:
        return 0.0

    vocab = set(toks_a) | set(toks_b)
    cnt_a = Counter(toks_a)
    cnt_b = Counter(toks_b)
    len_a = len(toks_a)
    len_b = len(toks_b)

    vec_a: Dict[str, float] = {}
    vec_b: Dict[str, float] = {}

    for term in vocab:
        df = int(term in cnt_a) + int(term in cnt_b)
        idf = math.log((1 + 2) / (1 + df)) + 1.0  # smoothed IDF
        vec_a[term] = (cnt_a.get(term, 0) / len_a) * idf
        vec_b[term] = (cnt_b.get(term, 0) / len_b) * idf

    dot = sum(vec_a[t] * vec_b[t] for t in vocab)
    mag_a = math.sqrt(sum(v * v for v in vec_a.values()))
    mag_b = math.sqrt(sum(v * v for v in vec_b.values()))
    if mag_a == 0.0 or mag_b == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (mag_a * mag_b)))


def extract_top_jd_keywords(jd_text: str, limit: int = 18) -> List[str]:
    """Combine detected tech skills with highest-frequency domain words from JD."""
    jd_skills = sorted(extract_vocab_skills(jd_text))
    toks = [t for t in tokenize(jd_text) if len(t) >= 3]
    freq = Counter(toks)
    ordered = list(jd_skills)
    seen = set(ordered)
    for word, _count in freq.most_common(limit * 2):
        if word not in seen and not word.isdigit():
            ordered.append(word)
            seen.add(word)
        if len(ordered) >= limit:
            break
    return ordered[:limit]


def check_sections(resume_text: str) -> Tuple[List[str], List[str]]:
    norm = normalize_text(resume_text)
    present: List[str] = []
    missing: List[str] = []
    for section, patterns in SECTION_PATTERNS.items():
        if any(re.search(pat, norm) for pat in patterns):
            present.append(section)
        else:
            missing.append(section)
    return present, missing


def check_contact_info(resume_text: str) -> Dict[str, bool]:
    has_email = bool(re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", resume_text))
    has_phone = bool(re.search(r"(\+?\d[\d\s\-()]{8,14}\d)", resume_text))
    has_linkedin = "linkedin" in resume_text.lower()
    has_github = "github" in resume_text.lower()
    return {
        "email": has_email,
        "phone": has_phone,
        "linkedin": has_linkedin,
        "github": has_github,
    }


def check_job_role_match(resume_text: str, job_role: str) -> Dict[str, object]:
    """Check how well the candidate's resume reflects the target job role terms."""
    role_tokens = tokenize(job_role)
    if not role_tokens:
        return {"matched": [], "missing": [], "pct": 0.0}

    norm_resume = normalize_text(resume_text)
    unique_terms = list(dict.fromkeys(role_tokens))
    matched: List[str] = []
    missing: List[str] = []
    for term in unique_terms:
        pat = r"(?<![a-z0-9])" + re.escape(term) + r"(?![a-z0-9])"
        if re.search(pat, norm_resume):
            matched.append(term)
        else:
            missing.append(term)
    pct = round((len(matched) / max(len(unique_terms), 1)) * 100.0, 1)
    return {"matched": matched, "missing": missing, "pct": pct}


def analyze_resume(
    resume_text: str,
    jd_text: str,
    job_role: str = "",
    company_name: str = "",
) -> Dict[str, object]:
    """Run full ATS compatibility analysis tailored to user's target company & job role."""
    resume_text = (resume_text or "").strip()
    jd_text = (jd_text or "").strip()
    job_role = (job_role or "").strip()
    company_name = (company_name or "").strip()

    if not resume_text or not jd_text:
        return {"error": "Both Resume text and Company Job Description are required."}

    # Combine job role title with company requirements so role terms are weighted in NLP matching
    combined_jd = f"{job_role}\n{jd_text}" if job_role else jd_text
    role_match = check_job_role_match(resume_text, job_role)

    # 1. Keyword & Skill Match (40 pts)
    jd_skills = extract_vocab_skills(combined_jd)
    resume_skills = extract_vocab_skills(resume_text)
    jd_keywords = extract_top_jd_keywords(combined_jd, limit=18)

    norm_resume = normalize_text(resume_text)
    matched_keywords: List[str] = []
    missing_keywords: List[str] = []

    for kw in jd_keywords:
        pat = r"(?<![a-z0-9])" + re.escape(kw) + r"(?![a-z0-9])"
        if re.search(pat, norm_resume):
            matched_keywords.append(kw)
        else:
            missing_keywords.append(kw)

    extra_skills = sorted(resume_skills - jd_skills)[:12]
    kw_ratio = len(matched_keywords) / max(len(jd_keywords), 1)
    keyword_score = round(kw_ratio * 40.0, 1)

    # 2. TF-IDF Cosine Similarity (25 pts)
    raw_cosine = tfidf_cosine_similarity(resume_text, combined_jd)
    # Typical strong resume-JD cosine falls around 0.25–0.60, so scale smoothly
    scaled_sim = min(1.0, raw_cosine / 0.52)
    similarity_score = round(scaled_sim * 25.0, 1)

    # 3. Section Completeness & Contact (20 pts)
    present_sections, missing_sections = check_sections(resume_text)
    contact = check_contact_info(resume_text)
    sec_pts = (len(present_sections) / len(SECTION_PATTERNS)) * 15.0
    contact_pts = (sum(1 for v in contact.values() if v) / 4.0) * 5.0
    section_score = round(sec_pts + contact_pts, 1)

    # 4. Impact & Action Quality (15 pts)
    resume_tokens = tokenize(resume_text)
    found_verbs = sorted(set(resume_tokens) & ACTION_VERBS)
    metrics_found = re.findall(
        r"\b\d+(?:\.\d+)?\s*(?:%|percent|x|\+|k|m|hours?|hrs?|days?|months?|years?|users?|models?|projects?)\b",
        resume_text.lower(),
    )
    verb_pts = min(1.0, len(found_verbs) / 6.0) * 8.0
    metric_pts = min(1.0, len(metrics_found) / 4.0) * 7.0
    impact_score = round(verb_pts + metric_pts, 1)

    total_score = round(min(100.0, keyword_score + similarity_score + section_score + impact_score), 1)

    if total_score >= 80:
        tier = "Strong Match"
        tier_key = "strong"
    elif total_score >= 62:
        tier = "Good Match"
        tier_key = "good"
    elif total_score >= 42:
        tier = "Needs Work"
        tier_key = "needs"
    else:
        tier = "Low Match"
        tier_key = "low"

    # Build actionable tips tailored to the target company & role
    tips: List[str] = []
    target_label = f"{company_name} — {job_role}" if (company_name and job_role) else (job_role or company_name or "this role")
    if role_match["missing"]:
        miss_role = ", ".join(role_match["missing"][:4])
        tips.append(f"For {target_label}, align your Summary/Objective headline with role terms: {miss_role}.")
    if missing_keywords:
        top_miss = ", ".join(missing_keywords[:5])
        tips.append(f"Add missing priority requirements from {target_label} naturally in your Skills or Projects: {top_miss}.")
    if not contact["email"] or not contact["phone"]:
        tips.append("Include a professional Email address and Phone number in your resume header.")
    if not contact["linkedin"] or not contact["github"]:
        tips.append("Add clickable LinkedIn and GitHub links — recruiters expect them for tech roles.")
    if missing_sections:
        tips.append(f"Consider adding standard ATS sections: {', '.join(missing_sections[:3])}.")
    if len(found_verbs) < 5:
        tips.append("Start bullet points with strong action verbs (e.g., Built, Engineered, Automated, Optimized, Deployed).")
    if len(metrics_found) < 3:
        tips.append("Quantify your impact with numbers (e.g., 'Improved accuracy by 14%', 'Reduced load time by 35%').")
    word_count = len(resume_text.split())
    if word_count < 160:
        tips.append("Your resume looks quite short — aim for 250–600 words for a rich 1-page student resume.")
    elif word_count > 850:
        tips.append("Consider trimming to a crisp 1-page resume (under 750 words) for fresher/intern roles.")
    if not tips:
        tips.append("Great job! Your resume aligns strongly with this job description. Tailor your top 2 bullets for extra polish.")

    return {
        "engine": "python_stdlib_tfidf",
        "company_name": company_name,
        "job_role": job_role,
        "role_match": role_match,
        "overall_score": total_score,
        "tier": tier,
        "tier_key": tier_key,
        "breakdown": {
            "keyword_match": {"score": keyword_score, "max": 40},
            "semantic_similarity": {"score": similarity_score, "max": 25, "raw_cosine": round(raw_cosine, 4)},
            "section_completeness": {"score": section_score, "max": 20},
            "impact_quality": {"score": impact_score, "max": 15},
        },
        "matched_keywords": matched_keywords,
        "missing_keywords": missing_keywords,
        "extra_skills": extra_skills,
        "present_sections": present_sections,
        "missing_sections": missing_sections,
        "contact": contact,
        "action_verbs_found": found_verbs,
        "quantified_metrics_count": len(metrics_found),
        "word_count": word_count,
        "tips": tips,
    }
