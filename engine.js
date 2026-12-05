export const EXAM = Object.freeze({ size: 40, minutes: 40, pass: 32, target: 37 });

export const MODES = Object.freeze({
  exam: { label: 'Полноценный экзамен', size: 40, exam: true },
  visual: { label: 'Экзамен с изображениями', size: 40, exam: true },
  topic: { label: 'Тренировка по темам', size: 20 },
  mistakes: { label: 'Работа над ошибками', size: 20 },
  difficult: { label: 'Сложные вопросы', size: 20 },
  favorites: { label: 'Избранные вопросы', size: 20 },
  new: { label: 'Новые вопросы', size: 20 },
  recall: { label: 'Без вариантов ответа', size: 15, recall: true },
  numeric: { label: 'Числовые нормативы', size: 20, category: 'Числовые нормативы' },
  signs: { label: 'Дорожные знаки', size: 20, category: 'Дорожные знаки' },
  intersections: { label: 'Перекрёстки', size: 20, category: 'Перекрёстки' },
  regulator: { label: 'Регулировщик', size: 20, category: 'Регулировщик' },
  firstAid: { label: 'Первая помощь', size: 20, category: 'Первая помощь' },
  quick: { label: 'Быстрая тренировка', size: 10 },
  adaptive: { label: 'Персональная тренировка', size: 20 },
  review: { label: 'Повторение изученного', size: 20 },
  unseen: { label: 'Экзамен по незнакомым вопросам', size: 40, exam: true },
  mastery: { label: 'PDD Mastery 100', size: 1 },
  flashcards: { label: 'Карточки нормативов', size: 10, recall: true, category: 'Числовые нормативы' },
  visualPractice: { label: 'Визуальная тренировка', size: 15 },
  findError: { label: 'Найди ошибку', size: 10 },
  similar: { label: 'Похожие правила', size: 10 },
  explain: { label: 'Объясни своими словами', size: 8, recall: true },
  retention: { label: 'Контроль запоминания', size: 10, recall: true },
  guesses: { label: 'Антиугадывание', size: 10 },
  weakExam: { label: 'Экзамен по слабым темам', size: 40, exam: true },
});

export const WEAK_CATEGORIES = Object.freeze([
  'Скоростные ограничения', 'Числовые нормативы', 'Перекрёстки', 'Приоритет движения',
  'Железнодорожные переезды', 'Технические неисправности', 'Первая помощь',
  'Регулировщик', 'Трамваи', 'Дорожные знаки', 'Обгон', 'Перестроение',
]);

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const INTERVALS = [30 * MINUTE, 3 * 60 * MINUTE, DAY, 3 * DAY, 7 * DAY];
const FINAL_PREPARATION = Date.parse('2026-12-14T00:00:00+05:00');
export const CONFIDENCE = Object.freeze({ sure:'Уверен', unsure:'Сомневаюсь', guess:'Угадал' });
export const ERROR_REASONS = Object.freeze({
  unknown:'Не знаю правило', numeric:'Забыл числовой норматив', wording:'Неправильно понял вопрос',
  visual:'Неправильно проанализировал изображение', similar:'Перепутал похожие правила',
  careless:'Ответил невнимательно', guess:'Угадал ответ',
});
export const MASTERY_STAGES = ['Понимание', 'Проверка', 'Запоминание', 'Применение', 'Закрепление'];
const practiceDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Qyzylorda', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function newProgress() {
  return { answers: 0, items: {}, history: [], rules: {} };
}

export function ruleKey(question) {
  const citation = String(question.rule || '').match(/(?:^|\s)п\.\s*\d+(?:-\d+)?(?:\s+подп\.\s*\d+)?/iu)?.[0]
    ?? question.rule ?? question.id;
  return normalizedQuestion(question.category + ' ' + citation).replace(/ /g, '-');
}

