import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { loadDailyQuiz, validateQuiz } from './daily-quiz.mjs';

const seed = JSON.parse(await readFile(new URL('./quiz-seed.json', import.meta.url), 'utf8'));
const original = seed['learning-chinese'];

test('seed has valid aligned translations and answer indexes', () => {
  assert.equal(validateQuiz(original), true);
  const invalid = structuredClone(original);
  invalid.simplified.questions[0].a = 999;
  assert.equal(validateQuiz(invalid), false);
  invalid.simplified.questions[0].a = 0;
  assert.equal(validateQuiz(invalid), false);
});

test('new quiz bank contains the requested formats with ten valid questions each', () => {
  const ids = Object.keys(seed);
  assert.equal(ids.filter(id => id.startsWith('reading-')).length, 7);
  assert.equal(ids.filter(id => id.startsWith('main-')).length, 6);
  assert.equal(ids.filter(id => id.startsWith('blank-')).length, 7);
  assert.equal(ids.filter(id => id.startsWith('tf-')).length, 2);
  for (const [id, quiz] of Object.entries(seed)) {
    assert.ok(validateQuiz(quiz), id);
    for (const lang of ['traditional', 'simplified']) {
      assert.equal(quiz[lang].questions.length, 10, id);
      assert.equal(new Set(quiz[lang].questions.map(question => question.q)).size, 10, id);
      for (const question of quiz[lang].questions) {
        assert.equal(question.choices.length, id.startsWith('tf-') ? 3 : 4, id);
        assert.equal(new Set(question.choices).size, question.choices.length, id);
        assert.doesNotMatch(question.q, /回答了下面哪個問題|回答了下面哪个问题/, id);
      }
    }
  }
  assert.deepEqual(new Set(ids.filter(id => id.startsWith('tf-'))
    .flatMap(id => seed[id].simplified.questions.map(question => question.a))), new Set([0, 1, 2]));
});

test('daily questions are selected and ordered consistently across visitors and languages', async () => {
  const storedQuiz = structuredClone(original);
  const storage = {
    readSelection: async () => 'original',
    readQuizzes: async () => ({}),
    readQuiz: async () => storedQuiz,
    claimSelection: async () => null
  };

  const first = (await loadDailyQuiz('2026-11-15', storage)).quiz;
  const again = (await loadDailyQuiz('2026-11-15', storage)).quiz;
  const nextDay = (await loadDailyQuiz('2026-11-16', storage)).quiz;
  const indexes = first.traditional.questions.map(question =>
    storedQuiz.traditional.questions.indexOf(question));
  assert.equal(indexes.length, 5);
  assert.equal(new Set(indexes).size, 5);
  assert.deepEqual(first, again);
  assert.deepEqual(first.simplified.questions, indexes.map(index => storedQuiz.simplified.questions[index]));
  assert.notDeepEqual(first.traditional.questions, nextDay.traditional.questions);
  const seen = new Set(indexes);
  for (let day = 1; day <= 30; day++) {
    const date = `2026-11-${String(day).padStart(2, '0')}`;
    const quiz = (await loadDailyQuiz(date, storage)).quiz;
    for (const question of quiz.traditional.questions) {
      seen.add(storedQuiz.traditional.questions.indexOf(question));
    }
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(storedQuiz.traditional.questions.length, 10);
  assert.deepEqual(storedQuiz, original);
});

test('quizzes with fewer than five questions retain all questions', async () => {
  const shortQuiz = structuredClone(original);
  for (const language of ['traditional', 'simplified']) {
    shortQuiz[language].questions = shortQuiz[language].questions.slice(0, 3);
  }
  const result = await loadDailyQuiz('2026-11-15', {
    readSelection: async () => 'short',
    readQuiz: async () => shortQuiz
  });
  assert.equal(result.quiz.traditional.questions.length, 3);
  assert.equal(new Set(result.quiz.traditional.questions).size, 3);
  assert.equal(validateQuiz(result.quiz), true);
});

test('first visitor selects a valid quiz and later visitors reuse it', async () => {
  const bank = { a: original, b: original, invalid: {} };
  let selected = null;
  let calls = 0;
  const storage = {
    readSelection: async () => selected,
    readQuizzes: async () => { calls++; return bank; },
    readQuiz: async id => bank[id],
    claimSelection: async (_date, candidate) => { selected = selected || candidate; return selected; },
    random: () => 0.9
  };
  assert.equal((await loadDailyQuiz('2026-11-15', storage)).id, 'b');
  storage.random = () => 0;
  assert.equal((await loadDailyQuiz('2026-11-15', storage)).id, 'b');
  assert.equal(calls, 1);
});

test('concurrent visitors use the winning transaction value', async () => {
  const bank = { a: original, b: original };
  let selected = null;
  const storage = random => ({
    readSelection: async () => null,
    readQuizzes: async () => bank,
    readQuiz: async id => bank[id],
    claimSelection: async (_date, candidate) => { selected = selected || candidate; return selected; },
    random
  });
  const results = await Promise.all([
    loadDailyQuiz('2026-11-15', storage(() => 0)),
    loadDailyQuiz('2026-11-15', storage(() => 0.99))
  ]);
  assert.deepEqual(results.map(result => result.id), ['a', 'a']);
});

test('missing or malformed quizzes and storage failures are reported', async () => {
  const storage = {
    readSelection: async () => null,
    readQuizzes: async () => ({ invalid: {} }),
    readQuiz: async () => null,
    claimSelection: async () => null
  };
  await assert.rejects(loadDailyQuiz('2026-11-15', storage), /No valid quizzes/);
  storage.readSelection = async () => 'missing';
  await assert.rejects(loadDailyQuiz('2026-11-15', storage), /missing or invalid/);
  storage.readSelection = async () => { throw new Error('permission denied'); };
  await assert.rejects(loadDailyQuiz('2026-11-15', storage), /permission denied/);
});
