const { z } = require('zod');

const singleAnswer = z.union([
  z.string().trim().min(1).max(80),
  z.number().finite(),
  z.array(z.string().trim().min(1).max(20)).min(1).max(10),
  z.object({
    min: z.number().finite(),
    max: z.number().finite(),
  }),
]);

const correctAnswerSchema = z.union([
  singleAnswer,
  z.object({ alternatives: z.array(singleAnswer).min(2).max(10) }),
]);

function defaultNegativeMarking(questionType, marks) {
  if (questionType !== 'MCQ') return 0;
  return [1, 2].includes(Number(marks)) ? Number(marks) / 3 : 0;
}

function fail(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function cleanOptions(options) {
  return (options || [])
    .map((option) => ({
      key: String(option.key || '').trim().toUpperCase(),
      text: String(option.text || '').trim(),
      ...(option.image_url ? { image_url: String(option.image_url) } : {}),
    }))
    .filter((option) => option.key);
}

function normalizeAnswer(questionType, options, correct) {
  if (correct?.alternatives) {
    return { alternatives: correct.alternatives.map((answer) => normalizeAnswer(questionType, options, answer)) };
  }
  const keys = new Set(options.map((option) => option.key));

  if (questionType === 'MCQ') {
    if (Array.isArray(correct) && correct.length !== 1) throw fail('Choose exactly one MCQ answer');
    const value = Array.isArray(correct) ? correct[0] : correct;
    const key = String(value ?? '').trim().toUpperCase();
    if (!keys.has(key)) throw fail('MCQ answer must be one of the option keys');
    return key;
  }

  if (questionType === 'MSQ') {
    const list = Array.isArray(correct) ? correct : [correct];
    const unique = [
      ...new Set(
        list
          .map((value) => String(value ?? '').trim().toUpperCase())
          .filter(Boolean),
      ),
    ].sort();
    if (unique.length === 0 || unique.some((key) => !keys.has(key))) {
      throw fail('MSQ answer must be one or more option keys');
    }
    return unique;
  }

  if (correct && typeof correct === 'object' && !Array.isArray(correct)) {
    const { min, max } = correct;
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) throw fail('NAT range needs numeric bounds in ascending order');
    return { min, max };
  }
  const raw = Array.isArray(correct) ? correct[0] : correct;
  const text = String(raw ?? '').trim();
  const numeric = Number(text);
  if (!text || !Number.isFinite(numeric)) throw fail('NAT answer must be a number or range');
  return numeric;
}

function prepareQuestion(input) {
  const questionType = input.question_type;
  const marks = Number(input.marks);
  if (marks !== 1 && marks !== 2) throw fail('Marks must be 1 or 2');

  const options = questionType === 'NAT' ? [] : cleanOptions(input.options);
  if (questionType !== 'NAT') {
    if (options.length < 2) throw fail('Add at least two options');
    if (new Set(options.map((option) => option.key)).size !== options.length) {
      throw fail('Option keys must be unique');
    }
    if (options.some((option) => !option.text && !option.image_url)) throw fail('Every option needs text or an image');
  }

  const text = String(input.content?.text || '').trim();
  if (!text) throw fail('Question text is required');

  const subject = String(input.taxonomy?.subject || '').trim();
  const chapter = String(input.taxonomy?.chapter || '').trim();
  const topic = String(input.taxonomy?.topic || '').trim();
  if (!subject || !chapter || !topic) {
    throw fail('Subject, chapter, and topic are required');
  }

  const paper = String(input.paper || '').trim();
  if (!paper) throw fail('Paper is required');

  const year = Number(input.year);
  if (!Number.isInteger(year)) throw fail('Year must be a whole number');

  let negative = questionType === 'MCQ' ? input.negative_marking : 0;
  if (negative === undefined || negative === null || negative === '') {
    negative = defaultNegativeMarking(questionType, marks);
  }
  negative = Number(negative);
  if (!Number.isFinite(negative) || negative < 0) {
    throw fail('Negative marking must be zero or a positive number');
  }

  if(input.skillId && !require('../taxonomy/skills').skills.some(s=>s.id===input.skillId && s.subject===subject)) throw fail('Choose a skill belonging to the selected subject');
  const paperSet=input.paperSet?.toUpperCase().replace(/^CS-(\d+)$/,'CS$1');
  const origin = input.origin || 'AUTHORED';
  if (origin === 'PYQ' && input.status === 'PUBLISHED') {
    if (!input.section || !input.questionNumber || !input.paperSet) throw fail('A paper question needs the section, set and number');
    if (questionType !== 'NAT' && options.map(o=>o.key).sort().join('')!=='ABCD') throw fail('Check all four paper options before publishing');
    negative = defaultNegativeMarking(questionType, marks);
  }
  if (input.awardAll && origin !== 'PYQ') throw fail('Marks to all is only for official papers');
  return {
    ...Object.fromEntries(['source','hint','explanation','commonError','skillId','figureAlt','section','questionNumber','awardAll'].map(k=>[k,input[k]])),
    paperSet,
    content: {
      text,
      ...(input.content?.paperImage && { paperImage: true }),
      image_urls: input.content?.image_urls ?? input.content?.image_url ?? [],
      image_url: input.content?.image_urls ?? input.content?.image_url ?? [],
    },
    question_type: questionType,
    options,
    correct_ans: input.awardAll ? 'MTA' : normalizeAnswer(questionType, options, input.correct_ans),
    marks,
    negative_marking: negative,
    exam: input.exam || 'GATE',
    year,
    paper,
    taxonomy: {
      subject,
      chapter,
      topic,
      subtopic: String(input.taxonomy?.subtopic || '').trim(),
      difficulty: input.taxonomy?.difficulty || 'Medium',
    },
    status: input.status || 'PENDING_REVIEW',
    origin,
  };
}

function inferQuestionType(options, correct) {
  if (correct?.alternatives) return inferQuestionType(options, correct.alternatives[0]);
  if (correct && typeof correct === 'object' && !Array.isArray(correct)) return 'NAT';
  const keys = new Set(cleanOptions(options).map((option) => option.key));
  const list = Array.isArray(correct) ? correct : [correct];
  const asKeys = list
    .map((value) => String(value ?? '').trim().toUpperCase())
    .filter(Boolean);

  if (asKeys.length > 1 && asKeys.every((key) => keys.has(key))) return 'MSQ';
  if (asKeys.length === 1 && keys.has(asKeys[0])) return 'MCQ';

  const raw = Array.isArray(correct) ? correct[0] : correct;
  const numeric = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
  const looksLikeKey = keys.has(String(raw ?? '').trim().toUpperCase());
  if (!Array.isArray(correct) && Number.isFinite(numeric) && !looksLikeKey) return 'NAT';
  return null;
}

module.exports = {
  correctAnswerSchema,
  defaultNegativeMarking,
  prepareQuestion,
  inferQuestionType,
};
