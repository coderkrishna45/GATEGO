import { api } from './api';
import { decimal } from './format';

// Store edits before touching the network. Only the acknowledged head of the
// queue may advance the revision. A stale tab never rebases silently.
export function attemptSession(test, key, onStatus) {
  const url = '/api/v1/tests/' + test.id;
  const stored = JSON.parse(sessionStorage.getItem(key) || 'null');
  const state = stored || { revision: test.revision, queue: [], incomplete: {} };
  let sending,
    typing,
    editable,
    locked = false;
  const answers = Object.fromEntries(test.answers.map((a) => [a.questionId, a]));
  let position = test.position;
  for (const edit of state.queue) {
    position = edit.position ?? position;
    for (const a of edit.answers) answers[a.questionId] = { ...answers[a.questionId], ...a };
  }
  for (const [id, value] of Object.entries(state.incomplete))
    answers[id] = { ...answers[id], selected: value };
  const persist = () => {
    if (state.queue.length || Object.keys(state.incomplete).length)
      sessionStorage.setItem(key, JSON.stringify(state));
    else sessionStorage.removeItem(key);
  };
  function status() {
    if (locked) return onStatus('Conflict · another tab changed this test');
    if (state.queue.length) return onStatus('Saving…');
    if (Object.keys(state.incomplete).length) return onStatus('Incomplete number · draft only');
    onStatus('Saved · ' + new Date().toLocaleTimeString());
  }
  async function drain() {
    while (state.queue.length) {
      const head = state.queue[0];
      if (editable === head) editable = null;
      const { data } = await api(url, {
        method: 'PATCH',
        keepalive: true,
        body: { ...head, revision: state.revision },
      });
      if (head.editId !== data.editId) throw new Error('Save was not confirmed');
      state.queue.shift();
      state.revision = data.revision;
      persist();
    }
    status();
    return true;
  }
  function flush() {
    clearTimeout(typing);
    if (locked) return Promise.resolve(false);
    if (!sending) {
      sending = drain()
        .catch((error) => {
          locked = error.status === 409;
          if (locked) status();
          else onStatus('Unsaved · ' + state.queue.length + ' pending · Retry');
          return false;
        })
        .finally(() => {
          sending = null;
        });
    }
    return sending;
  }
  function change(index, patch, next = index) {
    if (locked) return;
    const q = test.questions[index];
    const update = { ...patch, questionId: q.id };
    if (q.question_type === 'NAT' && patch.selected !== undefined) {
      if (patch.selected && !decimal(patch.selected)) {
        state.incomplete[q.id] = patch.selected;
        delete update.selected;
      } else delete state.incomplete[q.id];
    }
    const last = state.queue.at(-1);
    // Coalesce pending typing without modifying an in-flight operation.
    if (
      q.question_type === 'NAT' &&
      last &&
      last === editable &&
      last.position === next &&
      last.answers[0]?.questionId === q.id
    ) {
      Object.assign(last.answers[0], update);
    } else {
      editable = { editId: crypto.randomUUID(), position: next, answers: [update] };
      state.queue.push(editable);
    }
    persist();
    status();
    if (q.question_type === 'NAT' && patch.selected !== undefined) {
      clearTimeout(typing);
      typing = setTimeout(flush, 180);
    } else flush();
  }
  return {
    answers,
    position,
    change,
    flush,
    state,
    get pending() {
      return state.queue.length || Object.keys(state.incomplete).length;
    },
    discard() {
      sessionStorage.removeItem(key);
    },
  };
}
