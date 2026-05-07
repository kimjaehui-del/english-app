'use strict';

// ── 상태 ──────────────────────────────────────────────────────────────────────
let currentTab = 'today';
let todayWords = [];
let quizWords = [];
let quizIndex = 0;
let quizScore = 0;
let cardIndex = 0;
let cardFlipped = false;
let quizAnswered = false;
let deferredInstallPrompt = null;

// ── 초기화 ────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  registerSW();
  todayWords = getTodayWords();
  quizWords  = getYesterdayWords();
  renderCard();
  renderWordList();
  renderProgress();
  updateDate();
  setupTabs();
  setupCardEvents();
  setupSwipe();
  setupNotification();
  setupInstallPrompt();
});

function updateDate() {
  const d = new Date();
  document.getElementById('today-date').textContent =
    d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
}

// ── 서비스워커 ────────────────────────────────────────────────────────────────
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js')
    .then(reg => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) {
            showToast('앱이 업데이트됐습니다. 새로고침해주세요.');
          }
        });
      });
      navigator.serviceWorker.ready.then(() => {
        navigator.serviceWorker.controller?.postMessage({ type: 'SCHEDULE_NOTIFICATION' });
      });
    })
    .catch(() => {});
}

// ── PWA 설치 배너 ─────────────────────────────────────────────────────────────
function setupInstallPrompt() {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone;
  if (isStandalone) return;

  if (isIOS) {
    if (!localStorage.getItem('ios_banner_dismissed')) {
      document.getElementById('ios-banner').classList.remove('hidden');
      document.getElementById('btn-ios-close').addEventListener('click', () => {
        document.getElementById('ios-banner').classList.add('hidden');
        localStorage.setItem('ios_banner_dismissed', '1');
      });
    }
  } else {
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (!localStorage.getItem('install_banner_dismissed')) {
        document.getElementById('install-banner').classList.remove('hidden');
      }
    });
    document.getElementById('btn-install').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      document.getElementById('install-banner').classList.add('hidden');
    });
    document.getElementById('btn-install-close').addEventListener('click', () => {
      document.getElementById('install-banner').classList.add('hidden');
      localStorage.setItem('install_banner_dismissed', '1');
    });
  }
}

// ── 탭 전환 ───────────────────────────────────────────────────────────────────
function setupTabs() {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.nav-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-content').forEach(c =>
    c.classList.toggle('hidden', c.id !== `tab-${tab}`));

  if (tab === 'today') { cardIndex = 0; cardFlipped = false; renderCard(); }
  if (tab === 'quiz')  initQuiz();
  if (tab === 'stats') setTimeout(renderStats, 50);
}

// ── 오늘의 단어 카드 ──────────────────────────────────────────────────────────
function renderCard() {
  if (!todayWords.length) return;
  const w = todayWords[cardIndex];

  document.getElementById('word-card').classList.remove('flipped');
  cardFlipped = false;

  document.getElementById('card-word').textContent        = w[0];
  document.getElementById('card-ipa').textContent         = w[1];
  document.getElementById('card-pron').textContent        = w[2];
  document.getElementById('card-meaning').textContent     = w[3];
  document.getElementById('card-category').textContent    = w[4];
  document.getElementById('card-category-back').textContent = w[4];
  document.getElementById('card-ipa-back').textContent    = w[1];
  document.getElementById('card-pron-back').textContent   = '[' + w[2] + ']';
  document.getElementById('card-counter').textContent     = `${cardIndex + 1} / ${todayWords.length}`;

  document.getElementById('btn-prev').disabled = cardIndex === 0;
  document.getElementById('btn-next').disabled = cardIndex === todayWords.length - 1;

  const learned = getLearnedSet().has(w[0]);
  const btn = document.getElementById('btn-learned');
  btn.textContent = learned ? '✓ 완료됨' : '학습 완료';
  btn.classList.toggle('learned', learned);
}

function renderWordList() {
  const learnedSet = getLearnedSet();
  document.getElementById('word-list').innerHTML = todayWords.map((w, i) => `
    <div class="word-item${learnedSet.has(w[0]) ? ' learned' : ''}" onclick="jumpToCard(${i})">
      <div class="word-item-top">
        <div class="word-item-word">${w[0]}</div>
        <button class="btn-speak-sm" data-word="${w[0].replace(/"/g, '&quot;')}" onclick="event.stopPropagation();speakWord(this.dataset.word)" aria-label="발음">🔊</button>
      </div>
      <div class="word-item-info">
        <span class="ipa">${w[1]}</span>
        <span class="pron">[${w[2]}]</span>
        <span class="meaning">${w[3]}</span>
      </div>
    </div>
  `).join('');
}

