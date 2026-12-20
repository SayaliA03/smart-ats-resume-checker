# 🚀 SmartATS — Resume Keyword & ATS Score Checker (Pure Python + Web)

A clean, **zero-dependency Python NLP project** that checks how well a resume matches a target Job Description using **TF-IDF Cosine Similarity**, **Skill/Keyword Extraction**, **Section & Contact Audit**, and **Impact Verb Analysis**.

> **Zero `pip install` required!** Built strictly with Python's built-in standard library (`http.server`, `re`, `math`, `collections`, `json`).

---

## 🌐 Live Demo

**Try SmartATS Resume Checker Online:**

👉 **[SmartATS – Live Application](https://smart-ats-resume-checker-1.onrender.com/)**

Upload your PDF resume, enter your target job role and company job description, and get an instant ATS match score with detailed improvement suggestions.

---

## ✨ Features

- **Direct PDF Resume Upload:** Drag & drop your `.pdf` resume directly (no copy-paste needed!) with file info, page/word count, and expandable extracted-text preview. Powered by `pypdf` with a built-in pure-Python fallback parser.
- **Custom User Inputs:** Enter your own **Target Job Role**, **Company Name** (optional), and **Company Job Description & Requirements** (inputs start clean by default, with optional quick-demo chips).
- **Job Role Match Tracking:** Checks whether your resume reflects your target job role title and tailors improvement tips specifically to the entered company & role.
- **ATS Match Score Ring (0–100%)** with tier classification (`Strong Match`, `Good Match`, `Needs Work`, `Low Match`).
- **4-Part Score Breakdown:**
  - Keyword & Skill Match (**40 pts**)
  - TF-IDF Cosine Similarity (**25 pts**)
  - Section Completeness & Contact Info (**20 pts**)
  - Action Verbs & Quantified Metrics (**15 pts**)
- **Matched vs Missing vs Bonus Skills:** Color-coded chips.
- **Resume Keyword Highlighter:** Highlights matched JD keywords directly inside the resume.
- **Built-in Demo Presets:** Python/ML Intern, Frontend Developer, Data Analyst, and Sample Resume.
- **Resume PDF Upload**, **Downloadable ATS Report**, and **Scan History** (`localStorage`).
- **Works Offline Too:** Double-click `static/index.html` even without Python!

---

## 📂 Project Structure

```text
smart-ats-checker/
├── app.py              # Zero-dependency Python HTTP server & JSON API (auto-opens browser)
├── analyzer.py         # Core NLP/ATS scoring engine (TF-IDF + Cosine + Skill & Section Audit)
├── start_ats.bat       # 1-click Windows launcher
├── static/
│   ├── index.html      # Modern web dashboard
│   ├── styles.css      # Responsive dark-glass UI
│   └── app.js          # API client + offline browser fallback + highlighter
└── README.md
```

---

## ⚙️ How to Run

### Option 1: 1-Click (Windows — Easiest)

Double-click **`start_ats.bat`**.

It automatically starts the Python server and opens:

`http://127.0.0.1:5000`

### Option 2: Command Line

```powershell
cd C:\Users\sai\.gemini\antigravity\scratch\smart-ats-checker
python app.py
```

*(If port `5000` is busy, it automatically selects `5001`–`5010` and opens the browser.)*

### Option 3: Zero-Server Preview

Double-click `static/index.html` directly.

---

## 🎓 Viva Questions & Short Answers

**1. What is TF-IDF?**

- Term Frequency–Inverse Document Frequency weights words higher when they are important to one document but rarer across documents.

**2. Why Cosine Similarity?**

- It measures the angle between two TF-IDF vectors, so resume length doesn't unfairly bias the similarity score.

**3. Why use pure Python instead of heavy frameworks?**

- Zero external dependencies means instant setup, fast startup, and full transparency of every NLP formula.

**4. How can this project be extended in the future?**

- Add PDF/DOCX parsing (`pypdf`, `python-docx`), semantic embeddings (`sentence-transformers`), and AI-suggested bullet rewrites.

---

## 💼 Resume Bullet Points

- Developed **SmartATS**, a zero-dependency **Python** web application evaluating resume-to-JD alignment via **TF-IDF cosine similarity**, skill extraction, section completeness, and quantified impact scoring.
- Built a lightweight multi-threaded **`http.server` REST API** (`POST /api/analyze`) serving an interactive frontend with live keyword highlighting, scan history, and downloadable reports.

---

## 👨‍💻 Author

**Sayali Santosh Awari**

AI & Data Science | Python | Machine Learning | SQL | Data Analytics

🔗 **GitHub:** [Sanket Sahane](https://github.com/SayaliA03)



---
⭐ If you find this project useful, consider giving it a star!
