import test from 'node:test';
import assert from 'node:assert/strict';
import { getProblemDetail, getAllProblems } from './problemLoader.ts';
import { executeProblemCode } from './runner.ts';

test('problem store loads all 4,138 problems with no locks', async () => {
  const all = getAllProblems();
  assert.equal(all.length, 4138);
  assert.equal(all[0].frontendId, '1');
  assert.equal(all[4137].frontendId, '4138');
});

test('JavaScript runner passes valid Two Sum solution and catches Wrong Answer', async () => {
  const twoSum = await getProblemDetail('two-sum');
  assert.ok(twoSum);
  assert.ok(twoSum.testCases.length >= 2);

  const validCode = `
    var twoSum = function(nums, target) {
      const seen = new Map();
      for (let i = 0; i < nums.length; i++) {
        const diff = target - nums[i];
        if (seen.has(diff)) return [seen.get(diff), i];
        seen.set(nums[i], i);
      }
      return [];
    };
  `;
  const passRes = await executeProblemCode({
    problem: twoSum,
    code: validCode,
    langSlug: 'javascript',
  });
  assert.equal(passRes.status, 'Accepted');
  assert.equal(passRes.passedCount, passRes.totalCount);

  const badCode = `
    var twoSum = function(nums, target) {
      return [];
    };
  `;
  const failRes = await executeProblemCode({
    problem: twoSum,
    code: badCode,
    langSlug: 'javascript',
  });
  assert.equal(failRes.status, 'Wrong Answer');
  assert.equal(failRes.passedCount, 0);
});

test('Python 3 runner executes Two Sum accurately', async () => {
  const twoSum = await getProblemDetail('two-sum');
  assert.ok(twoSum);

  const pyCode = `
class Solution:
    def twoSum(self, nums: List[int], target: int) -> List[int]:
        mp = {}
        for i, n in enumerate(nums):
            if target - n in mp:
                return [mp[target - n], i]
            mp[n] = i
        return []
`;
  const res = await executeProblemCode({
    problem: twoSum,
    code: pyCode,
    langSlug: 'python3',
  });
  assert.equal(res.status, 'Accepted');
});

test('SQL runner executes real SQLite query on Combine Two Tables (#175)', async () => {
  const dbProb = await getProblemDetail('combine-two-tables');
  assert.ok(dbProb);
  assert.ok((dbProb.sqlTables || []).length >= 2);

  const sql = `
    SELECT p.firstName, p.lastName, a.city, a.state
    FROM Person p
    LEFT JOIN Address a ON p.personId = a.personId;
  `;
  const res = await executeProblemCode({
    problem: dbProb,
    code: sql,
    langSlug: 'mysql',
  });
  assert.equal(res.status, 'Accepted');
});

test('Originally paid problem (#156) loads unlocked with content and snippets', async () => {
  const p156 = await getProblemDetail('156');
  assert.ok(p156);
  assert.ok(p156.content.length > 50);
  assert.ok(p156.codeSnippets.length >= 2);
});
