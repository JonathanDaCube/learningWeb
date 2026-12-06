const MAX_QUESTIONS_PER_QUIZ = 5;

function validTranslation(translation) {
  return translation && typeof translation.title === 'string' &&
    typeof translation.passage === 'string' &&
    Array.isArray(translation.questions) && translation.questions.length > 0 &&
    translation.questions.every(question =>
      question && typeof question.q === 'string' && Array.isArray(question.choices) &&
      question.choices.length > 0 && question.choices.every(choice => typeof choice === 'string') &&
      Number.isInteger(question.a) && question.a >= 0 && question.a < question.choices.length
    );
}

export function validateQuiz(quiz) {
  if (!quiz || !validTranslation(quiz.traditional) || !validTranslation(quiz.simplified)) return false;
  const traditional = quiz.traditional.questions;
  const simplified = quiz.simplified.questions;
  return traditional.length === simplified.length && traditional.every((question, index) =>
    question.choices.length === simplified[index].choices.length && question.a === simplified[index].a
  );
}

function questionIndexes(date, id, count) {
  // Seed the shuffle from the shared daily selection so every visitor sees the same order.
  let state = 2166136261;
  for (const char of JSON.stringify([date, id])) {
    state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  }
  const indexes = Array.from({ length: count }, (_, index) => index);
  for (let i = indexes.length - 1; i > 0; i--) {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    const random = ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    const j = Math.floor(random * (i + 1));
    [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
  }
  return indexes.slice(0, MAX_QUESTIONS_PER_QUIZ);
}

export async function loadDailyQuiz(date, { readSelection, readQuizzes, readQuiz, claimSelection, random = Math.random }) {
  let id = await readSelection(date);
  if (id === null) {
    const quizzes = await readQuizzes();
    const ids = Object.keys(quizzes || {}).filter(key => validateQuiz(quizzes[key])).sort();
    if (!ids.length) throw new Error('No valid quizzes are available');
    const candidate = ids[Math.floor(random() * ids.length)];
    id = await claimSelection(date, candidate);
  }
  if (typeof id !== 'string' || !id) throw new Error('Invalid daily quiz selection');
  const quiz = await readQuiz(id);
  if (!validateQuiz(quiz)) throw new Error('Selected quiz is missing or invalid');
  const indexes = questionIndexes(date, id, quiz.traditional.questions.length);
  const shortenedQuiz = Object.fromEntries(['traditional', 'simplified'].map(language => [
    language,
    {
      ...quiz[language],
      questions: indexes.map(index => quiz[language].questions[index])
    }
  ]));
  return { id, quiz: { ...quiz, ...shortenedQuiz } };
}
