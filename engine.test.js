import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXAM, advanceMastery, isDue, mastery, newProgress, nextMastery, prepareQuestion, readiness, recordAnswer,
  recordFeedback, remainingSeconds, ruleKey, isCorrected, mistakeList, topicMastery, scoreSession, selectQuestions, validateImport,
} from './engine.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const epoch = Date.UTC(2026, 11, 5, 7);

function makeQuestion(index = 0, fields = {}) {
  return {
    id: `q-${index}`, text: `Вопрос ${index}?`, category: 'Разметка',
    difficulty: 'easy', options: ['Да', 'Нет', 'Иногда', 'При условии'], correct: 0,
    explanation: 'Детальное объяснение.', source: 'https://adilet.zan.kz/rus/docs/V2300033003',
    rule: 'ПДД РК, п. 10', checked: '2026-12-05',
    verified: true, ...fields,
  };
}

test('answer shuffle preserves the correct answer and the original options', () => {
  const question = makeQuestion();
  const shuffled = prepareQuestion(question, () => 0);
  assert.equal(shuffled.options[shuffled.correct], 'Да');
  assert.notEqual(shuffled.correct, 0);
  assert.equal(question.correct, 0);
  assert.deepEqual(prepareQuestion({ ...question, shuffle: false }).options, ['Да', 'Нет', 'Иногда', 'При условии']);
});

test('exam selection contains 40 distinct verified questions and excludes drafts', () => {
  const bank = Array.from({ length: 48 }, (_, index) => makeQuestion(index, { verified: index !== 47 }));
  const selected = selectQuestions(bank, 'exam');
  assert.equal(selected.length, EXAM.size);
  assert.equal(new Set(selected.map(question => question.id)).size, EXAM.size);
  assert.ok(selected.every(question => question.verified));
  assert.notDeepEqual(
    selectQuestions(bank, 'exam', {}, { random: () => 0 }).map(question => question.id),
    selectQuestions(bank, 'exam', {}, { random: () => 0.999 }).map(question => question.id),
  );
  assert.deepEqual(selectQuestions(bank.slice(0, 39), 'exam'), []);
});

test('visual and unseen exam variants respect their pools', () => {
  const bank = Array.from({ length: 42 }, (_, index) => makeQuestion(index));
  assert.deepEqual(selectQuestions(bank, 'visual'), []);
  bank[0].image = 'scenes/intersection.svg';
  assert.ok(selectQuestions(bank, 'visual').some(question => question.id === bank[0].id));
  const progress = newProgress();
  recordAnswer(progress, bank[0], 0);
  const selected = selectQuestions(bank, 'unseen', progress);
  assert.equal(selected.length, 40);
  assert.ok(!selected.some(question => question.id === bank[0].id));
});

test('exam scoring counts unanswered items and uses pass threshold', () => {
  const questions = Array.from({ length: 40 }, (_, index) => makeQuestion(index));
  const answers = Object.fromEntries(questions.slice(0, 32).map(question => [question.id, question.correct]));
  assert.deepEqual(scoreSession(questions, answers), {
    score: 32, total: 40, passed: true, signature: scoreSession([...questions].reverse(), answers).signature,
  });
  delete answers['q-0'];
  assert.equal(scoreSession(questions, answers).passed, false);
  assert.equal(scoreSession(questions.slice(0, 10), answers).passed, false);
});

test('a deadline survives refresh and never counts past zero', () => {
  assert.equal(remainingSeconds(epoch + 40 * MINUTE, epoch), 2400);
  assert.equal(remainingSeconds(epoch + 40 * MINUTE, epoch + 39 * MINUTE), 60);
  assert.equal(remainingSeconds(epoch, epoch + 1), 0);
});

test('readiness counts at most five different consecutive qualifying exams', () => {
  const history = Array.from({ length: 6 }, (_, index) => ({
    exam: true, total: 40, score: 37, signature: String(index),
  }));
  assert.equal(readiness(history), 5);
  assert.equal(readiness([...history, { exam: false, total: 10, score: 0 }]), 5);
  assert.equal(readiness([...history, { exam: true, total: 40, score: 36, signature: 'poor' }]), 0);
  assert.equal(readiness([...history, history[5]]), 1);
});

test('errors schedule a repeat after five answers, then 30 minutes, 3 hours and 1, 3 and 7 days', () => {
  const progress = newProgress();
  const question = makeQuestion();
  const beforePreparation = epoch - 20 * DAY;
  recordAnswer(progress, question, 1, { now: beforePreparation });
  const item = progress.items[question.id];
  assert.equal(item.dueAfter, 6);
  assert.equal(isDue(item, 5, epoch), false);
  for (const index of [1, 1, 2, 3, 4]) {
    recordAnswer(progress, makeQuestion(index), 0, { now: beforePreparation });
  }
  assert.equal(isDue(item, progress.answers, beforePreparation), false);
  recordAnswer(progress, makeQuestion(5), 0, { now: beforePreparation });
  assert.equal(isDue(item, progress.answers, epoch), true);
  let now = beforePreparation;
  for (const interval of [30 * MINUTE, 180 * MINUTE, DAY, 3 * DAY, 7 * DAY]) {
    assert.equal(recordAnswer(progress, question, 0, { now }), true);
    assert.equal(item.dueAt, now + interval);
    assert.equal(isDue(item, progress.answers, now), false);
    now += interval;
  }
  recordAnswer(progress, question, 1, { now });
  assert.equal(item.dueAfter, progress.answers + 5);
  assert.equal(item.dueAt, null);
});

