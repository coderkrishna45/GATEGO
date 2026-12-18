export function formatMarks(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  const rounded = Math.round(number * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2);
}

export function formatPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0%';
  if (Number.isInteger(number)) return `${number}%`;
  return `${number.toFixed(1)}%`;
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.ceil(Number(totalSeconds) || 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDuration(totalSeconds) {
  const safe = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  if (minutes === 0) return `${seconds} sec`;
  if (seconds === 0) return `${minutes} min`;
  return `${minutes} min ${seconds} sec`;
}

export function sourceLabel(question) {
  if (question?.origin === 'SAMPLE') return 'Sample';
  const paper = question?.paper ? ` ${question.paper}` : '';
  const year = question?.year ? ` ${question.year}` : '';
  const session = question?.paperSet ? ` · ${question.paperSet}` : '';
  const original = question?.questionNumber ? ` · ${question.section || ''} Q${question.questionNumber}` : '';
  return `GATE${paper}${year}${session}${original}`.trim();
}

export function defaultNegative(questionType, marks) {
  if (questionType !== 'MCQ') return 0;
  return Number(marks) === 1 ? 0.33 : 0.67;
}

export function isAnswered(selected) {
  if (selected === null || selected === undefined || selected === '') return false;
  if (Array.isArray(selected) && selected.length === 0) return false;
  return true;
}