export function suggestedReason(question) {
  if (question.image) return 'visual';
  if (['Числовые нормативы', 'Скоростные ограничения'].includes(question.category)) return 'numeric';
  return 'unknown';
}

export function recordFeedback(progress, question, response, confidence, reason, trainingStage) {
  const item = progress.items[question.id];
  if (!item) return;
  if (Object.hasOwn(CONFIDENCE, confidence)) item.lastConfidence = confidence;
  if (response !== question.correct && Object.hasOwn(ERROR_REASONS, reason)) item.lastReason = reason;
  if (confidence === 'guess' && response === question.correct) {
    item.guessed = true;
    item.stage = 0;
    item.dueAfter = progress.answers + 5;
    item.dueAt = null;
    item.otherQuestions = [];
    const rule = progress.rules?.[ruleKey(question)];
    if (rule && Number.isInteger(trainingStage) && rule.stage === trainingStage + 1) {
      rule.stage = trainingStage;
      if (trainingStage === 4) rule.dueAt = Date.now() + 30 * MINUTE;
    }
  }
}

export function nextMastery(bank, progress, now = Date.now()) {
  const grouped = new Map();
  for (const question of bank.filter(question => question.verified)) {
    const key = ruleKey(question);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(question);
  }
  const ranking = [];
  for (const [key, questions] of grouped) {
    const item = progress.rules?.[key];
    const stage = item?.stage || 0;
    if (stage === 5 || (stage === 4 && now < item.dueAt)) continue;
    const options = stage === 3 ? questions.filter(question => question.id !== item?.introId && question.id !== item?.checkedId) : questions;
    if (!options.length) continue;
    const priority = (stage ? 7 : 0) + (stage === 4 ? 4 : 0) +
      (questions.length > 1 ? 2 : 0) + (WEAK_CATEGORIES.includes(questions[0].category) ? 3 : 0) +
      (questions.some(question => isDue(progress.items?.[question.id], progress.answers, now)) ? 4 : 0);
    ranking.push({stage, priority, question: options.find(question => question.id === item?.introId) ??
      options.find(question => question.image) ?? options[0]});
  }
  return ranking.sort((a, b) => b.priority - a.priority)[0];
}

export function advanceMastery(progress, question, expected, { correct = true, now = Date.now() } = {}) {
  const rules = progress.rules ??= {};
  const item = rules[ruleKey(question)] ??= { stage: 0 };
  if (item.stage !== expected || expected >= 5) return false;
  if (!correct) {
    item.stage = 0;
    return false;
  }
  if (expected === 3 && (item.introId === question.id || item.checkedId === question.id)) return false;
  if (expected === 4 && now < item.dueAt) return false;
  if (expected === 0) item.introId = question.id;
  if (expected === 1) item.checkedId = question.id;
  if (expected === 3) item.dueAt = now + 30 * MINUTE;
  item.stage++;
  return true;
}

function shuffle(list, random) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

export function isDue(item, answerCount, now = Date.now()) {
  return Boolean(item && (
    (Number.isInteger(item.dueAfter) && (Array.isArray(item.otherQuestions)
      ? item.otherQuestions.length >= 5 : answerCount >= item.dueAfter)) ||
    (Number.isFinite(item.dueAt) && now >= item.dueAt)
  ));
}

export function mastery(item, answerCount = 0, now = Date.now()) {
  if (!item?.attempts) return 'Не изучено';
  if (!item.lastCorrect) return 'Слабое знание';
  if (isDue(item, answerCount, now) || item.stage != null) return 'Требуется повторение';
  if ((item.correctDays?.length ?? 0) >= 3 && item.correct / item.attempts >= 0.75) return 'Усвоено';
  return (item.correctDays?.length ?? 0) >= 2 ? 'Хорошее знание' : 'Требуется повторение';
}

export function prepareQuestion(question, random = Math.random) {
  if (question.shuffle === false) return { ...question, options: [...question.options] };
  const order = shuffle(question.options.map((_, index) => index), random);
  return {
    ...question,
    options: order.map(index => question.options[index]),
    correct: order.indexOf(question.correct),
  };
}