test('mastery requires five stages, a different case and an elapsed retention interval', () => {
  const progress = newProgress();
  const question = makeQuestion(11);
  const variant = makeQuestion(12);
  const bank = [question, variant];
  assert.equal(nextMastery(bank, progress, epoch).stage, 0);
  for (const stage of [0, 1, 2]) {
    assert.ok(advanceMastery(progress, question, stage, { now: epoch }));
  }
  assert.equal(nextMastery(bank, progress, epoch).question.id, variant.id);
  assert.equal(advanceMastery(progress, question, 3, { now: epoch }), false);
  assert.ok(advanceMastery(progress, variant, 3, { now: epoch }));
  assert.equal(nextMastery(bank, progress, epoch), undefined);
  assert.equal(advanceMastery(progress, question, 4, { now: epoch }), false);
  assert.ok(advanceMastery(progress, question, 4, { now: epoch + DAY }));
  assert.equal(progress.rules[ruleKey(question)].stage, 5);
  recordAnswer(progress, question, 1, { now: epoch + DAY });
  assert.equal(progress.rules[ruleKey(question)].stage, 0);
});

test('correct guesses remain correct in statistics but go back to practice', () => {
  const progress = newProgress();
  const question = makeQuestion();
  advanceMastery(progress, question, 0, { now: epoch });
  recordAnswer(progress, question, 0, { now: epoch });
  advanceMastery(progress, question, 1, { now: epoch });
  recordFeedback(progress, question, 0, 'guess', null, 1);
  assert.equal(progress.rules[ruleKey(question)].stage, 1);
  assert.equal(progress.items[question.id].correct, 1);
  assert.equal(progress.items[question.id].dueAfter, 6);
  assert.deepEqual(selectQuestions([question], 'guesses', progress).map(q => q.id), [question.id]);
  recordAnswer(progress, question, 1);
  recordFeedback(progress, question, 1, 'unsure', 'wording');
  assert.equal(progress.items[question.id].lastReason, 'wording');
});

test('answer history remains serializable and single-day answers do not imply mastery', () => {
  const progress = newProgress();
  const question = makeQuestion();
  for (let count = 0; count < 4; count++) {
    recordAnswer(progress, question, 0, { now: epoch, elapsedMs: 1000 });
  }
  const copy = JSON.parse(JSON.stringify(progress));
  const item = copy.items[question.id];
  assert.equal(item.correctDays.length, 1);
  assert.equal(item.elapsedMs, 4000);
  assert.equal(mastery(item, copy.answers, epoch), 'Требуется повторение');
  recordAnswer(copy, question, 0, { now: epoch + DAY });
  recordAnswer(copy, question, 0, { now: epoch + 4 * DAY });
  assert.equal(mastery(item, copy.answers, epoch + 4 * DAY), 'Хорошее знание');
  recordAnswer(copy, makeQuestion(2), 0, { now: epoch + 4 * DAY });
  assert.equal(mastery(item, copy.answers, epoch + 4 * DAY), 'Усвоено');
});

test('adaptive training prioritizes due mistakes and retains learned topics', () => {
  const progress = newProgress();
  const bank = Array.from({ length: 8 }, (_, index) => makeQuestion(index));
  recordAnswer(progress, bank[0], 1, { now: epoch });
  for (const now of [epoch, epoch + DAY, epoch + 2 * DAY]) {
    recordAnswer(progress, bank[1], 0, { now });
  }
  progress.answers += 2;
  const settings = { size: 5, now: epoch + 2 * DAY, random: () => 0 };
  assert.equal(selectQuestions(bank, 'adaptive', progress, settings)[0].id, bank[0].id);
  assert.ok(selectQuestions(bank, 'adaptive', progress, settings).some(row => row.id === bank[1].id));
  assert.deepEqual(selectQuestions(bank, 'mistakes', progress).map(row => row.id), [bank[0].id]);
});

test('imports enforce unique content, valid referenced answers and safe sources/images', () => {
  const rows = [
    makeQuestion(0, { image: 'scenes/regulator-1.svg' }),
    makeQuestion(1, { text: 'ВОПРОС 0!' }),
    makeQuestion(2, { checked: '2026-02-30' }),
    makeQuestion(3, { correct: 4 }),
    makeQuestion(4, { source: 'javascript:alert(1)' }),
    makeQuestion(5, { image: 'scenes/../x.svg' }),
    makeQuestion(6, { id: '__proto__' }),
    makeQuestion(7, { checked: '' }),
    makeQuestion(8, { verified: false, source: '', rule: '', checked: '' }),
    makeQuestion(9, { image: 'data:image/svg+xml;base64,abc' }),
  ];
  const { questions, errors } = validateImport(rows);
  assert.deepEqual(questions.map(question => question.id), ['q-0', 'q-8']);
  assert.equal(errors.length, 8);
  assert.equal(validateImport({}).errors.length, 1);
});

