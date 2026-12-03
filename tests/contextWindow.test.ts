import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitHistoryToContext, getHistoryTokenBudget, registerModelContextLengths, getMessageText, MAX_HISTORY_TOKENS } from '../services/contextWindow.ts';
import { Role, type Message } from '../types.ts';

const user = (i: number, len = 100): Message => ({ id: `u${i}`, role: Role.User, content: ['u'.repeat(len)], activeVersionIndex: 0, timestamp: i } as any);
const model = (i: number, len = 100, id = 'gemini-4-hydrogen'): Message => ({ id: `m${i}`, role: Role.Model, content: [],
  modelOutputs: { [id]: { responses: [{ content: ['m'.repeat(len)], status: 'completed' }], activeResponseIndex: 0 } }, timestamp: i } as any);

let msgs: Message[];
let r: ReturnType<typeof fitHistoryToContext>;

test('Short history untouched', () => {
  msgs = [user(1), model(1), user(2)];
  r = fitHistoryToContext(msgs, 'gemini-4-hydrogen');
  assert.equal(r.droppedCount, 0); assert.equal(r.messages.length, 3);
});

test('Model replies counted from modelOutputs, not empty content', () => {
  assert.equal(getMessageText(model(1, 50)).length, 50);
});

test('Gemini capped at MAX_HISTORY_TOKENS even with 1M window', () => {
  assert.equal(getHistoryTokenBudget('gemini-4-hydrogen'), MAX_HISTORY_TOKENS);
});

test('Long history gets trimmed, keeps last message, starts with user', () => {
  msgs = [];
  for (let i = 0; i < 100; i++) { msgs.push(user(i, 10_000)); msgs.push(model(i, 10_000)); }
  msgs.push(user(999, 50));
  r = fitHistoryToContext(msgs, 'gemini-4-hydrogen');
  assert.ok(r.droppedCount > 0, 'should drop');
  assert.equal(r.messages.at(-1)!.id, 'u999');
  assert.equal(r.messages[0].role, Role.User);
  assert.ok(r.estimatedTokens <= MAX_HISTORY_TOKENS, `tokens ${r.estimatedTokens}`);
  assert.equal(r.droppedCount + r.messages.length, msgs.length);
});

test('Ollama gets a tiny budget', () => {
  msgs = [];
  for (let i = 0; i < 100; i++) { msgs.push(user(i, 10_000)); msgs.push(model(i, 10_000)); }
  msgs.push(user(999, 50));
  r = fitHistoryToContext(msgs, 'ollama/llama3');
  assert.ok(r.messages.length < 6, `ollama kept ${r.messages.length}`);
});

test('A single huge prompt is always kept', () => {
  r = fitHistoryToContext([user(1, 10), model(1, 10), user(2, 2_000_000)], 'gemini-4-hydrogen');
  assert.equal(r.messages.length, 1); assert.equal(r.messages[0].id, 'u2');
});

test('Registered context length is respected (small model)', () => {
  registerModelContextLengths([{ id: 'openrouter/tiny', contextLength: 10_000 }]);
  assert.equal(getHistoryTokenBudget('openrouter/tiny'), 6_000);
});

test('Big system prompt shrinks the budget', () => {
  assert.ok(getHistoryTokenBudget('anthropic/claude-x', 's'.repeat(35_000)) < getHistoryTokenBudget('anthropic/claude-x'));
});

test('Empty input', () => {
  assert.deepEqual(fitHistoryToContext([], 'gemini-4-hydrogen'), { messages: [], droppedCount: 0, estimatedTokens: 0 });
});