export function selectQuestions(bank, mode, progress = {}, settings = {}) {
  const config = MODES[mode];
  if (!config) return [];
  const { category, now = Date.now(), random = Math.random, weakCategories = WEAK_CATEGORIES } = settings;
  const size = config.exam
    ? EXAM.size
    : Number.isInteger(settings.size) && settings.size > 0 ? settings.size : config.size;
  const items = progress.items ?? {};
  const answerCount = progress.answers ?? 0;
  const due = question => isDue(items[question.id], answerCount, now);
  const verified = new Map();
  for (const question of bank) {
    if (question.verified === true && !verified.has(question.id)) verified.set(question.id, question);
  }
  let pool = shuffle(verified.values(), random);
  const wantedCategory = config.category ?? category;
  if (wantedCategory) pool = pool.filter(question => question.category === wantedCategory);

  switch (mode) {
    case 'exam': {
      const illustrated = pool.find(question => question.image);
      if (illustrated && !pool.slice(0,size).some(question => question.image))
        pool = shuffle([illustrated,...pool.filter(question => question !== illustrated).slice(0,size-1)],random);
      break;
    }
    case 'mastery': {
      const next = nextMastery(pool, progress, now);
      return next ? [{ ...prepareQuestion(next.question, random), masteryStage: next.stage }] : [];
    }
    case 'visualPractice':
      pool = pool.filter(question => question.image);
      break;
    case 'findError':
      pool = pool.filter(question => question.image && (question.violation ||
        ['vis-queue-at-green','vis-rail-queue','vis-supp-yellow-parking','vis-supp-reversible-cross',
          'vis-supp-green-pedestrian','vis-closed-rail'].includes(question.id)));
      break;
    case 'retention':
      pool = pool.filter(question => items[question.id]?.attempts && Number.isFinite(items[question.id].lastAt) &&
        practiceDay.format(items[question.id].lastAt) !== practiceDay.format(now))
        .sort((a, b) => Number(due(b)) - Number(due(a)));
      break;
    case 'guesses':
      pool = pool.filter(question => items[question.id]?.guessed).sort((a, b) => Number(due(b)) - Number(due(a)));
      break;
    case 'similar': {
      const groups = new Map();
      for (const question of pool) {
        if (!groups.has(question.category)) groups.set(question.category, []);
        groups.get(question.category).push(question);
      }
      const groupErrors = questions => questions.reduce((n, question) => n +
        (items[question.id]?.lastReason === 'similar' ? 3 : (items[question.id]?.errors ?? 0)), 0);
      pool = [...groups.values()].sort((a, b) => groupErrors(b) - groupErrors(a))[0] ?? [];
      break;
    }
    case 'visual': {
      const illustrated = pool.filter(question => question.image);
      if (!illustrated.length) return [];
      const selected = [...illustrated, ...pool.filter(question => !question.image)].slice(0, size);
      pool = shuffle(selected, random);
      break;
    }
    case 'new':
    case 'unseen':
      pool = pool.filter(question => !items[question.id]?.attempts && !items[question.id]?.seen);
      break;
    case 'mistakes':
      pool = pool.filter(question => items[question.id]?.errors > 0).sort((a, b) => Number(due(b)) - Number(due(a)));
      break;
    case 'difficult':
      pool = pool.filter(question => question.difficulty === 'hard');
      break;
    case 'favorites':
      pool = pool.filter(question => items[question.id]?.favorite);
      break;
    case 'review':
      pool = pool.filter(question => items[question.id]?.attempts).sort((a, b) => Number(due(b)) - Number(due(a)));
      break;
    case 'recall': {
      if (settings.daily) {
        const priority = question => 4 * Number(due(question)) +
          2 * Number(items[question.id]?.lastCorrect === false) + Number(question.category === 'Числовые нормативы');
        pool.sort((a, b) => priority(b) - priority(a));
      }
      break;
    }
    case 'weakExam':
    case 'adaptive': {
      const weaknesses = new Map();
      for (const question of pool) {
        const item = items[question.id];
        if (!item?.attempts) continue;
        const entry = weaknesses.get(question.category) ?? { attempts: 0, errors: 0 };
        entry.attempts += item.attempts;
        entry.errors += item.errors;
        weaknesses.set(question.category, entry);
      }
      const priority = question => {
        const item = items[question.id];
        const theme = weaknesses.get(question.category);
        const themeRate = theme ? theme.errors / theme.attempts : 0;
        return 4 * Number(due(question)) + 2 * themeRate + Number(weakCategories.includes(question.category)) +
          (item?.attempts ? item.errors / item.attempts : 0);
      };
      const studied = mode === 'adaptive' ? pool.filter(question => ['Усвоено', 'Хорошее знание'].includes(mastery(items[question.id], answerCount, now))) : [];
      const reserve = studied.slice(0, Math.floor(size / 5));
      const reservedIds = new Set(reserve.map(question => question.id));
      pool = pool.filter(question => !reservedIds.has(question.id)).sort((a, b) => priority(b) - priority(a));
      pool.splice(Math.max(0, size - reserve.length), 0, ...reserve);
      break;
    }
  }
  if (config.exam && pool.length < size) return [];
  return pool.slice(0, size).map(question => prepareQuestion(question, random));
}

