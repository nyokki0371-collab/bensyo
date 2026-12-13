// ==========================================================================
// 東洋医学弁証論治トレーニング - app.js
// ==========================================================================

const TOTAL_QUESTIONS = 15;

// アプリケーション状態管理
let currentExerciseQuestions = []; // 厳選シャッフルされた15問
let userAnswers = {};              // { 0: choiceIndex, ... }
let isGraded = false;              // 採点済みフラグ
let currentFilter = 'all';         // 'all' | 'wrong'

// 配列シャッフル関数 (Fisher-Yates)
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// 15問の問題セットを生成（問題・選択肢・正解位置の完全ランダム化）
function generateNewExerciseSet() {
  if (!QUESTION_DATABASE || QUESTION_DATABASE.length === 0) {
    alert("問題データが見つかりません。");
    return;
  }

  // 1. 初級・中級・上級がバランスよく混ざるようにシャッフルして15問抽出
  const pool = shuffleArray(QUESTION_DATABASE);
  const selected = pool.slice(0, Math.min(TOTAL_QUESTIONS, pool.length));

  // 2. 各問題の選択肢をランダムシャッフルし、正解インデックスを再計算
  currentExerciseQuestions = selected.map((q, qIndex) => {
    const isMulti = Boolean(q.multipleChoice && Array.isArray(q.correctAnswers));
    const origCorrectIndices = isMulti ? q.correctAnswers : [q.correctAnswer];
    const correctChoiceTexts = origCorrectIndices.map(idx => q.choices[idx]);

    // 選択肢をシャッフル
    const shuffledChoices = shuffleArray(q.choices);

    // シャッフル後の正解位置（配列）
    const newCorrectAnswerIndices = correctChoiceTexts
      .map(text => shuffledChoices.indexOf(text))
      .sort((a, b) => a - b);

    return {
      ...q,
      isMultipleChoice: isMulti,
      instanceId: `q_inst_${qIndex}`,
      shuffledChoices: shuffledChoices,
      shuffledCorrectAnswer: newCorrectAnswerIndices[0],
      shuffledCorrectAnswers: newCorrectAnswerIndices
    };
  });

  // 状態初期化
  userAnswers = {};
  isGraded = false;
  currentFilter = 'all';

  // UI描画
  renderQuickNav();
  renderQuestions();
  updateProgressUI();
  updateSummaryCardVisibility();

  // ページ先頭へスムーズスクロール
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 正誤判定ヘルパー（単一選択・複数選択両対応）
function isQuestionCorrect(q, userAnswer) {
  if (userAnswer === undefined) return false;
  if (q.isMultipleChoice) {
    if (!Array.isArray(userAnswer) || userAnswer.length !== q.shuffledCorrectAnswers.length) {
      return false;
    }
    const sortedUser = [...userAnswer].sort((a, b) => a - b);
    return sortedUser.every((val, idx) => val === q.shuffledCorrectAnswers[idx]);
  }
  return userAnswer === q.shuffledCorrectAnswer;
}

// クイックナビゲーション（上部1〜15のピル）の描画
function renderQuickNav() {
  const navList = document.getElementById('quick-nav-list');
  navList.innerHTML = '';

  currentExerciseQuestions.forEach((_, idx) => {
    const li = document.createElement('li');
    li.className = 'nav-pill';
    li.id = `nav-pill-${idx}`;
    li.textContent = idx + 1;
    li.onclick = () => scrollToQuestion(idx);
    navList.appendChild(li);
  });
}

// 指定した問題番号へスムーズスクロール
function scrollToQuestion(idx) {
  const card = document.getElementById(`question-card-${idx}`);
  if (card) {
    // ヘッダー高さを考慮してスクロール
    const headerOffset = 110;
    const elementPosition = card.getBoundingClientRect().top;
    const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

    window.scrollTo({
      top: offsetPosition,
      behavior: 'smooth'
    });

    // フォーカスアニメーション
    card.classList.add('highlight-focus');
    setTimeout(() => {
      card.classList.remove('highlight-focus');
    }, 1200);

    // ナビピルの現在地更新
    updateCurrentNavPill(idx);
  }
}

function updateCurrentNavPill(currentIdx) {
  currentExerciseQuestions.forEach((_, idx) => {
    const pill = document.getElementById(`nav-pill-${idx}`);
    if (pill) {
      if (idx === currentIdx) {
        pill.classList.add('current');
      } else {
        pill.classList.remove('current');
      }
    }
  });
}

// 15問のカードを描画
function renderQuestions() {
  const container = document.getElementById('questions-container');
  container.innerHTML = '';

  currentExerciseQuestions.forEach((q, qIndex) => {
    const card = document.createElement('article');
    card.className = 'question-card';
    card.id = `question-card-${qIndex}`;

    // 症例テキストと設問テキストの分離（改行が含まれる場合は症例風に表示）
    let bodyHtml = '';
    if (q.question.includes('\n')) {
      const parts = q.question.split('\n');
      const mainPrompt = parts[0];
      const caseText = parts.slice(1).join('\n');
      bodyHtml = `
        <div class="question-text">${escapeHtml(mainPrompt)}</div>
        <div class="case-box">${escapeHtml(caseText)}</div>
      `;
    } else {
      bodyHtml = `<div class="question-text">${escapeHtml(q.question)}</div>`;
    }

    // 選択肢HTML
    const choicesHtml = q.shuffledChoices.map((choiceText, cIndex) => {
      const isSelected = q.isMultipleChoice
        ? Array.isArray(userAnswers[qIndex]) && userAnswers[qIndex].includes(cIndex)
        : userAnswers[qIndex] === cIndex;
      let extraClass = isSelected ? 'selected' : '';

      if (isGraded) {
        extraClass += ' disabled';
        const isCorrectChoice = q.shuffledCorrectAnswers.includes(cIndex);
        if (isCorrectChoice) {
          extraClass += ' correct-choice';
        } else if (isSelected && !isCorrectChoice) {
          extraClass += ' incorrect-choice';
        }
      }

      return `
        <button type="button" 
                class="choice-btn ${extraClass}" 
                id="q-${qIndex}-choice-${cIndex}" 
                onclick="handleSelectChoice(${qIndex}, ${cIndex})">
          <span class="choice-index">${cIndex + 1}</span>
          <span class="choice-content">${escapeHtml(choiceText)}</span>
        </button>
      `;
    }).join('');

    // 解説HTML（採点後に表示）
    const isAnswered = q.isMultipleChoice
      ? Array.isArray(userAnswers[qIndex]) && userAnswers[qIndex].length > 0
      : userAnswers[qIndex] !== undefined;
    const isCorrect = isQuestionCorrect(q, userAnswers[qIndex]);
    const evalClass = isCorrect ? 'eval-correct' : 'eval-incorrect';
    const evalText = isCorrect ? '◎ 正解' : isAnswered ? '× 不正解' : '× 未回答';

    // 選択肢シャッフル後の正解番号（1〜4）に同期させて【正解：X】を更新
    const currentCorrectNumbers = q.shuffledCorrectAnswers.map(idx => idx + 1).join(', ');
    let formattedExplanation = q.explanation;
    if (formattedExplanation.startsWith('【正解：')) {
      formattedExplanation = formattedExplanation.replace(/^【正解：[^】]+】/, `【正解：${currentCorrectNumbers}】`);
    }

    const explanationHtml = `
      <div id="explanation-${qIndex}" class="explanation-card ${isGraded ? 'show' : ''}">
        <div class="explanation-header">
          <span class="eval-pill ${evalClass}">${evalText}</span>
          <span class="q-source-tag">根拠：${escapeHtml(q.source.pdf)} (P.${q.source.page})</span>
        </div>
        <div class="explanation-body">
          ${escapeHtml(formattedExplanation)}
        </div>
        ${q.differentialPoints ? `
          <div class="diff-point-box">
            💡 <strong>鑑別ポイント：</strong>${escapeHtml(q.differentialPoints)}
          </div>
        ` : ''}
      </div>
    `;

    card.innerHTML = `
      <div class="question-meta">
        <div class="q-badge-wrap">
          <span class="q-num-badge">第 ${qIndex + 1} 問</span>
        </div>
      </div>
      ${bodyHtml}
      <div class="choices-list">
        ${choicesHtml}
      </div>
      ${explanationHtml}
    `;

    container.appendChild(card);
  });
}

// 選択肢タップ時のハンドラー（採点前なら回答変更・未回答状態を更新）
function handleSelectChoice(qIndex, cIndex) {
  if (isGraded) return; // 採点後は変更不可

  const q = currentExerciseQuestions[qIndex];
  if (q && q.isMultipleChoice) {
    const current = Array.isArray(userAnswers[qIndex]) ? [...userAnswers[qIndex]] : [];
    const pos = current.indexOf(cIndex);
    if (pos >= 0) {
      current.splice(pos, 1);
    } else {
      current.push(cIndex);
    }
    if (current.length === 0) {
      delete userAnswers[qIndex];
    } else {
      userAnswers[qIndex] = current;
    }

    for (let i = 0; i < 4; i++) {
      const btn = document.getElementById(`q-${qIndex}-choice-${i}`);
      if (btn) {
        if (current.includes(i)) {
          btn.classList.add('selected');
        } else {
          btn.classList.remove('selected');
        }
      }
    }
  } else {
    userAnswers[qIndex] = cIndex;

    // 該当設問の選択肢ボタンスタイル更新
    for (let i = 0; i < 4; i++) {
      const btn = document.getElementById(`q-${qIndex}-choice-${i}`);
      if (btn) {
        if (i === cIndex) {
          btn.classList.add('selected');
        } else {
          btn.classList.remove('selected');
        }
      }
    }
  }

  updateProgressUI();
}

// 進捗バーとナビゲーションピルの更新
function updateProgressUI() {
  const answeredCount = Object.keys(userAnswers).length;
  document.getElementById('answered-count').textContent = answeredCount;

  const percentage = Math.round((answeredCount / TOTAL_QUESTIONS) * 100);
  document.getElementById('progress-bar-fill').style.width = `${percentage}%`;

  // ナビピルの色分け更新
  currentExerciseQuestions.forEach((q, idx) => {
    const pill = document.getElementById(`nav-pill-${idx}`);
    if (!pill) return;

    pill.className = 'nav-pill'; // リセット

    if (isGraded) {
      const isCorrect = isQuestionCorrect(q, userAnswers[idx]);
      if (isCorrect) {
        pill.classList.add('scored-correct');
      } else {
        pill.classList.add('scored-incorrect');
      }
    } else {
      if (userAnswers[idx] !== undefined) {
        pill.classList.add('answered');
      }
    }
  });
}

// 「採点する」ボタン押下時
function handleGradeClick() {
  if (isGraded) {
    // 既に採点済みの場合は結果画面上部へスクロール
    const summaryCard = document.getElementById('result-summary');
    if (summaryCard) {
      summaryCard.scrollIntoView({ behavior: 'smooth' });
    }
    return;
  }

  const answeredCount = Object.keys(userAnswers).length;
  const unansweredCount = TOTAL_QUESTIONS - answeredCount;

  if (unansweredCount > 0) {
    showModal({
      title: "未回答の問題があります",
      message: `未回答の問題が ${unansweredCount} 問あります。\n未回答のまま採点すると不正解となりますが、採点を実行しますか？`,
      confirmText: "このまま採点する",
      cancelText: "回答を続ける",
      onConfirm: () => {
        closeModal();
        executeGrading();
      }
    });
  } else {
    executeGrading();
  }
}

// 採点処理の実行
function executeGrading() {
  isGraded = true;

  let correctCount = 0;
  let wrongCount = 0;

  currentExerciseQuestions.forEach((q, idx) => {
    if (isQuestionCorrect(q, userAnswers[idx])) {
      correctCount++;
    } else {
      wrongCount++;
    }
  });

  const accuracy = Math.round((correctCount / TOTAL_QUESTIONS) * 100);

  // サマリーカードの数値更新
  document.getElementById('summary-correct-count').textContent = correctCount;
  document.getElementById('summary-accuracy').textContent = accuracy;
  document.getElementById('wrong-count-badge').textContent = wrongCount;

  // ボタンテキストの変更
  document.getElementById('btn-grade-text').textContent = '採点結果を確認';

  // 画面再描画（解説表示・正解/不正解ハイライト）
  renderQuestions();
  updateProgressUI();
  updateSummaryCardVisibility();

  // サマリーへスムーズスクロール
  const summary = document.getElementById('result-summary');
  summary.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// 採点サマリーカードの表示・非表示切り替え
function updateSummaryCardVisibility() {
  const summary = document.getElementById('result-summary');
  if (isGraded) {
    summary.classList.add('show');
  } else {
    summary.classList.remove('show');
  }
}

// 採点後の復習フィルター（全問表示 / 間違えた問題のみ）
function setReviewFilter(filterType) {
  if (!isGraded) return;
  currentFilter = filterType;

  document.getElementById('filter-all').classList.toggle('active', filterType === 'all');
  document.getElementById('filter-wrong').classList.toggle('active', filterType === 'wrong');

  currentExerciseQuestions.forEach((q, idx) => {
    const card = document.getElementById(`question-card-${idx}`);
    if (!card) return;

    const isCorrect = isQuestionCorrect(q, userAnswers[idx]);

    if (filterType === 'wrong') {
      if (isCorrect) {
        card.style.display = 'none';
      } else {
        card.style.display = 'block';
      }
    } else {
      card.style.display = 'block';
    }
  });
}

// 「回答をリセット」確認ダイアログ
function confirmResetAnswers() {
  showModal({
    title: "回答のリセット",
    message: "現在の15問の回答をすべて消去し、最初から解き直しますか？\n（※問題の内容は変わりません）",
    confirmText: "リセットする",
    cancelText: "キャンセル",
    onConfirm: () => {
      closeModal();
      resetAnswersOnly();
    }
  });
}

// 回答のみを消去して未回答に戻す
function resetAnswersOnly() {
  userAnswers = {};
  isGraded = false;
  currentFilter = 'all';

  document.getElementById('btn-grade-text').textContent = '採点する';

  renderQuestions();
  updateProgressUI();
  updateSummaryCardVisibility();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 「問題を変更」確認ダイアログ
function confirmChangeQuestions() {
  const answeredCount = Object.keys(userAnswers).length;
  if (answeredCount > 0 && !isGraded) {
    showModal({
      title: "問題の変更",
      message: "現在の問題と途中回答を破棄して、新しい15問に変更しますか？",
      confirmText: "新しく15問出題",
      cancelText: "続ける",
      onConfirm: () => {
        closeModal();
        generateNewExerciseSet();
      }
    });
  } else {
    generateNewExerciseSet();
  }
}

// 汎用モーダル制御
let modalConfirmCallback = null;

function showModal({ title, message, confirmText, cancelText, onConfirm }) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-message').textContent = message;

  const btnConfirm = document.getElementById('modal-btn-confirm');
  btnConfirm.textContent = confirmText || '実行する';

  const btnCancel = document.getElementById('modal-btn-cancel');
  btnCancel.textContent = cancelText || 'キャンセル';

  modalConfirmCallback = onConfirm;

  btnConfirm.onclick = () => {
    if (modalConfirmCallback) modalConfirmCallback();
  };

  document.getElementById('confirm-modal').classList.add('show');
}

function closeModal() {
  document.getElementById('confirm-modal').classList.remove('show');
  modalConfirmCallback = null;
}

// XSS対策のエスケープ処理
function escapeHtml(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// アプリ初期化
document.addEventListener('DOMContentLoaded', () => {
  generateNewExerciseSet();
});