test('balanced exam covers every represented category and includes a road diagram', () => {
  const bank = Array.from({length: 80}, (_, n) => makeQuestion(n, {category: String(Math.min(8, n % 10)), image: n === 79 ? 'scenes/x.webp' : ''}));
  const exam = selectQuestions(bank, 'exam', {}, {random: () => 0.62});
  const counts = Map.groupBy(exam, q => q.category);
  assert.equal(counts.size, 9);
  assert.ok([...counts.values()].every(list => [4,5].includes(list.length)));
  assert.ok(exam.some(q => q.image));
});

test('adaptive allocation assigns half to weaknesses, 30% to unseen and 20% to revision', () => {
  const progress = newProgress();
  const bank = Array.from({length: 35}, (_, n) => makeQuestion(n));
  for (const q of bank.slice(0,10)) recordAnswer(progress,q,1,{now:epoch});
  for (const q of bank.slice(10,20)) recordAnswer(progress,q,0,{now:epoch});
  const result = selectQuestions(bank, 'adaptive', progress, {size: 20, now:epoch});
  assert.equal(result.filter(q => progress.items[q.id]?.errors).length,10);
  assert.equal(result.filter(q => !progress.items[q.id]).length,6);
  assert.equal(result.filter(q => progress.items[q.id]?.lastCorrect).length,4);
});

test('journal filters, stored wrong choice, new practice events and full correction persist', () => {
  const q = makeQuestion(0,{image:'scenes/x.webp'}), p = newProgress();
  recordAnswer(p,q,1,{now:epoch,elapsedMs:2500});
  assert.equal(p.items[q.id].lastWrongAnswer,q.options[1]);
  assert.equal(p.items[q.id].lastWrongAt,epoch);
  assert.deepEqual(p.events[0],{id:q.id,at:epoch,correct:false,elapsedMs:2500,visual:true,category:q.category});
  assert.equal(mistakeList([q],p,{filter:'today',now:epoch}).length,1);
  assert.equal(mistakeList([q],p,{filter:'today',now:epoch+DAY}).length,0);
  assert.equal(mistakeList([q],p,{filter:'visual',now:epoch}).length,1);
  for (let n=1;n<=5;n++) recordAnswer(p,makeQuestion(n),0,{now:epoch});
  let at=epoch;
  for(const delta of [30*MINUTE,180*MINUTE,DAY,3*DAY,7*DAY]) {
    recordAnswer(p,q,0,{now:at});
    at+=delta;
    assert.equal(p.items[q.id].dueAt,at);
    assert.equal(isCorrected(p.items[q.id]),false);
  }
  recordAnswer(p,q,0,{now:at});
  assert.equal(mistakeList([q],p,{filter:'corrected',now:at}).length,1);
  assert.equal(selectQuestions([q],'destroy',p).length,0);
  assert.equal(topicMastery([q],p,at).percent,100);
  recordFeedback(p,q,0,'unsure');
  assert.equal(isCorrected(p.items[q.id]),false);
  assert.equal(p.items[q.id].stage,0);
  assert.equal(p.events.at(-1).confidence,'unsure');
  assert.equal(topicMastery([q],p,at).color,'orange');
});

test('legacy backup with three options survives but does not enter a new test', () => {
  const q=makeQuestion(5,{options:['A','B','C']});
  assert.equal(validateImport([q],{allowLegacy:true}).questions.length,1);
  assert.equal(validateImport([q]).questions.length,0);
  assert.equal(selectQuestions([q],'quick').length,0);
  assert.equal(selectQuestions([q],'recall').length,1);
});

test('destruction and ordinary review offer a second applicable scenario within the limit', () => {
  const q = makeQuestion(1,{image:'scenes/one.svg'});
  const sameImage = makeQuestion(2,{image:q.image});
  const transfer = makeQuestion(3,{image:'scenes/two.svg'});
  const unrelated = makeQuestion(4,{rule:'ПДД РК, п. 11'});
  const bank = [q,sameImage,transfer,unrelated];
  const progress = newProgress();
  recordAnswer(progress,q,1,{now:epoch});
  for(const mode of ['destroy','review']) {
    const selected=selectQuestions(bank,mode,progress,{size:2,now:epoch});
    assert.deepEqual(selected.map(q=>q.id),[q.id,transfer.id]);
    assert.equal(selected[1].companionFor,q.id);
    assert.equal(selectQuestions(bank,mode,progress,{size:1})[0].id,q.id);
  }
  recordAnswer(progress,transfer,0,{now:epoch,recall:true});
  assert.equal(progress.items[q.id].variantId,undefined);
  recordAnswer(progress,transfer,0,{now:epoch+DAY});
  assert.equal(progress.items[q.id].variantId,transfer.id);
  recordFeedback(progress,transfer,0,'unsure');
  assert.equal(progress.items[q.id].variantId,undefined);
  assert.equal(selectQuestions([q,unrelated],'destroy',progress,{size:2}).length,1);
});