export function recordAnswer(progress, question, answer, { now = Date.now(), elapsedMs = 0, selfMiss = false, recall = false } = {}) {
  if ((!Number.isInteger(answer) || answer < 0 || answer >= question.options.length) && !selfMiss) return false;
  const item = Object.hasOwn(progress.items, question.id)
    ? progress.items[question.id]
    : (progress.items[question.id] = {});
  const dueBeforeAnswer = isDue(item, progress.answers, now);
  const correct = question.correct === answer;
  progress.answers++;
  for (const [id, scheduled] of Object.entries(progress.items)) {
    const others = scheduled.otherQuestions;
    if (id !== question.id && Number.isInteger(scheduled.dueAfter) &&
      Array.isArray(others) && others.length < 5 && !others.includes(question.id)) others.push(question.id);
  }
  item.attempts = (item.attempts ?? 0) + 1;
  item.correct = (item.correct ?? 0) + Number(correct);
  item.errors = (item.errors ?? 0) + Number(!correct);
  item.lastCorrect = correct;
  item.lastAnswer = question.options[answer] ?? null;
  item.lastAt = now;
  item.lastConfidence = null;
  item.elapsedMs = (item.elapsedMs ?? 0) + (Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0);
  item.correctDays ??= [];

  if (!correct) {
    item.lastReason = suggestedReason(question);
    const rule = progress.rules?.[ruleKey(question)];
    if (rule) rule.stage = 0;
    item.stage = 0;
    item.dueAfter = progress.answers + 5;
    item.dueAt = null;
    item.otherQuestions = [];
  } else {
    if (item.guessed) item.guessed = false;
    if (recall) {
      item.recallCorrect = (item.recallCorrect ?? 0) + 1;
    }
    const day = practiceDay.format(now);
    if (!item.correctDays.includes(day)) item.correctDays.push(day);
    if (item.stage != null) {
      if (dueBeforeAnswer) {
        const next = INTERVALS[item.stage] === 7 * DAY && now < FINAL_PREPARATION && now + 7 * DAY >= FINAL_PREPARATION
          ? undefined : INTERVALS[item.stage];
        item.dueAfter = null;
        delete item.otherQuestions;
        item.stage = next == null ? null : item.stage + 1;
        item.dueAt = now + (next ?? 14 * DAY);
      }
    } else {
      item.dueAt = now + (item.correctDays.length >= 3 ? 14 * DAY : item.correctDays.length >= 2 ? 3 * DAY : DAY);
    }
  }
  if (recall) item.recallAttempts = (item.recallAttempts ?? 0) + 1;
  return correct;
}

