const { z } = require('zod');

const { requestJson } = require('./groq');
const { skills } = require('../taxonomy/skills');
const subjects = [
  'Algorithms',
  'Programming and Data Structures',
  'DBMS',
  'Operating Systems',
  'Computer Networks',
  'Theory of Computation',
  'COA',
  'Compiler Design',
  'Digital Logic',
  'Engineering Mathematics',
  'General Aptitude',
];

const ClassificationSchema = z.object({
  subject: z.enum(subjects),
  chapter: z.string().min(1),
  topic: z.string().min(1),
  subtopic: z.string().default(''),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  question_type: z.enum(['MCQ', 'MSQ', 'NAT']),
  suggested_skill: z.enum(['UNMAPPED', ...skills.map((s) => s.id)]).default('UNMAPPED'),
  suggested_marks: z.union([z.literal(1), z.literal(2)]),
});

exports.subjects = subjects;

exports.classifyQuestion = async (questionText, options = []) => {
  const optionLines = (options || [])
    .filter((option) => option && (option.key || option.text))
    .map((option) => `${option.key || ''}. ${option.text || ''}`.trim())
    .join('\n');
  const optionsBlock = optionLines ? `\n\nOptions:\n${optionLines}` : '';

  const prompt = `
  You are an expert GATE Computer Science exam analyzer.
  Analyze the following GATE question and categorize it accurately into the GATE CS syllabus taxonomy.

  Question Content:
  """
  ${questionText}
  """${optionsBlock}

  Return JSON with these exact keys:
  - subject: Must strictly be one of ${JSON.stringify(subjects)}
  - chapter: The main chapter name (e.g., "Divide and Conquer", "Transactions", "Process Management")
  - topic: The specific topic (e.g., "Recurrence Relations", "Conflict Serializability", "CPU Scheduling")
  - subtopic: Specific subtopic or technique if applicable, else empty string ""
  - difficulty: "Easy", "Medium", or "Hard"
  - question_type: "MCQ", "MSQ", or "NAT"
  - suggested_marks: 1 or 2
  - suggested_skill: Select an existing ID in the same subject only when it tests that specific skill. Otherwise choose UNMAPPED.
  ${JSON.stringify(skills.map(({ id, subject, definition }) => ({ id, subject, definition })))}
  `;

  const { data } = await requestJson({
    name: 'classification',
    schema: ClassificationSchema,
    prompt,
    maxTokens: 512,
  });
  return data;
};
