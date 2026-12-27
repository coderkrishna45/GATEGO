const { syllabus } = require('./syllabus');
const { units } = require('./course');

function dateKey(date, zone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  return ['year', 'month', 'day'].map((k) => parts.find((p) => p.type === k).value).join('-');
}
const gap = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
const offset = (date, n) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
const intervals = [1, 2, 5, 10, 21, 42];
function grade(item, day, rating, eventId, result) {
  const prior = item.lastDay;
  if (item.checks) {
    const now = Date.now();
    item.checks = item.checks.filter((t) => now - t.getTime() < 30 * 86400000);
    if (prior !== day) item.checks.push(new Date(now));
  }
  // Same-day repetition is practice, never evidence of delayed recall.
  if (prior && day > prior && !result?.assisted) {
    item.trials.push({
      day,
      gap: gap(prior, day),
      streak: item.streak,
      misses: item.misses,
      correct: rating !== 'again',
      confidence: result?.confidence,
      risk: result?.forecast?.risk,
      baseline: result?.forecast?.baseline,
    });
    if (item.trials.length > 40) item.trials.shift();
  }
  if (rating === 'again') {
    item.misses++;
    item.streak = 0;
  } else if (day !== prior && rating === 'good') item.streak++;
  const days = rating === 'good' ? intervals[Math.min(item.streak, intervals.length - 1)] : 1;
  item.due = offset(day, days);
  item.count++;
  item.lastDay = day;
  item.lastGrade = rating;
  item.lastEvent = eventId;
  item.lastResult = result;
}
// Per-learner logistic regression. Fit only pre-review features on delayed, objectively
// scored cases. No peer data, self-rated cards, same-day scores or inferred labels.
function train(items) {
  const samples = items.filter((i) => !i.front && !i.topic).flatMap((i) => i.trials || []);
  const trained = samples.length >= 8 && samples.some((s) => s.correct) && samples.some((s) => !s.correct);
  const features = (s) => [1, Math.log1p(s.gap), Math.log1p(s.streak), Math.log1p(s.misses)];
  const w = [0, 0, 0, 0];
  const predict = (x) => 1 / (1 + Math.exp(-x.reduce((v, f, j) => v + f * w[j], 0)));
  if (trained)
    for (let pass = 0; pass < 120; pass++) {
      const grad = [0, 0, 0, 0];
      for (const s of samples) {
        const x = features(s),
          error = Number(s.correct) - predict(x);
        for (let j = 0; j < w.length; j++) grad[j] += error * x[j];
      }
      for (let j = 0; j < w.length; j++) w[j] += 0.15 * (grad[j] / samples.length - 0.05 * w[j]);
      // A longer delay alone should never increase scheduling confidence.
      w[1] = Math.min(w[1], 0);
    }
  const scored = samples.filter((s) => Number.isFinite(s.risk) && Number.isFinite(s.baseline));
  const brier = (field) =>
    Number(
      (
        scored.reduce((sum, s) => sum + (s[field] / 100 - Number(!s.correct)) ** 2, 0) / scored.length
      ).toFixed(3)
    );
  const evaluation = scored.length
    ? { count: scored.length, personal: brier('risk'), baseline: brier('baseline') }
    : null;
  const certain = samples.filter((s) => s.confidence === 'Sure');
  return {
    trained,
    evaluation,
    certain: certain.length,
    overconfident: certain.filter((s) => !s.correct).length,
    baseline: trained ? Math.round((100 * samples.filter((s) => !s.correct).length) / samples.length) : null,
    examples: samples.length,
    risk: (item, day) =>
      trained && item && !item.front && day > item.lastDay
        ? Math.round(100 * (1 - predict(features({ ...item, gap: gap(item.lastDay, day) }))))
        : null,
  };
}

