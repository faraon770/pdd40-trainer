import { validScene } from './scene-data.js'
export const EXAM = Object.freeze({ size: 40, minutes: 40, pass: 32, target: 37 });

export const MODES = Object.freeze({
  archive: {label:'Вопросы из вашего архива',size:15},
  animated: {label:'Дорожные ситуации 3D', size:10},
  exam: { label: 'Полноценный экзамен', size: 40, exam: true },
  visual: { label: 'Экзамен с изображениями', size: 40, exam: true },
  topic: { label: 'Тренировка по темам', size: 20 },
  mistakes: { label: 'Работа над ошибками', size: 20 },
  destroy: { label: 'Уничтожение ошибок', size: 20 },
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
  return { answers: 0, items: {}, history: [], rules: {}, events: [] };
}

export function ruleKey(question) {
  const citation = String(question.rule || '').match(/(?:^|\s)п\.\s*\d+(?:-\d+)?(?:\s+подп\.\s*\d+)?/iu)?.[0]
    ?? question.rule ?? question.id;
  return normalizedQuestion(question.category + ' ' + citation).replace(/ /g, '-');
}

// Some paragraphs contain unrelated duties. A shared citation alone is too broad
// to demonstrate transfer between those questions.
const distinctSituations = new Set([
  'kz-023', 'kz-122', 'kz-123', 'kz-054', 'kz-058', 'kz-071', 'kz-072',
  'kz-089', 'practice-road-015', 'practice-road-016', 'kz-174', 'practice-road-011',
  'applied-022', 'applied-023', 'practice-road-012', 'practice-road-013',
]);

// These published cases test the same decision through different road layouts,
// even when their authors cite the appendix or assign the topic differently.
const linkedCases = [
  ['vis-stop-empty', 'kz-060', 'kz-061'],
  ['vis-yield-empty', 'kz-062'],
  ['vis-closed-rail', 'kz-016'],
  ['vis-rail-stop-line', 'kz-021'],
  ['vis-obstacle-flat', 'vis-obstacle-hill', 'kz-031', 'kz-032'],
  ['vis-right-priority', 'kz-038', 'kz-039'],
  ['vis-supp-traffic-island', 'sign-045'],
  ['vis-supp-green-pedestrian', 'kz-142'],
  ['vis-supp-yellow-parking', 'kz-066'],
];
const linkedRule = new Map(linkedCases.flatMap(ids => ids.map(id => [id, ids[0]])));

function practiceRule(question) {
  if (linkedRule.has(question.id)) return linkedRule.get(question.id);
  if (!question.rule || distinctSituations.has(question.id) || /^https?:/i.test(question.rule)) return question.id;
  return normalizedQuestion(question.category + ' ' + question.rule);
}

function practiceWithVariants(targets, pool, size, items) {
  if (size < 2 || !targets.length) return targets;
  const selected = [];
  const used = new Set();
  let remainingVariants = Math.max(1, Math.floor(size / 4));
  for (const target of targets) {
    if (selected.length === size) break;
    if (used.has(target.id)) continue;
    selected.push(target);
    used.add(target.id);
    if (selected.length === size || !remainingVariants || items[target.id]?.variantId) continue;
    const key = practiceRule(target);
    const candidates = pool.filter(q => !used.has(q.id) && practiceRule(q) === key &&
      normalizedQuestion(q.text) !== normalizedQuestion(target.text));
    const rank = q => 2 * Number(Boolean(q.image) && q.image !== target.image) + Number(!items[q.id]?.attempts);
    const variant = candidates.sort((a,b) => rank(b) - rank(a))[0];
    if (!variant) continue;
    selected.push({...variant, companionFor: target.id});
    used.add(variant.id);
    remainingVariants--;
  }
  return selected;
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
  if (['guess', 'unsure'].includes(confidence) && response === question.correct) {
    const event = progress.events?.findLast(entry => entry.id === question.id && entry.at === item.lastAt);
    if (event) event.confidence = confidence;
    for (const other of Object.values(progress.items)) {
      if (other.variantId === question.id && other.variantAt === item.lastAt) {
        delete other.variantId;
        delete other.variantAt;
      }
    }
    item.reviewDays = [];
    delete item.variantId;
    delete item.correctedAt;
    item.guessed = true;
    item.stage = 0;
    item.dueAfter = progress.answers + 5;
    item.dueAt = null;
    item.otherQuestions = [];
    const rule = progress.rules?.[ruleKey(question)];
    if (rule && Number.isInteger(trainingStage) && rule.stage === trainingStage + 1) {
      rule.stage = trainingStage;
      if (trainingStage === 4) rule.dueAt = item.lastAt + DAY;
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
    const intro = questions.find(q => q.id === item?.introId);
    const options = stage === 3 ? questions.filter(question => intro && practiceRule(question) === practiceRule(intro) &&
      question.id !== item?.introId && question.id !== item?.checkedId) : questions;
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
  if (expected === 0) {
    item.introId = question.id;
    item.practiceRule = practiceRule(question);
  }
  if (expected === 3 && item.practiceRule && item.practiceRule !== practiceRule(question)) return false;
  if (expected === 1) item.checkedId = question.id;
  if (expected === 3) item.dueAt = now + DAY;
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
  if ((item.reviewDays?.length ?? 0) >= 2 && item.variantId && (!item.errors || isCorrected(item))) return 'Усвоено';
  return (item.correctDays?.length ?? 0) >= 2 ? 'Хорошее знание' : 'Требуется повторение';
}

export function isCorrected(item) {
  return Boolean(item?.errors && Number.isFinite(item.correctedAt));
}

export function mistakeList(bank, progress, {filter = 'all', category, now = Date.now()} = {}) {
  const items = progress.items ?? {};
  const today = practiceDay.format(now);
  const score = q => {
    const item = items[q.id];
    return 4 * Number(isDue(item, progress.answers, now)) + Math.min(5, item.errors) +
      (item.errors / item.attempts) + Number(!item.lastCorrect);
  };
  const result = bank.filter(q => {
    const item = items[q.id];
    if ((!q.verified && !(/^archive-r\d{2}-q\d{2}$/.test(q.id)&&!q.reviewOnly)) || !item?.errors || (category && q.category !== category)) return false;
    if (filter === 'corrected') return isCorrected(item);
    if (filter === 'mastered') return mastery(item, progress.answers, now) === 'Усвоено';
    if (isCorrected(item)) return false;
    const lastWrong = item.lastWrongAt ?? (item.lastCorrect === false ? item.lastAt : null);
    if (filter === 'today') return Number.isFinite(lastWrong) && practiceDay.format(lastWrong) === today;
    if (filter === 'visual') return Boolean(q.image);
    if (filter === 'numeric') return ['Числовые нормативы', 'Скоростные ограничения'].includes(q.category);
    if (filter === 'new') return item.errors === 1;
    if (filter === 'repeat') return item.errors >= 2;
    if (filter === 'critical') return item.errors >= 3 && item.errors / item.attempts >= 0.5;
    return true;
  });
  const lastWrong = q => items[q.id].lastWrongAt ?? (items[q.id].lastCorrect === false ? items[q.id].lastAt : 0);
  return result.sort((a,b) => filter === 'recent' ? lastWrong(b) - lastWrong(a) : score(b) - score(a));
}

export function topicMastery(questions, progress, now = Date.now()) {
  const result = {available: 0, solved: 0, correct: 0, errors: 0, review: 0, percent: 0};
  let points = 0;
  for (const q of questions) {
    if (!q.verified || q.options?.length !== 4) continue;
    result.available++;
    const item = progress.items?.[q.id];
    if (!item?.attempts) continue;
    result.solved++;
    result.correct += item.correct ?? 0;
    result.errors += item.errors ?? 0;
    const level = mastery(item, progress.answers, now);
    if (item.stage != null || isDue(item, progress.answers, now)) result.review++;
    points += level === 'Усвоено' ? 1 : level === 'Хорошее знание' ? 0.7 :
      item.lastCorrect && !item.guessed ? 0.35 : 0;
  }
  result.percent = result.available ? Math.round(100 * points / result.available) : 0;
  const weak = result.errors > result.correct;
  const [level, color] = !result.solved ? ['Не изучено', 'gray'] : weak ? ['Слабые знания', 'red'] :
    result.review ? ['Требуется повторение', 'orange'] : result.percent >= 80 ? ['Устойчивые знания', 'green'] : ['Средние знания', 'yellow'];
  return {...result, level, color};
}

function balancedExam(pool, size, random) {
  const categories = new Map();
  for (const q of pool) {
    if (!categories.has(q.category)) categories.set(q.category, []);
    categories.get(q.category).push(q);
  }
  const selected = [];
  const groups = shuffle(categories.values(), random);
  for (let round = 0; selected.length < Math.min(size, pool.length); round++) {
    for (const group of groups) {
      if (selected.length === size) break;
      if (group[round]) selected.push(group[round]);
    }
  }
  if (!selected.some(q => q.image)) {
    const alternative = pool.find(q => q.image && selected.some(s => s.category === q.category));
    if (alternative) selected[selected.findIndex(q => q.category === alternative.category)] = alternative;
  }
  return shuffle(selected, random);
}

function adaptivePool(pool, items, size, due) {
  const rates = new Map();
  for (const q of pool) {
    const item = items[q.id];
    if (!item?.attempts) continue;
    const theme = rates.get(q.category) ?? {errors: 0, attempts: 0};
    theme.errors += item.errors ?? 0;
    theme.attempts += item.attempts;
    rates.set(q.category, theme);
  }
  const themeRate = q => {
    const theme = rates.get(q.category);
    return theme ? theme.errors / theme.attempts : 0;
  };
  const weak = [], fresh = [], review = [];
  for (const q of pool) {
    const item = items[q.id];
    if (item?.stage != null || (item?.errors && !isCorrected(item))) weak.push(q);
    else if (!item?.attempts) fresh.push(q);
    else review.push(q);
  }
  weak.sort((a,b) => Number(due(b)) - Number(due(a)) || (items[b.id]?.errors ?? 0) - (items[a.id]?.errors ?? 0));
  // Prefer a different presentation of a rule which caused an error.
  const targetRules = new Map();
  for (const q of weak) {
    const signature = practiceRule(q);
    if (!targetRules.has(signature)) targetRules.set(signature, new Set());
    targetRules.get(signature).add(q.image || '');
  }
  const variantPriority = q => {
    const images = targetRules.get(practiceRule(q));
    return !images ? 0 : q.image && !images.has(q.image) ? 2 : 1;
  };
  fresh.sort((a,b) => variantPriority(b) - variantPriority(a) || themeRate(b) - themeRate(a));
  review.sort((a,b) => Number(due(b)) - Number(due(a)) || variantPriority(b) - variantPriority(a) || themeRate(b) - themeRate(a));
  const backlog = weak.filter(q => due(q)).length;
  const weakQuota = Math.round(size * (backlog >= size ? 0.65 : 0.5));
  const reviewQuota = Math.round(size * 0.2);
  const newQuota = size - weakQuota - reviewQuota;
  const selected = [...weak.slice(0,weakQuota), ...fresh.slice(0,newQuota), ...review.slice(0,reviewQuota)];
  return [...selected, ...weak.slice(weakQuota), ...fresh.slice(newQuota), ...review.slice(reviewQuota)];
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
    const archiveItem=/^archive-r\d{2}-q\d{2}$/.test(question.id)&&!question.reviewOnly
    const available=mode==='archive'?archiveItem:question.verified===true||(archiveItem && ['mistakes','destroy','favorites'].includes(mode))
    if (available && (config.recall || question.options?.length === 4) && !verified.has(question.id)) verified.set(question.id, question);
  }
  let pool = shuffle(verified.values(), random);
  if (Array.isArray(settings.ids)) {
    const ids = new Set(settings.ids);
    pool = pool.filter(q => ids.has(q.id));
  }
  const wantedCategory = config.category ?? category;
  if (wantedCategory) pool = pool.filter(question => question.category === wantedCategory);

  switch (mode) {
    case 'exam': {
      pool = balancedExam(pool, size, random);
      break;
    }
    case 'mastery': {
      const next = nextMastery(pool, progress, now);
      return next ? [{ ...prepareQuestion(next.question, random), masteryStage: next.stage }] : [];
    }
    case 'archive':
      pool.sort((a,b)=>(items[a.id]?.attempts||0)-(items[b.id]?.attempts||0));
      break;
    case 'animated':
      pool = pool.filter(q=>q.scene).sort((a,b)=>(items[a.id]?.attempts||0)-(items[b.id]?.attempts||0));
      break;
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
    case 'destroy':
      pool = practiceWithVariants(mistakeList(pool, progress, settings), pool, size, items);
      break;
    case 'mistakes':
      pool = mistakeList(pool, progress, settings);
      break;
    case 'difficult':
      pool = pool.filter(question => question.difficulty === 'hard');
      break;
    case 'favorites':
      pool = pool.filter(question => items[question.id]?.favorite);
      break;
    case 'review': {
      const targets = pool.filter(q => items[q.id]?.attempts)
        .sort((a,b) => Number(due(b)) - Number(due(a)) || Number(!items[b.id].variantId) - Number(!items[a.id].variantId));
      pool = practiceWithVariants(targets, pool, size, items);
      break;
    }
    case 'recall': {
      if (settings.daily) {
        const priority = question => 4 * Number(due(question)) +
          2 * Number(items[question.id]?.lastCorrect === false) + Number(question.category === 'Числовые нормативы');
        pool.sort((a, b) => priority(b) - priority(a));
      }
      break;
    }
    case 'adaptive':
      pool = adaptivePool(pool, items, size, due);
      break;
    case 'weakExam': {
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
      pool.sort((a, b) => priority(b) - priority(a));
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
  const duration = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  (progress.events ??= []).push({id: question.id, at: now, correct, category: question.category, visual: Boolean(question.image), elapsedMs: duration});
  item.practiceRule = practiceRule(question);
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
  item.elapsedMs = (item.elapsedMs ?? 0) + duration;
  item.correctDays ??= [];

  if (!correct) {
    item.lastWrongAt = now;
    item.lastWrongAnswer = item.lastAnswer;
    item.reviewDays = [];
    delete item.correctedAt;
    delete item.variantId;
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
    const reviewDays = item.reviewDays ??= [];
    if (!recall && !reviewDays.includes(day)) reviewDays.push(day);
    for (const [id, related] of Object.entries(progress.items)) {
      if (!recall && id !== question.id && related.practiceRule === item.practiceRule && related.attempts) {
        related.variantId = question.id;
        related.variantAt = now;
      }
    }
    if (item.stage != null) {
      if (dueBeforeAnswer && !recall) {
        const next = INTERVALS[item.stage];
        if (next == null && item.errors) item.correctedAt = now;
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
    /^scenes\/[a-z0-9_-]+\.(?:svg|webp)$/i.test(image) || /^diagram-[a-z0-9_-]+\.svg$/i.test(image) ||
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

export function validateImport(rows, { allowLegacy = false } = {}) {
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
    if (!allowLegacy && row.verified === true && row.options.length !== 4) return report('Для теста нужны ровно четыре разных варианта ответа.');
    if (!validText(row.explanation, 6000)) return report('Добавьте объяснение.');
    if ((row.source && !https(row.source)) || (row.ruleLink && !https(row.ruleLink)) || (row.rule && !validText(row.rule, 250))) return report('Используйте ссылки HTTPS.');
    if (row.scene && !validScene(row.scene)) return report('Некорректная дорожная сцена.');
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
      ...(row.reviewOnly === true ? {reviewOnly:true} : {}),
      ...(row.scene ? {scene:row.scene} : {}),
      ...(row.image ? { image: row.image } : {}),
      ...(validText(row.imageAlt, 1000) ? { imageAlt: row.imageAlt.trim() } : {}),
      ...(row.shuffle === false ? { shuffle: false } : {}),
      ...(Number.isFinite(row.timestamp) && row.timestamp >= 0 ? { timestamp: row.timestamp } : {}),
      ...(validText(row.timecode, 40) ? { timecode: row.timecode.trim() } : {}),
    });
  });
  return { questions, errors };
}
