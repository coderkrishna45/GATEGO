function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round1(value) {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function isBlank(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string' && value.trim() === '') return true;
  if (Array.isArray(value) && value.length === 0) return true;
  return false;
}

function asKeyList(value) {
  const list = Array.isArray(value) ? value : [value];
  return [...new Set(list.map((item) => String(item).trim()).filter(Boolean))].sort();
}

function accuracy(correct, attempted) {
  return attempted ? round1((100 * correct) / attempted) : null;
}

function validateResponse(question, value) {
  if (isBlank(value)) return true;
  if (question.question_type === 'NAT') {
    return (
      ['number', 'string'].includes(typeof value) &&
      /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(value).trim()) &&
      Number.isFinite(Number(value))
    );
  }
  const keys = new Set(question.options.map((o) => o.key));
  return question.question_type === 'MCQ'
    ? keys.has(value)
    : Array.isArray(value) && new Set(value).size === value.length && value.every((key) => keys.has(key));
}

function judge(question, selected) {
  if (isBlank(selected)) {
    return { attempted: false, isCorrect: false, normalized: null };
  }

  // Each alternative is a complete key. Never combine distinct ranges or option sets.
  if (question.correct_ans?.alternatives) {
    const results = question.correct_ans.alternatives.map((correct_ans) =>
      judge({ question_type: question.question_type, correct_ans }, selected)
    );
    return results.find((result) => result.isCorrect) || results[0];
  }

  if (question.question_type === 'MCQ') {
    const correct = Array.isArray(question.correct_ans) ? question.correct_ans[0] : question.correct_ans;
    const normalized = Array.isArray(selected) ? selected.join(',') : String(selected).trim();
    return {
      attempted: normalized !== '',
      isCorrect: normalized !== '' && normalized === String(correct).trim(),
      normalized: normalized || null,
    };
  }

  if (question.question_type === 'MSQ') {
    const given = asKeyList(selected);
    if (given.length === 0) {
      return { attempted: false, isCorrect: false, normalized: null };
    }
    const correct = asKeyList(question.correct_ans);
    const isCorrect =
      given.length === correct.length && given.every((value, index) => value === correct[index]);
    return { attempted: true, isCorrect, normalized: given };
  }

  const correctRaw = Array.isArray(question.correct_ans) ? question.correct_ans[0] : question.correct_ans;
  const raw = Array.isArray(selected) ? selected[0] : selected;
  const normalizedText = typeof raw === 'number' ? String(raw) : String(raw).trim();
  const givenNumber = Number(normalizedText);
  const correctNumber = Number(correctRaw);
  let isCorrect = false;
  if (normalizedText && Number.isFinite(givenNumber)) {
    if (correctRaw && typeof correctRaw === 'object') {
      isCorrect = givenNumber >= correctRaw.min && givenNumber <= correctRaw.max;
    } else {
      isCorrect = Number.isFinite(correctNumber) && Math.abs(givenNumber - correctNumber) < 1e-6;
    }
  }

  return {
    attempted: true,
    isCorrect,
    normalized: Number.isFinite(givenNumber) ? givenNumber : normalizedText,
  };
}

function gradeAnswer(question, selected) {
  if (question.awardAll)
    return { attempted: false, isCorrect: false, normalized: null, marksAwarded: question.marks };
  const judged = judge(question, selected);
  let marksAwarded = 0;
  if (judged.attempted && judged.isCorrect) marksAwarded = Number(question.marks);
  if (judged.attempted && !judged.isCorrect && question.question_type === 'MCQ')
    marksAwarded = -Number(question.negative_marking || 0);
  return { ...judged, marksAwarded };
}

function scoreAttempt(attempt) {
  const previous = new Map((attempt.answers || []).map((answer) => [String(answer.questionId), answer]));

  let obtained = 0;
  let maximum = 0;
  let correct = 0;
  let wrong = 0;
  let unattempted = 0;
  const topics = new Map();
  const nextAnswers = [];

  for (const question of attempt.questions) {
    maximum += Number(question.marks);
    const existing = previous.get(String(question.questionId));
    const judged = gradeAnswer(question, existing?.selected);
    const { marksAwarded } = judged;
    obtained += marksAwarded;

    nextAnswers.push({
      questionId: question.questionId,
      selected: judged.normalized,
      markedForReview: Boolean(existing?.markedForReview),
      visited: Boolean(existing?.visited || judged.attempted),
      awardAll: Boolean(question.awardAll),
      attempted: judged.attempted,
      isCorrect: judged.attempted ? judged.isCorrect : false,
      marksAwarded: round2(marksAwarded),
      timeTakenSeconds: existing?.timeTakenSeconds || 0,
    });

    if (question.awardAll) continue;
    if (!judged.attempted) unattempted += 1;
    else if (judged.isCorrect) correct += 1;
    else wrong += 1;

    const topicName = question.taxonomy?.topic || 'General';
    const key = [question.taxonomy?.subject || '', question.taxonomy?.chapter || '', topicName].join('::');
    const bucket = topics.get(key) || {
      subject: question.taxonomy?.subject || '',
      chapter: question.taxonomy?.chapter || '',
      topic: topicName,
      total: 0,
      correct: 0,
      wrong: 0,
      unattempted: 0,
      obtained: 0,
      maximum: 0,
    };
    bucket.total += 1;
    bucket.maximum += Number(question.marks);
    bucket.obtained += marksAwarded;
    if (!judged.attempted) bucket.unattempted += 1;
    else if (judged.isCorrect) bucket.correct += 1;
    else bucket.wrong += 1;
    topics.set(key, bucket);
  }

  const topicStats = [...topics.values()]
    .map((bucket) => ({
      ...bucket,
      obtained: round2(bucket.obtained),
      accuracy: accuracy(bucket.correct, bucket.correct + bucket.wrong),
    }))
    .sort((a, b) => a.accuracy - b.accuracy || a.topic.localeCompare(b.topic));

  attempt.answers = nextAnswers;

  return {
    score: {
      obtained: round2(obtained),
      maximum: round2(maximum),
      accuracy: accuracy(correct, correct + wrong),
    },
    counts: {
      correct,
      wrong,
      unattempted,
      total: attempt.questions.length,
    },
    topics: topicStats,
  };
}

module.exports = { accuracy, validateResponse, isBlank, judge, gradeAnswer, scoreAttempt, round2 };
