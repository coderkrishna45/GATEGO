const { setTimeout: sleep } = require('node:timers/promises');
const { z } = require('zod');
const { fail } = require('../../utils/http');

const endpoint = 'https://api.groq.com/openai/v1/chat/completions';

function groqKey() {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) throw fail(503, 'Set GROQ_API_KEY on the server to enable AI requests');
  return key;
}

async function requestJson({ name, schema, prompt, image, maxTokens }) {
  const key = groqKey();
  const vision = Boolean(image);
  const model = vision ? 'qwen/qwen3.8-27b' : 'openai/gpt-oss-120b';
  const content = vision ? [
    { type: 'text', text: prompt },
    {
      type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + image.toString('base64') },
    },
  ] : prompt;
  const body = JSON.stringify({
    model,
    messages: [{ role: 'user', content }],
    temperature: 0,
    reasoning_effort: vision ? 'none' : 'low',
    max_completion_tokens: maxTokens,
    response_format: {
      type: 'json_schema',
      json_schema: { name, strict: true, schema: z.toJSONSchema(schema) },
    },
  });

  try {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(90000),
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body,
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 429) {
          const seconds = Math.ceil(Number(response.headers.get('retry-after')));
          // A short token refill is normal between pages. Never loop on daily limits.
          if (vision && attempt < 2 && seconds > 0 && seconds <= 60
              && response.headers.get('x-ratelimit-remaining-requests') !== '0') {
            await sleep((seconds + 1) * 1000);
            continue;
          }
          throw fail(429, 'Groq rate limit reached. Check your free quota and retry later.');
        }
        if ([401, 403].includes(response.status)) throw fail(503, 'Check GROQ_API_KEY and model access on the server');
        if (response.status === 413) throw fail(422, 'This input exceeds the Groq token limit');
        console.error('Groq request failed', name, response.status);
        throw fail(502, 'Groq could not process the request');
      }
      const { choices, usage } = await response.json();
      const choice = choices?.[0];
      if (choice?.finish_reason === 'length') throw fail(422, 'Groq truncated the response. Try a smaller input.');
      const data = schema.parse(JSON.parse(choice.message.content));
      return { data, usage };
    }
  } catch (error) {
    if (error.statusCode) throw error;
    if (error.name === 'TimeoutError') throw fail(504, 'Groq request timed out');
    console.error('Groq request failed', name, error.name);
    throw fail(502, 'Could not read a valid response from Groq');
  }
}

module.exports = { requestJson, groqKey };
