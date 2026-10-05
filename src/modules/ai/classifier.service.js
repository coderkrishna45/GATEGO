const { GoogleGenAI } = require('@google/genai');
const { z } = require('zod');

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const ClassificationSchema = z.object({
  subject: z.enum([
    'Algorithms',
    'DBMS',
    'Operating Systems',
    'Computer Networks',
    'Theory of Computation',
    'COA',
    'Compiler Design',
    'Digital Logic',
    'Engineering Mathematics',
    'General Aptitude',
  ]),
  chapter: z.string().min(1),
  topic: z.string().min(1),
  subtopic: z.string().default(''),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  question_type: z.enum(['MCQ', 'MSQ', 'NAT']),
  suggested_marks: z.union([z.literal(1), z.literal(2)]),
});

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
  - subject: Must strictly be one of ["Algorithms", "DBMS", "Operating Systems", "Computer Networks", "Theory of Computation", "COA", "Compiler Design", "Digital Logic", "Engineering Mathematics", "General Aptitude"]
  - chapter: The main chapter name (e.g., "Divide and Conquer", "Transactions", "Process Management")
  - topic: The specific topic (e.g., "Recurrence Relations", "Conflict Serializability", "CPU Scheduling")
  - subtopic: Specific subtopic or technique if applicable, else empty string ""
  - difficulty: "Easy", "Medium", or "Hard"
  - question_type: "MCQ", "MSQ", or "NAT"
  - suggested_marks: 1 or 2
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    const rawJson = JSON.parse(response.text);

    const validatedData = ClassificationSchema.parse(rawJson);

    return validatedData;
  } catch (error) {
    console.error('AI Classification Failed:', error);
    throw new Error(`AI Classification Error: ${error.message}`);
  }
};