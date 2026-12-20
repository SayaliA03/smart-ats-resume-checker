/**
 * SmartATS — Frontend Controller + Offline Mirror Analyzer
 * Uses live Python backend (/api/analyze) whenever `python app.py` is running,
 * and falls back gracefully to local JS analysis if opened directly via file://.
 */
(function () {
  'use strict';

  const SAMPLE_JDS = {
    python_ml: {
      company: 'Example Tech Labs',
      role: 'Python / Machine Learning Intern',
      description: `We are seeking a motivated Python / ML Intern with hands-on experience in Python, Pandas, NumPy, and Scikit-learn.
Responsibilities:
- Build and evaluate classification and regression models with cross-validation.
- Perform feature engineering, data analysis, and data visualization using Matplotlib or Seaborn.
- Expose trained ML models through REST APIs using Flask or FastAPI.
- Collaborate with the engineering team using Git, GitHub, and SQL databases.
Preferred: NLP, Docker, TensorFlow or PyTorch, and deployed portfolio projects.`,
    },
    frontend: {
      company: 'WebCraft Studio',
      role: 'Frontend Developer',
      description: `Looking for a creative Frontend Developer proficient in HTML, CSS, JavaScript, and React.
Requirements:
- Build responsive design interfaces with Tailwind CSS or Bootstrap.
- Integrate REST APIs and handle JSON data cleanly.
- Experience with Git, GitHub, TypeScript, and Next.js is a strong plus.
- Good understanding of debugging, performance optimization, and unit testing.`,
    },
    data_analyst: {
      company: 'Insight Analytics',
      role: 'Junior Data Analyst',
      description: `Join our analytics team to transform raw data into actionable business insights.
Skills required:
- Strong proficiency in SQL, Excel, Python, and Pandas.
- Experience creating dashboards in Power BI or Tableau.
- Solid grasp of statistics, data visualization, and ETL workflows.
- Ability to present findings clearly and collaborate across teams.`,
    },
  };

  const SAMPLE_RESUME = `Aarav Deshmukh
Email: aarav.deshmukh@email.com | Phone: +91 9876543210
GitHub: github.com/aarav-ml | LinkedIn: linkedin.com/in/aarav-deshmukh

Summary
Final-year Computer Engineering student passionate about Python, Machine Learning, and building practical data-driven web applications.

Technical Skills
Python, SQL, Pandas, NumPy, Scikit-learn, Matplotlib, Flask, HTML, CSS, JavaScript, Git, GitHub, NLP, Data Analysis, Data Visualization

Projects
Smart Resume ATS Score Checker | Python, NLP, HTML/CSS/JS
- Built a TF-IDF cosine similarity engine that evaluated 50+ student resumes against tech job descriptions.
- Improved keyword matching accuracy by 28% by adding phrase-level skill extraction.
- Reduced manual resume review time by 60% through instant visual score breakdowns.

Student Performance Predictor | Python, Pandas, Scikit-learn
- Trained classification models with cross-validation achieving 89% F1-score on 1,200 student records.
- Automated CSV reporting and generated visual insights for 5 subject cohorts.

Education
B.E. in Computer Engineering — Pune University (2023 – 2027) | CGPA: 8.6/10

Certifications
Google Data Analytics Certificate | NPTEL Machine Learning with Python`;

  const JS_STOP_WORDS = new Set([
    'a','an','and','are','as','at','be','by','for','from','has','have','in','is','it',
    'of','on','or','that','the','this','to','was','were','will','with','we','you','your',
    'our','their','they','them','been','being','can','could','should','would','may','must',
    'into','over','under','about','after','before','between','through','using','used','use',
    'work','working','worked','experience','experienced','knowledge','strong','good','skills',
    'team','role','job','looking','seeking','candidate','responsibilities','requirements',
    'required','preferred','plus','years','year','etc','such','also','well','who','all','any',
    'more','most','not','but','both','than','then','when','where','which','while','build',
    'develop','create','including','across','within','new','make','per','via','level','hands',
  ]);

  const JS_SKILLS = [
    'python','java','javascript','typescript','c++','c#','sql','mysql','postgresql','mongodb',
    'sqlite','html','css','react','angular','vue','node.js','express','flask','django','fastapi',
    'streamlit','pandas','numpy','matplotlib','seaborn','scikit-learn','tensorflow','pytorch',
    'nlp','opencv','git','github','docker','kubernetes','aws','azure','gcp','linux','excel',
    'power bi','tableau','rest','api','apis','graphql','json','machine learning','deep learning',
    'data analysis','data science','data visualization','feature engineering','cross-validation',
    'statistics','regression','classification','tailwind','bootstrap','responsive design',
    'next.js','pytest','unit testing','agile','oop','dsa','etl','spark','llm','rag',
  ];

  const JS_VERBS = [
    'achieved','analyzed','architected','automated','built','collaborated','created','debugged',
    'delivered','deployed','designed','developed','engineered','enhanced','evaluated','executed',
    'implemented','improved','increased','integrated','launched','led','managed','optimized',
    'presented','reduced','researched','resolved','scaled','tested','trained','visualized',
  ];

  const JS_SECTIONS = {
    'Summary / Objective': /\b(summary|objective|profile|about me)\b/i,
    'Skills': /\b(skills|technical skills|technologies|tech stack)\b/i,
    'Projects': /\b(projects|academic projects|key projects)\b/i,
    'Education': /\b(education|bachelor|b\.?tech|b\.?e\.?|mca|degree|university)\b/i,
    'Experience / Internships': /\b(experience|internship|intern|employment|work history)\b/i,
    'Certifications / Achievements': /\b(certifications?|achievements?|awards?|hackathon)\b/i,
  };

  let backendOnline = false;
  let pdfParserName = 'pypdf';
  let lastResult = null;
  let lastResumeText = '';
  let uploadedFile = null;       // { name, size, base64 }
  let extractedResumeText = '';  // populated after /api/extract-pdf or Sample Resume
  let sampleMode = false;

  const API_BASE =
    window.location.protocol === 'http:' || window.location.protocol === 'https:'
      ? window.location.origin
      : 'http://127.0.0.1:5000';

  function $(id) { return document.getElementById(id); }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return 'Sample';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read PDF file.'));
      reader.readAsDataURL(file);
    });
  }

  function showError(msg) {
    const errBox = $('error-box');
    if (!msg) {
      errBox.style.display = 'none';
      errBox.textContent = '';
      return;
    }
    errBox.textContent = msg;
    errBox.style.display = 'block';
  }

  function showDropzone() {
    uploadedFile = null;
    extractedResumeText = '';
    sampleMode = false;
    $('resume-file').value = '';
    $('pdf-dropzone').style.display = 'flex';
    $('pdf-file-card').classList.remove('show');
    $('pdf-preview-text').textContent = '';
  }

  function showUploadedCard(opts) {
    $('pdf-dropzone').style.display = 'none';
    $('pdf-file-card').classList.add('show');
    $('pdf-type-badge').textContent = opts.badge || 'PDF';
    $('pdf-file-name').textContent = opts.name;
    $('pdf-file-sub').textContent = opts.subtitle;
    $('pdf-stat-size').textContent = opts.sizeLabel;
    $('pdf-stat-pages').textContent = opts.pagesLabel;
    $('pdf-stat-words').textContent = opts.wordsLabel;
    $('pdf-preview-text').textContent = opts.previewText || 'Click "Analyze Resume Match" to extract and scan.';
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // ---- Offline JS Mirror Analyzer ----
  function tokenizeJS(text) {
    const raw = (text || '').toLowerCase().match(/[a-z][a-z0-9+#.\-/]*/g) || [];
    return raw.map((t) => t.replace(/^[.\-\/]+|[.\-\/]+$/g, '')).filter((t) => t.length > 1 && !JS_STOP_WORDS.has(t));
  }

  function analyzeOffline(resumeText, jdText, jobRole, companyName) {
    jobRole = (jobRole || '').trim();
    companyName = (companyName || '').trim();
    const combinedJd = jobRole ? `${jobRole}\n${jdText}` : jdText;
    const normR = resumeText.toLowerCase();
    const normJ = combinedJd.toLowerCase();
    const hasTerm = (txt, term) => new RegExp(`(?<![a-z0-9])${escapeRegex(term)}(?![a-z0-9])`, 'i').test(txt);

    // Job role match
    const roleTerms = [...new Set(tokenizeJS(jobRole))];
    const roleMatched = roleTerms.filter((t) => hasTerm(normR, t));
    const roleMissing = roleTerms.filter((t) => !hasTerm(normR, t));
    const roleMatchPct = roleTerms.length ? Number(((roleMatched.length / roleTerms.length) * 100).toFixed(1)) : 0;

    const jdSkills = JS_SKILLS.filter((s) => hasTerm(normJ, s));
    const resSkills = JS_SKILLS.filter((s) => hasTerm(normR, s));
    const freq = {};
    tokenizeJS(combinedJd).filter((w) => w.length >= 3 && !/^\d+$/.test(w)).forEach((w) => {
      freq[w] = (freq[w] || 0) + 1;
    });
    const jdKeywords = [...jdSkills];
    const seen = new Set(jdKeywords);
    Object.entries(freq).sort((a, b) => b[1] - a[1]).forEach(([w]) => {
      if (!seen.has(w) && jdKeywords.length < 18) { jdKeywords.push(w); seen.add(w); }
    });

    const matched = jdKeywords.filter((k) => hasTerm(normR, k));
    const missing = jdKeywords.filter((k) => !hasTerm(normR, k));
    const extra = resSkills.filter((s) => !jdSkills.includes(s)).slice(0, 12);
    const kwScore = Number(((matched.length / Math.max(jdKeywords.length, 1)) * 40).toFixed(1));

    // TF-IDF cosine
    const tA = tokenizeJS(resumeText);
    const tB = tokenizeJS(combinedJd);
    const cntA = {}, cntB = {};
    tA.forEach((t) => { cntA[t] = (cntA[t] || 0) + 1; });
    tB.forEach((t) => { cntB[t] = (cntB[t] || 0) + 1; });
    const vocab = new Set([...tA, ...tB]);
    let dot = 0, mA = 0, mB = 0;
    vocab.forEach((t) => {
      const df = (cntA[t] ? 1 : 0) + (cntB[t] ? 1 : 0);
      const idf = Math.log(3 / (1 + df)) + 1;
      const va = ((cntA[t] || 0) / Math.max(tA.length, 1)) * idf;
      const vb = ((cntB[t] || 0) / Math.max(tB.length, 1)) * idf;
      dot += va * vb; mA += va * va; mB += vb * vb;
    });
    const cosine = mA && mB ? dot / (Math.sqrt(mA) * Math.sqrt(mB)) : 0;
    const simScore = Number((Math.min(1, cosine / 0.52) * 25).toFixed(1));

    const presentSec = [], missingSec = [];
    Object.entries(JS_SECTIONS).forEach(([k, re]) => (re.test(resumeText) ? presentSec : missingSec).push(k));
    const contact = {
      email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(resumeText),
      phone: /(\+?\d[\d\s\-()]{8,14}\d)/.test(resumeText),
      linkedin: normR.includes('linkedin'),
      github: normR.includes('github'),
    };
    const secScore = Number((((presentSec.length / 6) * 15) + ((Object.values(contact).filter(Boolean).length / 4) * 5)).toFixed(1));

    const verbs = [...new Set(tA.filter((t) => JS_VERBS.includes(t)))];
    const metrics = normR.match(/\b\d+(?:\.\d+)?\s*(?:%|percent|x|\+|k|m|hours?|hrs?|days?|months?|years?|users?|models?|projects?)\b/g) || [];
    const impScore = Number(((Math.min(1, verbs.length / 6) * 8) + (Math.min(1, metrics.length / 4) * 7)).toFixed(1));

    const total = Number(Math.min(100, kwScore + simScore + secScore + impScore).toFixed(1));
    const tier = total >= 80 ? 'Strong Match' : total >= 62 ? 'Good Match' : total >= 42 ? 'Needs Work' : 'Low Match';
    const tier_key = total >= 80 ? 'strong' : total >= 62 ? 'good' : total >= 42 ? 'needs' : 'low';

    const targetLabel = companyName && jobRole ? `${companyName} — ${jobRole}` : (jobRole || companyName || 'this role');
    const tips = [];
    if (roleMissing.length) tips.push(`For ${targetLabel}, align your Summary/Objective headline with role terms: ${roleMissing.slice(0, 4).join(', ')}.`);
    if (missing.length) tips.push(`Add missing priority requirements from ${targetLabel} naturally in your Skills or Projects: ${missing.slice(0, 5).join(', ')}.`);
    if (!contact.email || !contact.phone) tips.push('Include a professional Email address and Phone number in your resume header.');
    if (!contact.linkedin || !contact.github) tips.push('Add clickable LinkedIn and GitHub links — recruiters expect them for tech roles.');
    if (missingSec.length) tips.push(`Consider adding standard ATS sections: ${missingSec.slice(0, 3).join(', ')}.`);
    if (verbs.length < 5) tips.push('Start bullet points with strong action verbs (e.g., Built, Engineered, Automated, Optimized, Deployed).');
    if (metrics.length < 3) tips.push("Quantify your impact with numbers (e.g., 'Improved accuracy by 14%', 'Reduced load time by 35%').");
    if (!tips.length) tips.push('Great job! Your resume aligns strongly with this company and job role.');

    return {
      engine: 'browser_fallback',
      company_name: companyName,
      job_role: jobRole,
      role_match: { matched: roleMatched, missing: roleMissing, pct: roleMatchPct },
      overall_score: total,
      tier,
      tier_key,
      breakdown: {
        keyword_match: { score: kwScore, max: 40 },
        semantic_similarity: { score: simScore, max: 25, raw_cosine: Number(cosine.toFixed(4)) },
        section_completeness: { score: secScore, max: 20 },
        impact_quality: { score: impScore, max: 15 },
      },
      matched_keywords: matched,
      missing_keywords: missing,
      extra_skills: extra,
      present_sections: presentSec,
      missing_sections: missingSec,
      contact,
      action_verbs_found: verbs,
      quantified_metrics_count: metrics.length,
      word_count: resumeText.trim().split(/\s+/).length,
      tips,
    };
  }

  // ---- Backend Health Check ----
  async function checkBackend() {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 1200);
    try {
      const res = await fetch(`${API_BASE}/api/health`, { signal: ctrl.signal });
      clearTimeout(tid);
      if (res.ok) {
        const data = await res.json();
        backendOnline = true;
        pdfParserName = data.pdf_parser || 'stdlib_fallback';
        $('engine-pill').classList.add('live');
        $('engine-label').textContent = `LIVE · Python (${pdfParserName})`;
        $('pdf-offline-hint').style.display = 'none';
        return;
      }
    } catch (_e) {
      clearTimeout(tid);
    }
    backendOnline = false;
    $('engine-label').textContent = 'Offline · Run start_ats.bat';
    $('pdf-offline-hint').style.display = 'block';
  }

  async function handlePDFSelection(file) {
    showError('');
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showError('Please upload a PDF file (.pdf).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showError('PDF file is too large. Please upload a file under 10 MB.');
      return;
    }

    sampleMode = false;
    extractedResumeText = '';
    let base64;
    try {
      base64 = await fileToBase64(file);
    } catch (err) {
      showError(err.message);
      return;
    }
    uploadedFile = { name: file.name, size: file.size, base64 };

    showUploadedCard({
      badge: 'PDF',
      name: file.name,
      subtitle: backendOnline ? 'Extracting text from PDF…' : 'PDF selected — start start_ats.bat to extract',
      sizeLabel: formatBytes(file.size),
      pagesLabel: '…',
      wordsLabel: '…',
      previewText: backendOnline ? 'Reading PDF content…' : 'Python backend is offline. Double-click start_ats.bat and refresh to scan this PDF.',
    });

    if (!backendOnline) {
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/extract-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, file_base64: base64 }),
      });
      const data = await res.json();
      if (!res.ok) {
        showError(data.error || 'Could not extract text from this PDF.');
        showUploadedCard({
          badge: 'ERR',
          name: file.name,
          subtitle: data.error || 'Extraction failed',
          sizeLabel: formatBytes(file.size),
          pagesLabel: '0',
          wordsLabel: '0',
          previewText: data.error || 'Could not read this PDF.',
        });
        return;
      }
      extractedResumeText = data.text || '';
      const words = extractedResumeText ? extractedResumeText.trim().split(/\s+/).length : 0;
      showUploadedCard({
        badge: 'PDF',
        name: file.name,
        subtitle: `Extracted cleanly via ${data.parser}`,
        sizeLabel: formatBytes(file.size),
        pagesLabel: String(data.pages || 1),
        wordsLabel: String(words),
        previewText: extractedResumeText,
      });
    } catch (_e) {
      showError('Could not connect to Python server while reading PDF. Make sure start_ats.bat is running.');
    }
  }

  // ---- Render Results ----
  function renderPills(elId, items, cls, emptyText) {
    const el = $(elId);
    if (!items || !items.length) {
      el.innerHTML = `<span style="color:var(--dim);font-size:0.78rem;">${emptyText}</span>`;
      return;
    }
    el.innerHTML = items.map((i) => `<span class="pill ${cls}">${escapeHtml(i)}</span>`).join('');
  }

  function highlightResume(resumeText, matchedKeywords) {
    const safe = escapeHtml(resumeText);
    const sorted = [...new Set(matchedKeywords || [])].sort((a, b) => b.length - a.length);
    if (!sorted.length) return safe;
    const alt = sorted.map((kw) => escapeRegex(escapeHtml(kw))).join('|');
    const re = new RegExp(`(?<![a-zA-Z0-9])(${alt})(?![a-zA-Z0-9])`, 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function saveHistory(res) {
    let hist = [];
    try { hist = JSON.parse(localStorage.getItem('smartats_history') || '[]'); } catch (_e) { hist = []; }
    hist.unshift({
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      company: res.company_name || '—',
      role: res.job_role || '—',
      score: res.overall_score,
      tier: res.tier,
      matched: res.matched_keywords.length,
      missing: res.missing_keywords.length,
    });
    hist = hist.slice(0, 8);
    try { localStorage.setItem('smartats_history', JSON.stringify(hist)); } catch (_e) {}
    renderHistory(hist);
  }

  function renderHistory(hist) {
    if (!hist) {
      try { hist = JSON.parse(localStorage.getItem('smartats_history') || '[]'); } catch (_e) { hist = []; }
    }
    const body = $('history-body');
    if (!hist.length) {
      body.innerHTML = '<tr><td colspan="7" style="color:var(--dim);text-align:center;">No scans yet.</td></tr>';
      return;
    }
    body.innerHTML = hist
      .map((h) => `<tr><td>${escapeHtml(h.time)}</td><td>${escapeHtml(h.company || '—')}</td><td>${escapeHtml(h.role || '—')}</td><td><strong>${h.score}%</strong></td><td>${escapeHtml(h.tier)}</td><td style="color:var(--green);">${h.matched}</td><td style="color:var(--red);">${h.missing}</td></tr>`)
      .join('');
  }

  function renderResult(res, resumeText) {
    lastResult = res;
    lastResumeText = resumeText;
    $('results').classList.add('show');
    $('btn-download').style.display = 'inline-flex';

    // Target Company & Job Role banner
    const targetLabel =
      res.company_name && res.job_role ? `${res.company_name} — ${res.job_role}` :
      res.job_role ? res.job_role :
      res.company_name ? `${res.company_name} (Custom JD)` :
      'Custom Job Description';
    $('res-target-title').textContent = targetLabel;
    const rm = res.role_match || { matched: [], missing: [], pct: 0 };
    const rmPill = $('role-match-pill');
    if (res.job_role) {
      rmPill.textContent = `Role Title Match: ${rm.pct}% (${rm.matched.length}/${rm.matched.length + rm.missing.length} terms)`;
      rmPill.style.borderColor = rm.pct >= 65 ? 'rgba(16,185,129,0.5)' : 'rgba(245,158,11,0.5)';
      rmPill.style.color = rm.pct >= 65 ? '#6ee7b7' : '#fcd34d';
    } else {
      rmPill.textContent = 'Job Role Match: N/A';
      rmPill.style.borderColor = 'var(--border)';
      rmPill.style.color = '#e2e8f0';
    }

    // Score Ring
    const circ = 2 * Math.PI * 56;
    const offset = circ * (1 - res.overall_score / 100);
    const ring = $('ring-progress');
    ring.style.strokeDashoffset = String(offset);
    ring.style.stroke =
      res.overall_score >= 80 ? '#10b981' :
      res.overall_score >= 62 ? '#38bdf8' :
      res.overall_score >= 42 ? '#f59e0b' : '#f43f5e';

    $('score-text').textContent = `${Math.round(res.overall_score)}%`;
    const badge = $('tier-badge');
    badge.textContent = res.tier;
    badge.className = `tier-badge tier-${res.tier_key}`;
    $('cosine-note').textContent = `TF-IDF Cosine: ${res.breakdown.semantic_similarity.raw_cosine}`;

    // Breakdown Bars
    const b = res.breakdown;
    $('pts-kw').textContent = `${b.keyword_match.score} / 40`;
    $('bar-kw').style.width = `${(b.keyword_match.score / 40) * 100}%`;
    $('pts-sim').textContent = `${b.semantic_similarity.score} / 25`;
    $('bar-sim').style.width = `${(b.semantic_similarity.score / 25) * 100}%`;
    $('pts-sec').textContent = `${b.section_completeness.score} / 20`;
    $('bar-sec').style.width = `${(b.section_completeness.score / 20) * 100}%`;
    $('pts-imp').textContent = `${b.impact_quality.score} / 15`;
    $('bar-imp').style.width = `${(b.impact_quality.score / 15) * 100}%`;

    $('stat-matched').textContent = String(res.matched_keywords.length);
    $('stat-missing').textContent = String(res.missing_keywords.length);
    $('stat-verbs').textContent = String(res.action_verbs_found.length);
    $('stat-words').textContent = String(res.word_count);

    renderPills('list-matched', res.matched_keywords, 'pill-match', 'No matches yet.');
    renderPills('list-missing', res.missing_keywords, 'pill-miss', 'None missing — great match!');
    renderPills('list-extra', res.extra_skills, 'pill-extra', 'No extra skills found.');

    $('tips-list').innerHTML = res.tips.map((t) => `<div class="tip-item">${escapeHtml(t)}</div>`).join('');

    const auditItems = [
      ...res.present_sections.map((s) => ({ label: s, ok: true })),
      ...res.missing_sections.map((s) => ({ label: s, ok: false })),
      { label: 'Email Address', ok: res.contact.email },
      { label: 'Phone Number', ok: res.contact.phone },
      { label: 'LinkedIn Link', ok: res.contact.linkedin },
      { label: 'GitHub Link', ok: res.contact.github },
    ];
    $('audit-grid').innerHTML = auditItems
      .map((a) => `<div class="chk ${a.ok ? 'ok' : 'no'}">${a.ok ? '✓' : '✗'} <span>${escapeHtml(a.label)}</span></div>`)
      .join('');

    $('highlight-box').innerHTML = highlightResume(resumeText, res.matched_keywords);
    saveHistory(res);
    $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function runAnalysis() {
    const jobRole = $('role-input').value.trim();
    const companyName = $('company-input').value.trim();
    const jdText = $('jd-input').value.trim();
    showError('');

    if (!uploadedFile && !sampleMode) {
      showError('Please upload your Resume PDF first (or click "Load Sample Resume").');
      return;
    }
    if (!jobRole || !jdText) {
      showError('Please enter your Target Job Role and the Company Job Description.');
      return;
    }

    const btn = $('btn-analyze');
    btn.disabled = true;
    btn.textContent = 'Analyzing PDF…';

    try {
      if (uploadedFile && !sampleMode) {
        if (!backendOnline) {
          await checkBackend();
        }
        if (!backendOnline) {
          showError('To analyze a PDF file directly, please double-click start_ats.bat (keep the black window open) and use the http://127.0.0.1:5000 tab it opens.');
          return;
        }
        const res = await fetch(`${API_BASE}/api/analyze-pdf`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: uploadedFile.name,
            file_base64: uploadedFile.base64,
            jd_text: jdText,
            job_role: jobRole,
            company_name: companyName,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showError(data.error || 'Could not analyze PDF.');
          return;
        }
        extractedResumeText = data.extracted_text || extractedResumeText;
        renderResult(data, extractedResumeText);
        return;
      }

      // Sample resume mode
      if (backendOnline) {
        const res = await fetch(`${API_BASE}/api/analyze`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            resume_text: extractedResumeText,
            jd_text: jdText,
            job_role: jobRole,
            company_name: companyName,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          renderResult(data, extractedResumeText);
          return;
        }
      }
      renderResult(analyzeOffline(extractedResumeText, jdText, jobRole, companyName), extractedResumeText);
    } catch (_e) {
      showError('Error communicating with the Python server. Ensure start_ats.bat is running.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Analyze Resume Match';
    }
  }

  function downloadReport() {
    if (!lastResult) return;
    const r = lastResult;
    const rm = r.role_match || { matched: [], missing: [], pct: 0 };
    const content = `SmartATS Resume Analysis Report
Generated: ${new Date().toISOString()}
Engine: ${r.engine}
Target Company: ${r.company_name || 'Not specified'}
Target Job Role: ${r.job_role || 'Not specified'}
Job Role Match: ${rm.pct}% (Matched: ${rm.matched.join(', ') || 'None'} | Missing: ${rm.missing.join(', ') || 'None'})

Overall ATS Score: ${r.overall_score}% (${r.tier})
- Keyword & Skill Match: ${r.breakdown.keyword_match.score} / 40
- TF-IDF Semantic Similarity: ${r.breakdown.semantic_similarity.score} / 25 (cosine = ${r.breakdown.semantic_similarity.raw_cosine})
- Section Completeness & Contact: ${r.breakdown.section_completeness.score} / 20
- Impact Verbs & Metrics: ${r.breakdown.impact_quality.score} / 15

Matched Keywords (${r.matched_keywords.length}):
${r.matched_keywords.join(', ') || 'None'}

Missing Priority Keywords (${r.missing_keywords.length}):
${r.missing_keywords.join(', ') || 'None'}

Extra Technical Skills:
${r.extra_skills.join(', ') || 'None'}

Improvement Tips:
${r.tips.map((t) => '- ' + t).join('\n')}
`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'smartats-report.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function init() {
    document.querySelectorAll('[data-jd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = SAMPLE_JDS[btn.dataset.jd];
        if (!preset) return;
        $('company-input').value = preset.company;
        $('role-input').value = preset.role;
        $('jd-input').value = preset.description;
      });
    });

    $('btn-sample-resume').addEventListener('click', () => {
      showError('');
      uploadedFile = null;
      sampleMode = true;
      extractedResumeText = SAMPLE_RESUME;
      const words = SAMPLE_RESUME.trim().split(/\s+/).length;
      showUploadedCard({
        badge: 'DEMO',
        name: 'Sample_Resume_Aarav.pdf (Demo Text)',
        subtitle: 'Built-in sample loaded for quick presentation demo',
        sizeLabel: 'Demo',
        pagesLabel: '1',
        wordsLabel: String(words),
        previewText: SAMPLE_RESUME,
      });
    });

    $('btn-clear-all').addEventListener('click', () => {
      showDropzone();
      $('company-input').value = '';
      $('role-input').value = '';
      $('jd-input').value = '';
      $('results').classList.remove('show');
      $('btn-download').style.display = 'none';
      showError('');
    });

    const fileInput = $('resume-file');
    const dz = $('pdf-dropzone');
    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) handlePDFSelection(e.target.files[0]);
    });
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('drag'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('drag');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handlePDFSelection(e.dataTransfer.files[0]);
    });

    $('btn-change-pdf').addEventListener('click', () => fileInput.click());
    $('btn-remove-pdf').addEventListener('click', showDropzone);

    $('btn-analyze').addEventListener('click', runAnalysis);
    $('btn-download').addEventListener('click', downloadReport);
    $('btn-clear-history').addEventListener('click', () => {
      try { localStorage.removeItem('smartats_history'); } catch (_e) {}
      renderHistory([]);
    });

    renderHistory();
    checkBackend();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
