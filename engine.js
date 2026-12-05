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
});

export const WEAK_CATEGORIES = Object.freeze([
  'Скоростные ограничения', 'Числовые нормативы', 'Железнодорожные переезды',
  'Перекрёстки', 'Приоритет движения', 'Трамваи', 'Технические неисправности',
  'Первая помощь', 'Дорожные знаки', 'Регулировщик',
]);

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const INTERVALS = [30 * MINUTE, DAY, 3 * DAY, 7 * DAY];
const practiceDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Qyzylorda', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function newProgress() {
  return { answers: 0, items: {}, history: [] };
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
    (Number.isInteger(item.dueAfter) && answerCount >= item.dueAfter) ||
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
      const studied = pool.filter(question => ['Усвоено', 'Хорошее знание'].includes(mastery(items[question.id], answerCount, now)));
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

export function recordAnswer(progress, question, answer, { now = Date.now(), elapsedMs = 0, selfMiss = false } = {}) {
  if ((!Number.isInteger(answer) || answer < 0 || answer >= question.options.length) && !selfMiss) return false;
  const item = Object.hasOwn(progress.items, question.id)
    ? progress.items[question.id]
    : (progress.items[question.id] = {});
  const dueBeforeAnswer = isDue(item, progress.answers, now);
  const correct = question.correct === answer;
  progress.answers++;
  item.attempts = (item.attempts ?? 0) + 1;
  item.correct = (item.correct ?? 0) + Number(correct);
  item.errors = (item.errors ?? 0) + Number(!correct);
  item.lastCorrect = correct;
  item.lastAnswer = question.options[answer] ?? null;
  item.lastAt = now;
  item.elapsedMs = (item.elapsedMs ?? 0) + (Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0);
  item.correctDays ??= [];

  if (!correct) {
    item.stage = 0;
    item.dueAfter = progress.answers + 5;
    item.dueAt = null;
  } else {
    const day = practiceDay.format(now);
    if (!item.correctDays.includes(day)) item.correctDays.push(day);
    if (item.stage != null) {
      if (dueBeforeAnswer) {
        const next = INTERVALS[item.stage];
        item.dueAfter = null;
        item.stage = next == null ? null : item.stage + 1;
        item.dueAt = now + (next ?? 14 * DAY);
      }
    } else {
      item.dueAt = now + (item.correctDays.length >= 3 ? 14 * DAY : item.correctDays.length >= 2 ? 3 * DAY : DAY);
    }
  }
  return correct;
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
    /^diagram-[a-z0-9_-]+\.svg$/i.test(image) ||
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
