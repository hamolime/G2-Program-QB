(() => {
  const STORAGE_KEY = "codepractice_state_v1";
  const ALL_QUESTIONS = Array.isArray(window.CODEPRACTICE_DATA)
    ? window.CODEPRACTICE_DATA
    : [];

  const defaultState = {
    solved: {}, // id -> { answer, correct }
    quizHistory: [], // { date, unit, total, correct, wrong, percent }
  };

  let state = loadState();
  let quizQuestions = [];
  let quizAnswers = {};
  let quizSubmitted = false;
  let quizTimerId = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw
        ? { ...defaultState, ...JSON.parse(raw) }
        : { ...defaultState };
    } catch {
      return { ...defaultState };
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  // Navigation
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.view;
      document
        .querySelectorAll(".nav-btn")
        .forEach((b) => b.classList.toggle("active", b === btn));
      document
        .querySelectorAll(".view")
        .forEach((v) =>
          v.classList.toggle("active", v.id === `view-${target}`),
        );
      if (target === "dashboard") renderDashboard();
    });
  });

  // Populate Subject & Unit filters
  const subjects = [...new Set(ALL_QUESTIONS.map((q) => q.subject))];
  const units = [...new Set(ALL_QUESTIONS.map((q) => q.unit))];

  function fillSelect(el, items, allLabel) {
    el.innerHTML =
      `<option value="all">${allLabel}</option>` +
      items
        .map(
          (i) => `<option value="${escapeHtml(i)}">${escapeHtml(i)}</option>`,
        )
        .join("");
  }

  const bankSubject = document.getElementById("bank-subject");
  const bankUnit = document.getElementById("bank-unit");
  const bankType = document.getElementById("bank-type");
  const quizSubject = document.getElementById("quiz-subject");
  const quizUnit = document.getElementById("quiz-unit");
  const quizType = document.getElementById("quiz-type");

  fillSelect(bankSubject, subjects, "كل المواد (All)");
  fillSelect(bankUnit, units, "كل الوحدات (All)");
  fillSelect(quizSubject, subjects, "كل المواد (All)");
  fillSelect(quizUnit, units, "كل الوحدات (All)");

  [bankSubject, bankUnit, bankType].forEach((el) =>
    el.addEventListener("change", renderBank),
  );

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function filterQuestions(subject, unit, type) {
    return ALL_QUESTIONS.filter(
      (q) =>
        (subject === "all" || q.subject === subject) &&
        (unit === "all" || q.unit === unit) &&
        (type === "all" || q.type === type),
    );
  }

  function renderDashboard() {
    const entries = Object.values(state.solved);
    const solved = entries.length;
    const correct = entries.filter((e) => e.correct).length;
    const wrong = entries.filter((e) => e.correct === false).length;
    const total = ALL_QUESTIONS.length || 1;
    const percent = Math.round((solved / total) * 100);

    document.getElementById("stat-solved").textContent = solved;
    document.getElementById("stat-correct").textContent = correct;
    document.getElementById("stat-wrong").textContent = wrong;
    document.getElementById("stat-percent").textContent = `${percent}%`;

    const unitList = document.getElementById("unit-progress-list");
    unitList.innerHTML = units
      .map((u) => {
        const uqs = ALL_QUESTIONS.filter((q) => q.unit === u);
        const uSolved = uqs.filter((q) => state.solved[q.id]).length;
        const pct = uqs.length ? Math.round((uSolved / uqs.length) * 100) : 0;
        return `
        <div class="progress-row">
          <div class="progress-label"><span>${escapeHtml(u)}</span><span>${uSolved} / ${uqs.length} (${pct}%)</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>`;
      })
      .join("");

    const recent = document.getElementById("recent-quizzes-list");
    if (!state.quizHistory.length) {
      recent.innerHTML = '<p class="muted">لا توجد اختبارات مسجلة بعد.</p>';
    } else {
      recent.innerHTML = state.quizHistory
        .slice(0, 8)
        .map(
          (h) => `
        <div class="progress-row">
          <div class="progress-label">
            <span>${escapeHtml(h.unit)} (${h.date})</span>
            <span>${h.correct}/${h.total} — ${h.percent}%</span>
          </div>
        </div>`,
        )
        .join("");
    }
  }

  document
    .getElementById("btn-reset-progress")
    .addEventListener("click", () => {
      if (confirm("هل أنت متأكد من مسح جميع الإحصائيات والتقدم المحفوظ؟")) {
        state = { solved: {}, quizHistory: [] };
        saveState();
        renderDashboard();
        renderBank();
      }
    });

  function renderBank() {
    const qs = filterQuestions(
      bankSubject.value,
      bankUnit.value,
      bankType.value,
    );
    document.getElementById("bank-count").textContent = `${qs.length} سؤال`;
    const container = document.getElementById("bank-questions");
    container.innerHTML = "";
    qs.forEach((q, idx) =>
      container.appendChild(createQuestionCard(q, idx + 1, "bank")),
    );
  }

  function createQuestionCard(q, num, mode) {
    const card = document.createElement("article");
    card.className = "question-card";
    const typeLabel =
      {
        mcq: "MCQ",
        true_false: "True / False",
        complete: "Complete",
        essay: "Essay",
      }[q.type] || q.type;

    card.innerHTML = `
      <div class="q-meta">
        <span class="badge">#${num}</span>
        <span class="badge">${escapeHtml(q.unit)}</span>
        <span class="badge">${typeLabel}</span>
      </div>
      <p class="q-text">${escapeHtml(q.question)}</p>
    `;

    const feedback = document.createElement("div");
    feedback.className = "feedback-box hidden";

    if (q.type === "mcq" || q.type === "true_false") {
      const grid = document.createElement("div");
      grid.className = "options-grid";
      const opts =
        q.type === "true_false" ? ["True", "False"] : q.options || [];
      const saved = mode === "bank" ? state.solved[q.id] : null;

      opts.forEach((opt) => {
        const btn = document.createElement("button");
        btn.className = "option-btn";
        btn.textContent = opt;
        if (saved) {
          btn.disabled = true;
          if (opt === q.answer) btn.classList.add("correct");
          else if (opt === saved.answer && !saved.correct)
            btn.classList.add("incorrect");
        }
        btn.addEventListener("click", () => {
          if (mode === "bank") {
            const isCorrect = opt === q.answer;
            state.solved[q.id] = { answer: opt, correct: isCorrect };
            saveState();
            grid.querySelectorAll(".option-btn").forEach((b) => {
              b.disabled = true;
              if (b.textContent === q.answer) b.classList.add("correct");
              else if (b === btn && !isCorrect) b.classList.add("incorrect");
            });
            showFeedback(feedback, isCorrect, q.answer, q.explanation);
          } else if (!quizSubmitted) {
            quizAnswers[q.id] = opt;
            grid
              .querySelectorAll(".option-btn")
              .forEach((b) => b.classList.remove("selected"));
            btn.classList.add("selected");
          }
        });
        grid.appendChild(btn);
      });
      card.appendChild(grid);
      if (saved) showFeedback(feedback, saved.correct, q.answer, q.explanation);
    } else if (q.type === "complete") {
      const row = document.createElement("div");
      row.className = "complete-row";
      const input = document.createElement("input");
      input.className = "complete-input";
      input.placeholder = "Type your answer...";
      const checkBtn = document.createElement("button");
      checkBtn.className = "btn btn-primary";
      checkBtn.textContent = mode === "bank" ? "تحقق" : "حفظ الإجابة";
      checkBtn.addEventListener("click", () => {
        const val = input.value.trim();
        const isCorrect =
          val.toLowerCase() === String(q.answer).trim().toLowerCase();
        if (mode === "bank") {
          state.solved[q.id] = { answer: val, correct: isCorrect };
          saveState();
          input.disabled = true;
          checkBtn.disabled = true;
          showFeedback(feedback, isCorrect, q.answer, q.explanation);
        } else if (!quizSubmitted) {
          quizAnswers[q.id] = val;
        }
      });
      row.appendChild(input);
      row.appendChild(checkBtn);
      card.appendChild(row);
    } else {
      const essayBox = document.createElement("div");
      essayBox.className = "essay-box";

      const textarea = document.createElement("textarea");
      textarea.className = "essay-textarea";
      textarea.placeholder = "اكتب إجابتك المقالية هنا...";
      textarea.rows = 4;

      const savedEssay =
        mode === "bank" ? state.solved[q.id]?.answer : quizAnswers[q.id];
      if (typeof savedEssay === "string" && savedEssay !== "viewed") {
        textarea.value = savedEssay;
      }

      textarea.addEventListener("input", () => {
        const val = textarea.value;
        if (mode === "quiz" && !quizSubmitted) {
          quizAnswers[q.id] = val;
        } else if (mode === "bank") {
          state.solved[q.id] = {
            answer: val,
            correct: null,
            essay: true,
          };
          saveState();
        }
      });

      const actions = document.createElement("div");
      actions.className = "actions-row";

      const toggleBtn = document.createElement("button");
      toggleBtn.className = "btn btn-outline";
      toggleBtn.textContent = "إظهار الإجابة النموذجية";

      toggleBtn.addEventListener("click", () => {
        const hidden = feedback.classList.toggle("hidden");
        toggleBtn.textContent = hidden
          ? "إظهار الإجابة النموذجية"
          : "إخفاء الإجابة النموذجية";
        if (!hidden) {
          feedback.className = "feedback-box";
          feedback.innerHTML = `
            <strong>الإجابة النموذجية للمراجعة الذاتية:</strong>
            <div class="feedback-answer">${escapeHtml(q.answer)}</div>
            ${q.explanation ? `<div class="muted">${escapeHtml(q.explanation)}</div>` : ""}
          `;
          if (mode === "bank" && !state.solved[q.id]) {
            state.solved[q.id] = {
              answer: textarea.value.trim(),
              correct: null,
              essay: true,
            };
            saveState();
          }
        }
      });

      actions.appendChild(toggleBtn);
      essayBox.appendChild(textarea);
      essayBox.appendChild(actions);
      card.appendChild(essayBox);
    }
    card.appendChild(feedback);
    return card;
  }

  function showFeedback(el, isCorrect, answer, explanation) {
    el.className = `feedback-box ${isCorrect ? "correct" : "incorrect"}`;
    el.innerHTML = `
      <strong>${isCorrect ? "إجابة صحيحة ✓" : "إجابة خاطئة ✗"}</strong>
      <div class="feedback-answer">Correct Answer: ${escapeHtml(answer)}</div>
      ${explanation ? `<div class="muted">${escapeHtml(explanation)}</div>` : ""}
    `;
  }

  // Custom Quiz
  document.getElementById("btn-start-quiz").addEventListener("click", () => {
    const pool = filterQuestions(
      quizSubject.value,
      quizUnit.value,
      quizType.value,
    );
    const count = Math.min(
      Math.max(
        1,
        parseInt(document.getElementById("quiz-count").value || "10", 10),
      ),
      pool.length,
    );
    const durationMin = Math.max(
      0,
      parseInt(document.getElementById("quiz-duration").value || "0", 10),
    );
    if (!pool.length) return alert("لا توجد أسئلة مطابقة للفلتر المحدد.");

    quizQuestions = [...pool].sort(() => Math.random() - 0.5).slice(0, count);
    quizAnswers = {};
    quizSubmitted = false;

    document.getElementById("quiz-setup").classList.add("hidden");
    document.getElementById("quiz-results").classList.add("hidden");
    document.getElementById("quiz-active").classList.remove("hidden");

    const qContainer = document.getElementById("quiz-questions");
    qContainer.innerHTML = "";
    quizQuestions.forEach((q, idx) =>
      qContainer.appendChild(createQuestionCard(q, idx + 1, "quiz")),
    );
    document.getElementById("quiz-meta").textContent =
      `عدد الأسئلة: ${quizQuestions.length}`;

    if (quizTimerId) clearInterval(quizTimerId);
    const timerEl = document.getElementById("quiz-timer");
    if (durationMin > 0) {
      let secs = durationMin * 60;
      const update = () => {
        const m = String(Math.floor(secs / 60)).padStart(2, "0");
        const s = String(secs % 60).padStart(2, "0");
        timerEl.textContent = `${m}:${s}`;
        if (secs-- <= 0) submitQuiz();
      };
      update();
      quizTimerId = setInterval(update, 1000);
    } else {
      timerEl.textContent = "غير محدود";
    }
  });

  function submitQuiz() {
    if (quizSubmitted) return;
    quizSubmitted = true;
    if (quizTimerId) clearInterval(quizTimerId);

    let correct = 0;
    let graded = 0;
    quizQuestions.forEach((q) => {
      if (q.type === "essay") {
        state.solved[q.id] = {
          answer: quizAnswers[q.id] || "",
          correct: null,
          essay: true,
        };
        return;
      }
      graded++;
      const ans = quizAnswers[q.id];
      const ok =
        ans &&
        String(ans).trim().toLowerCase() ===
          String(q.answer).trim().toLowerCase();
      if (ok) correct++;
      state.solved[q.id] = { answer: ans || "", correct: !!ok };
    });

    const wrong = graded - correct;
    const percent = graded ? Math.round((correct / graded) * 100) : 100;
    state.quizHistory.unshift({
      date: new Date().toLocaleDateString("ar-EG"),
      unit: quizUnit.value === "all" ? "All Units" : quizUnit.value,
      total: graded,
      correct,
      wrong,
      percent,
    });
    saveState();

    document.getElementById("quiz-active").classList.add("hidden");
    document.getElementById("quiz-results").classList.remove("hidden");
    document.getElementById("quiz-results-summary").innerHTML = `
      <div class="stat-card"><span class="stat-label">الأسئلة المصححة</span><strong class="stat-value">${graded}</strong></div>
      <div class="stat-card success"><span class="stat-label">صحيحة</span><strong class="stat-value">${correct}</strong></div>
      <div class="stat-card danger"><span class="stat-label">خاطئة</span><strong class="stat-value">${wrong}</strong></div>
      <div class="stat-card accent"><span class="stat-label">النسبة</span><strong class="stat-value">${percent}%</strong></div>
    `;
  }

  document
    .getElementById("btn-submit-quiz")
    .addEventListener("click", submitQuiz);
  document.getElementById("btn-new-quiz").addEventListener("click", () => {
    document.getElementById("quiz-results").classList.add("hidden");
    document.getElementById("quiz-setup").classList.remove("hidden");
  });
  document
    .getElementById("btn-view-dashboard")
    .addEventListener("click", () => {
      document.querySelector('.nav-btn[data-view="dashboard"]').click();
    });

  renderDashboard();
  renderBank();
})();