function jumpToCard(i) {
  cardIndex = i;
  renderCard();
  document.getElementById('card-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderProgress() {
  const learnedSet = getLearnedSet();
  const learned = todayWords.filter(w => learnedSet.has(w[0])).length;
  const pct = todayWords.length ? Math.round(learned / todayWords.length * 100) : 0;
  document.getElementById('progress-bar').style.width = pct + '%';
  document.getElementById('progress-text').textContent = `오늘 ${learned}/${todayWords.length}단어 학습`;
  document.getElementById('progress-pct').textContent  = pct + '%';
}

// ── 카드 이벤트 ───────────────────────────────────────────────────────────────
function setupCardEvents() {
  const card = document.getElementById('word-card');

  // 마우스 클릭(PC)으로 뒤집기
  card.addEventListener('click', e => {
    if (e.pointerType === 'mouse') flipCard();
  });

  document.getElementById('btn-prev').addEventListener('click', () => {
    if (cardIndex > 0) { cardIndex--; renderCard(); }
  });
  document.getElementById('btn-next').addEventListener('click', () => {
    if (cardIndex < todayWords.length - 1) { cardIndex++; renderCard(); }
  });
  document.getElementById('btn-learned').addEventListener('click', () => {
    const w = todayWords[cardIndex];
    toggleLearned(w[0]);
    renderCard();
    renderWordList();
    renderProgress();
    showToast(getLearnedSet().has(w[0]) ? '✓ 학습 완료로 표시했어요!' : '표시를 해제했어요.');
  });

  document.getElementById('btn-next-quiz').addEventListener('click', () => {
    quizIndex++;
    renderQuiz();
  });
  document.getElementById('btn-retry-quiz').addEventListener('click', initQuiz);

  document.getElementById('btn-speak-front').addEventListener('click', e => {
    e.stopPropagation();
    speakWord(todayWords[cardIndex][0]);
  });
  document.getElementById('btn-speak-quiz').addEventListener('click', e => {
    e.stopPropagation();
    if (quizWords && quizWords[quizIndex]) speakWord(quizWords[quizIndex][0]);
  });
}

function flipCard() {
  cardFlipped = !cardFlipped;
  document.getElementById('word-card').classList.toggle('flipped', cardFlipped);
  vibrate(10);
}

// ── 스와이프 제스처 ───────────────────────────────────────────────────────────
function setupSwipe() {
  const card = document.getElementById('word-card');
  let startX = 0, startY = 0, startT = 0;

  card.addEventListener('touchstart', e => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    startT = Date.now();
  }, { passive: true });

  card.addEventListener('touchend', e => {
    if (e.target.closest('.btn-speak')) return;
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    const dt = Date.now() - startT;

    // 탭 → 뒤집기
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && dt < 250) {
      flipCard();
      return;
    }

    // 수평 스와이프 → 카드 이동
    if (Math.abs(dx) > Math.abs(dy) * 1.5 && Math.abs(dx) > 45 && dt < 400) {
      if (dx < 0 && cardIndex < todayWords.length - 1) {
        cardIndex++;
        animateCardChange('left');
        renderCard();
        vibrate(12);
      } else if (dx > 0 && cardIndex > 0) {
        cardIndex--;
        animateCardChange('right');
        renderCard();
        vibrate(12);
      }
    }
  }, { passive: true });
}

function animateCardChange(direction) {
  const card = document.getElementById('word-card');
  const x = direction === 'left' ? '-30px' : '30px';
  card.style.cssText = `transition:transform .1s,opacity .1s;transform:translateX(${x});opacity:.3`;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    card.style.cssText = 'transition:transform .18s,opacity .18s;transform:translateX(0);opacity:1';
    setTimeout(() => { card.style.cssText = ''; }, 200);
  }));
}

// ── 학습 완료 저장 ────────────────────────────────────────────────────────────
function getLearnedSet() {
  const key = `learned_${new Date().toDateString()}`;
  try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
  catch { return new Set(); }
}

function toggleLearned(word) {
  const key = `learned_${new Date().toDateString()}`;
  const set = getLearnedSet();
  if (set.has(word)) set.delete(word); else set.add(word);
  localStorage.setItem(key, JSON.stringify([...set]));
}

// ── 퀴즈 ──────────────────────────────────────────────────────────────────────
function initQuiz() {
  quizIndex   = 0;
  quizScore   = 0;
  quizAnswered = false;
  document.getElementById('quiz-result').classList.add('hidden');
  document.getElementById('quiz-question').classList.remove('hidden');

  if (!quizWords || quizWords.length < 4) {
    document.getElementById('quiz-question').innerHTML = `
      <p class="no-stats" style="margin-top:60px">
        📖 복습할 단어가 없습니다.<br><br>
        오늘의 단어를 학습한 뒤 내일 다시 도전해보세요!
      </p>`;
    return;
  }
  renderQuiz();
}

function renderQuiz() {
  if (quizIndex >= quizWords.length) { showQuizResult(); return; }

  const correct = quizWords[quizIndex];
  const options = [correct, ...getWrongOptions(correct, 3)].sort(() => Math.random() - 0.5);

  document.getElementById('quiz-progress').textContent     = `${quizIndex + 1} / ${quizWords.length}`;
  document.getElementById('quiz-score-display').textContent = `점수: ${quizScore}`;
  document.getElementById('quiz-word').textContent         = correct[0];
  document.getElementById('quiz-ipa').textContent          = correct[1];
  document.getElementById('quiz-options').innerHTML = options.map(opt => `
    <button class="quiz-option" data-correct="${opt[0] === correct[0]}" onclick="selectAnswer(this)">
      ${opt[3]}
    </button>
  `).join('');

  quizAnswered = false;
  document.getElementById('btn-next-quiz').classList.add('hidden');
  document.getElementById('quiz-feedback').textContent = '';
  document.getElementById('quiz-feedback').className   = 'quiz-feedback';
}