function schedule(profile, items, issues, today) {
  const model = train(items);
  const index = new Map(items.map((i) => [i.key, i]));
  const horizon = profile.target ? gap(today, profile.target) : null;
  const completed = items.filter((i) => i.lastDay === today);
  const completionMinutes = completed.reduce((n, i) => n + (i.front ? 2 : 10), 0);
  const days = [],
    used = new Set();
  const targets = new Map();
  for (const issue of issues) if (issue.unit && !targets.has(issue.unit)) targets.set(issue.unit, issue);
  for (let i = 0; i < 7; i++) {
    const day = offset(today, i);
    const active =
      profile.days.includes(new Date(day).getUTCDay()) && (horizon === null || i <= horizon || horizon < 0);
    const tasks = [];
    let left = active ? Math.max(0, profile.minutes - (i ? 0 : completionMinutes)) : 0;
    const pool = [];
    for (const card of items.filter((c) => c.front && c.due <= day && !used.has(c.key))) {
      pool.push({
        key: card.key,
        title: card.front,
        minutes: 2,
        reason: 'Recall from your notebook',
        priority: 160 + gap(card.due, day),
      });
    }
    for (const item of items.filter((c) => c.topic && c.due <= day && !used.has(c.key))) {
      const topic = syllabus.get(item.key);
      if (topic)
        pool.push({
          key: item.key,
          title: topic.title,
          subject: topic.subject,
          minutes: 10,
          reason: 'Your syllabus queue',
          priority: 145 + gap(item.due, day),
        });
    }
    for (const unit of units) {
      const item = index.get(unit.id);
      if (used.has(unit.id) || item?.lastDay === day) continue;
      const due = item?.due <= day;
      const needs = unit.requires.find((id) => !index.get(id)?.streak && !used.has(id));
      const issue = targets.get(unit.id);
      if (item && !due && (!issue || +item.updatedAt >= +new Date(issue.at))) continue;
      const focus = profile.focus === unit.subject;
      const risk = model.risk(item, day);
      let priority = due
        ? 110 + Math.min(20, gap(item.due, day)) + (risk || 0) * 0.2
        : issue && (!item || +item.updatedAt < +new Date(issue.at))
          ? 90
          : !item
            ? 45
            : 10 + gap(item.lastDay, day) * 0.01;
      let reason = due
        ? 'Delayed check · last studied ' + item.lastDay
        : priority === 90
          ? 'Revisit after a ' + issue.kind.toLowerCase() + ' miss'
          : !item
            ? 'Build a new concept'
            : 'Apply the idea to a new case';
      if (focus) {
        priority += 14;
        reason += ' · focus subject';
      }
      if (needs) priority -= 18;
      if (risk !== null && due) reason += ' · estimated miss risk ' + risk + '%';
      pool.push({ key: unit.id, title: unit.title, subject: unit.subject, minutes: 10, reason, priority });
    }
    // Leave room for one concept even when a long backlog of cards is due.
    // Rotate equally ranked lessons across subjects, preserving higher priority reviews.
    const sorted = pool.sort((a, b) => b.priority - a.priority);
    if (!profile.focus) {
      const seen = new Map();
      for (const task of sorted) {
        if (task.priority !== 45) continue;
        const repeat = seen.get(task.subject) || 0;
        seen.set(task.subject, repeat + 1);
        task.priority -= repeat;
      }
      sorted.sort((a, b) => b.priority - a.priority);
    }
    if (
      left >= 10 &&
      (left >= 12 || !sorted.some((t) => t.minutes === 2) || new Date(day).getUTCDate() % 2) &&
      sorted.some((t) => t.minutes === 10)
    ) {
      const first = sorted.find((t) => t.minutes === 10);
      sorted.splice(sorted.indexOf(first), 1);
      sorted.unshift(first);
    }
    for (const candidate of sorted) {
      if (candidate.minutes > left) continue;
      const { priority, ...task } = candidate;
      used.add(task.key);
      tasks.push(task);
      left -= task.minutes;
    }
    days.push({ day, active, tasks, minutes: tasks.reduce((n, t) => n + t.minutes, 0) });
  }
  return {
    today,
    days,
    horizon,
    completed: completed.length,
    completionMinutes,
    trained: model.trained,
    examples: model.examples,
    certain: model.certain,
    overconfident: model.overconfident,
    evaluation: model.evaluation,
  };
}
module.exports = { dateKey, offset, gap, grade, schedule, train };