export function readinessMetrics(bank, progress, now = Date.now()) {
  const items = progress.items ?? {};
  const questions = bank.filter(question => question.verified);
  const percentage = (correct, total) => total ? Math.round(100 * correct / total) : null;
  const accuracy = (pool, answer = 'correct', attempts = 'attempts') => percentage(
    pool.reduce((n, q) => n + (items[q.id]?.[answer] || 0), 0),
    pool.reduce((n, q) => n + (items[q.id]?.[attempts] || 0), 0),
  );
  const ruleKeys = new Set(questions.map(ruleKey));
  const completed = [...ruleKeys].filter(key => progress.rules?.[key]?.stage === 5).length;
  const numerics = questions.filter(q => ['Числовые нормативы','Скоростные ограничения'].includes(q.category));
  const reviews = questions.filter(q => (items[q.id]?.correctDays?.length ?? 0) > 1);
  const history = (progress.history || []).filter(entry => entry.exam);
  const unseen = history.filter(entry => entry.mode === 'unseen').slice(-5);
  const metrics = {
    'Знание правил': accuracy(questions),
    'Нормативы без вариантов': accuracy(numerics, 'recallCorrect', 'recallAttempts'),
    'Анализ изображений': accuracy(questions.filter(q => q.image)),
    'Устойчивость знаний': reviews.length ? percentage(reviews.filter(q => items[q.id].lastCorrect && !isDue(items[q.id], progress.answers, now) && !items[q.id].guessed).length, reviews.length) : null,
    'Незнакомые вопросы': percentage(unseen.reduce((n,e) => n + e.score, 0), unseen.reduce((n,e) => n + e.total, 0)),
    'Стабильность экзаменов': history.length ? 20 * readiness(history) : null,
    'Слабые темы': accuracy(questions.filter(q => WEAK_CATEGORIES.includes(q.category))),
  };
  const values = Object.values(metrics).filter(value => value != null);
  const measured = values.length ? Math.round(values.reduce((a,b) => a + b, 0) / Object.keys(metrics).length) : null;
  const level = measured == null ? 'Пока нет результатов' : measured < 50 ? 'Начальная подготовка' :
    measured < 70 ? 'Недостаточная подготовка' : measured < 85 ? 'Требуется закрепление' :
      measured < 95 ? 'Хорошая подготовка' : 'Высокая готовность по результатам тренировок';
  return { metrics, measured, level, completed, totalRules: ruleKeys.size };
}

export function instructorMode(bank, progress, { now = Date.now(), missedMode } = {}) {
  if (Date.parse(practiceDay.format(now)) >= Date.parse('2026-12-14')) return 'recall';
  const items = progress.items ?? {};
  if (bank.some(q => items[q.id]?.guessed)) return 'guesses';
  if (bank.some(q => items[q.id]?.lastCorrect === false && isDue(items[q.id], progress.answers, now))) return 'mistakes';
  const recent = progress.history?.filter(e => e.exam).at(-1);
  if (recent && recent.score < EXAM.target && bank.length >= EXAM.size) return 'adaptive';
  if (missedMode && !MODES[missedMode]?.exam && selectQuestions(bank, missedMode, progress, { now }).length) return missedMode;
  if (nextMastery(bank, progress, now)) return 'mastery';
  return 'adaptive';
}

export function scoreSession(questions, answers) {
  const score = questions.filter((question, index) =>
    (Array.isArray(answers) ? answers[index] : answers[question.id]) === question.correct
  ).length;
  const total = questions.length;
  return {
    score,
    total,
    passed: total === EXAM.size && score >= EXAM.pass,
    signature: JSON.stringify(questions.map(question => question.id).sort()),
  };
}