function selectAnswer(btn) {
  if (quizAnswered) return;
  quizAnswered = true;

  const isCorrect = btn.dataset.correct === 'true';
  document.querySelectorAll('.quiz-option').forEach(b => {
    b.disabled = true;
    if (b.dataset.correct === 'true') b.classList.add('correct');
    else if (b === btn)               b.classList.add('wrong');
  });

  const fb = document.getElementById('quiz-feedback');
  if (isCorrect) {
    quizScore++;
    fb.textContent = '✓ 정답입니다!';
    fb.className   = 'quiz-feedback correct';
    vibrate(30);
  } else {
    fb.textContent = '✗ 틀렸습니다.';
    fb.className   = 'quiz-feedback wrong';
    vibrate([30, 60, 30]);
  }
  document.getElementById('btn-next-quiz').classList.remove('hidden');
}

function showQuizResult() {
  document.getElementById('quiz-question').classList.add('hidden');
  document.getElementById('quiz-result').classList.remove('hidden');

  const pct = Math.round(quizScore / quizWords.length * 100);
  const [emoji, msg] =
    pct === 100 ? ['🏆', '완벽해요! 모든 단어를 기억했어요.'] :
    pct >= 80   ? ['⭐', '훌륭해요! 거의 다 기억했어요.']    :
    pct >= 60   ? ['👍', '잘했어요! 조금 더 연습해봐요.']    :
                  ['💪', '괜찮아요! 다시 도전해봐요.'];

  document.getElementById('result-emoji').textContent   = emoji;
  document.getElementById('result-score').textContent   = `${quizScore} / ${quizWords.length}`;
  document.getElementById('result-percent').textContent = `${pct}%`;
  document.getElementById('result-message').textContent = msg;

  const dateKey = new Date(Date.now() - 86400000).toDateString();
  localStorage.setItem(`quiz_result_${dateKey}`,
    JSON.stringify({ score: quizScore, total: quizWords.length, pct }));
}

// ── 알림 ──────────────────────────────────────────────────────────────────────
function setupNotification() {
  updateNotifBtn(localStorage.getItem('notification_enabled') === 'true');
  document.getElementById('btn-notification').addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast('이 브라우저는 알림을 지원하지 않습니다.');
      return;
    }
    if (Notification.permission === 'denied') {
      showToast('알림이 차단됐습니다. 브라우저 설정에서 허용해주세요.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      const next = localStorage.getItem('notification_enabled') !== 'true';
      localStorage.setItem('notification_enabled', String(next));
      updateNotifBtn(next);
      if (next) {
        navigator.serviceWorker.ready.then(() => {
          navigator.serviceWorker.controller?.postMessage({ type: 'SCHEDULE_NOTIFICATION' });
        });
        showToast('매일 오전 7시에 학습 알림이 옵니다! 🔔');
      } else {
        showToast('알림을 껐습니다.');
      }
    }
  });
}

function updateNotifBtn(enabled) {
  const btn = document.getElementById('btn-notification');
  btn.textContent = enabled ? '🔔 알림 켜짐 (오전 7시)' : '🔕 알림 설정';
  btn.classList.toggle('active', !!enabled);
}

// ── 통계 ──────────────────────────────────────────────────────────────────────
function renderStats() {
  const results = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const raw = localStorage.getItem(`quiz_result_${d.toDateString()}`);
    if (raw) {
      const p = JSON.parse(raw);
      results.push({
        date: d.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' }),
        ...p
      });
    }
  }

  const el = document.getElementById('stats-content');
  if (!results.length) {
    el.innerHTML = '<p class="no-stats">아직 퀴즈 기록이 없습니다.<br>오늘의 단어를 학습하고 내일 복습해보세요!</p>';
    return;
  }
  el.innerHTML = `<div class="stats-list">${results.map(r => `
    <div class="stat-item">
      <span class="stat-date">${r.date}</span>
      <div class="stat-bar-wrap"><div class="stat-bar" style="width:${r.pct}%"></div></div>
      <span class="stat-score">${r.score}/${r.total} (${r.pct}%)</span>
    </div>
  `).join('')}</div>`;
}

// ── 유틸 ──────────────────────────────────────────────────────────────────────
function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toast.classList.remove('show'), 3000);
}

function vibrate(pattern) {
  if (navigator.vibrate) navigator.vibrate(pattern);
}

function speakWord(text) {
  if (!window.speechSynthesis) {
    showToast('이 기기는 음성 재생을 지원하지 않습니다.');
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.85;
  window.speechSynthesis.speak(u);
  vibrate(10);
}
