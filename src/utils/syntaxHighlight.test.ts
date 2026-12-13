import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeCode } from './syntaxHighlight.ts';

test('tokenizeCode highlights JS keywords, strings, comments, numbers, and functions', () => {
  const code = `// comment\nvar twoSum = function(nums, target) {\n  const msg = "ok";\n  return [0, 1];\n};`;
  const tokens = tokenizeCode(code, 'javascript');
  assert.equal(tokens.some((t) => t.type === 'comment' && t.value === '// comment'), true);
  assert.equal(tokens.some((t) => t.type === 'keyword' && t.value === 'var'), true);
  assert.equal(tokens.some((t) => t.type === 'keyword' && t.value === 'return'), true);
  assert.equal(tokens.some((t) => t.type === 'string' && t.value === '"ok"'), true);
  assert.equal(tokens.some((t) => t.type === 'number' && t.value === '0'), true);
  assert.equal(tokens.map((t) => t.value).join(''), code);
});

test('tokenizeCode highlights Python hash comments and types', () => {
  const code = `# solve\nclass Solution:\n    def twoSum(self, nums: List[int]) -> None:\n        return True`;
  const tokens = tokenizeCode(code, 'python3');
  assert.equal(tokens.some((t) => t.type === 'comment' && t.value === '# solve'), true);
  assert.equal(tokens.some((t) => t.type === 'type' && t.value === 'Solution'), true);
  assert.equal(tokens.some((t) => t.type === 'type' && t.value === 'True'), true);
  assert.equal(tokens.some((t) => t.type === 'function' && t.value === 'twoSum'), true);
  assert.equal(tokens.map((t) => t.value).join(''), code);
});

test('tokenizeCode highlights SQL keywords case-insensitively and preserves exact text', () => {
  const code = `-- query\nSELECT p.firstName FROM Person p LEFT JOIN Address a ON p.id = a.id;`;
  const tokens = tokenizeCode(code, 'mysql');
  assert.equal(tokens.some((t) => t.type === 'comment' && t.value === '-- query'), true);
  assert.equal(tokens.some((t) => t.type === 'keyword' && t.value === 'SELECT'), true);
  assert.equal(tokens.some((t) => t.type === 'keyword' && t.value === 'LEFT'), true);
  assert.equal(tokens.map((t) => t.value).join(''), code);
});
