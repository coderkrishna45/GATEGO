export function formatMarks(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  const rounded = Math.round(number * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2);
}

export function formatPercent(value) {
  if (value == null) return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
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
  if (question?.origin === 'GENERATED') return 'Generated example';
  if (question?.origin === 'AUTHORED') return 'Original exercise';
  if (question?.origin === 'SAMPLE') return 'Sample';
  const paper = question?.paper ? ` ${question.paper}` : '';
  const year = question?.year ? ` ${question.year}` : '';
  const session = question?.paperSet ? ` · ${question.paperSet}` : '';
  let number = question?.questionNumber;
  // Old master papers either put GA last or restarted numbering at CS 1.
  if (question?.origin === 'PYQ' && question.paper === 'CS' && number) {
    if (question.year === 2017) number = question.section === 'GA' ? number + 55 : number - 10;
    else if (question.year >= 2018 && question.year <= 2021 && question.section === 'CS') number -= 10;
  }
  const original = number ? ` · ${question.section || ''} Q${number}` : '';
  return `GATE${paper}${year}${session}${original}`.trim();
}

export function labFor({ taxonomy }) {
  const path = [taxonomy?.topic, taxonomy?.subtopic].join(' ');
  if (/FCFS|CPU schedul/i.test(path)) return '/lab';
  if (/serializability|precedence graph/i.test(path)) return '/lab?mode=db';
  if (/cache replacement|page replacement|LRU/i.test(path)) return '/lab?mode=cache';
  if (/recurrence|master theorem/i.test(path)) return '/lab?mode=algo';
  if (/store.and.forward|transmission delay/i.test(path)) return '/lab?mode=network';
  return null;
}

export const keyLabel = (q) => (q.origin === 'PYQ' ? 'Official answer' : 'Correct answer');
export const decimal = (value) =>
  /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(value).trim()) && Number.isFinite(Number(value));

export function isAnswered(selected) {
  if (selected === null || selected === undefined || selected === '') return false;
  if (Array.isArray(selected) && selected.length === 0) return false;
  return true;
}