export function readiness(history) {
  const signatures = new Set();
  for (const entry of [...history].reverse()) {
    if (!entry.exam) continue;
    if (entry.total !== EXAM.size || entry.score < EXAM.target || !entry.signature || signatures.has(entry.signature)) break;
    signatures.add(entry.signature);
    if (signatures.size === 5) break;
  }
  return signatures.size;
}

export function remainingSeconds(deadline, now = Date.now()) {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function normalizedQuestion(text) {
  return text.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function safeImage(image) {
  return typeof image === 'string' && (
    /^(?:scenes\/|diagram-)[a-z0-9_-]+\.svg$/i.test(image) ||
    (image.length <= 4_000_000 && /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+={0,2}$/i.test(image))
  );
}

function https(value) {
  if (typeof value !== 'string' || !value || value.length > 2048) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function validDate(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

export function validateImport(rows) {
  const questions = [];
  const errors = [];
  if (!Array.isArray(rows)) return { questions, errors: ['Ожидается массив вопросов.'] };
  if (rows.length > 5_000) return { questions, errors: ['В одном файле допускается до 5000 вопросов.'] };
  const ids = new Set();
  const texts = new Set();
  const validText = (value, max) => typeof value === 'string' && value.length <= max && Boolean(value.trim());
  const validId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/i.test(id) &&
    !Object.hasOwn(Object.prototype, id) && id !== 'prototype';

  rows.forEach((row, index) => {
    const report = message => errors.push(`Строка ${index + 1}. ${message}`);
    if (!row || typeof row !== 'object' || !validId(row.id) || !validText(row.text, 2000) || !validText(row.category, 120)) {
      return report('Укажите корректные ID, вопрос и категорию.');
    }
    if (!['easy', 'medium', 'hard'].includes(row.difficulty)) return report('Укажите допустимую сложность.');
    if (!Array.isArray(row.options) || row.options.length < 2 || row.options.length > 8 ||
      row.options.some(option => !validText(option, 1000)) ||
      new Set(row.options.map(option => option.trim().toLocaleLowerCase('ru'))).size !== row.options.length ||
      !Number.isInteger(row.correct) || row.correct < 0 || row.correct >= row.options.length) {
      return report('Укажите от 2 до 8 разных вариантов и индекс правильного ответа.');
    }
    if (!validText(row.explanation, 6000)) return report('Добавьте объяснение.');
    if ((row.source && !https(row.source)) || (row.ruleLink && !https(row.ruleLink)) || (row.rule && !validText(row.rule, 250))) return report('Используйте ссылки HTTPS.');
    if (row.image && !safeImage(row.image)) return report('Формат изображения или путь недопустим.');
    if (row.checked && !validDate(row.checked)) return report('Некорректная дата проверки.');
    if (row.verified === true && (!row.source || !row.rule || !row.checked)) {
      return report('Для проверенного вопроса укажите источник, ссылку на правило и дату проверки.');
    }
    const key = normalizedQuestion(row.text);
    if (!key || ids.has(row.id) || texts.has(key)) return report('Дубликат ID или текста вопроса.');
    ids.add(row.id);
    texts.add(key);
    const { id, difficulty, correct } = row;
    questions.push({
      id, text: row.text.trim(), category: row.category.trim(), difficulty,
      options: row.options.map(option => option.trim()), correct, explanation: row.explanation.trim(),
      source: row.source ?? '', rule: row.rule ?? '', ruleLink: row.ruleLink ?? '', checked: row.checked ?? '', verified: row.verified === true,
      ...(row.image ? { image: row.image } : {}),
      ...(validText(row.imageAlt, 1000) ? { imageAlt: row.imageAlt.trim() } : {}),
      ...(row.shuffle === false ? { shuffle: false } : {}),
      ...(Number.isFinite(row.timestamp) && row.timestamp >= 0 ? { timestamp: row.timestamp } : {}),
      ...(validText(row.timecode, 40) ? { timecode: row.timecode.trim() } : {}),
    });
  });
  return { questions, errors };
}
