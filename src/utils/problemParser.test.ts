import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareExecutionOutputs,
  detectSignatureFromSnippets,
  extractExampleTestCases,
  extractSqlTablesFromHtml,
  filterAndSortProblems,
  splitTopLevelAssignments,
} from './problemParser.ts';
import type { ProblemSummary } from '../shared/types.ts';

test('splitTopLevelAssignments handles nested arrays and quoted commas', () => {
  const parsed = splitTopLevelAssignments('nums = [2, 7, 11, 15], target = 9, label = "a, b"');
  assert.equal(parsed.length, 3);
  assert.deepEqual(parsed[0], { name: 'nums', value: '[2, 7, 11, 15]' });
  assert.deepEqual(parsed[1], { name: 'target', value: '9' });
  assert.deepEqual(parsed[2], { name: 'label', value: '"a, b"' });
});

test('extractExampleTestCases parses pre, example-block, and p/code HTML formats cleanly', () => {
  const html = `
    <p><strong class="example">Example 1:</strong></p>
    <pre><strong>Input:</strong> nums = [2,7,11,15], target = 9
<strong>Output:</strong> [0,1]
<strong>Explanation:</strong> Because nums[0] + nums[1] == 9, we return [0, 1].</pre>
    <p><strong class="example">Example 2:</strong></p>
    <div class="example-block"><p><strong>Input:</strong> <span class="example-io">s = &quot;()&quot;</span></p><p><strong>Output:</strong> <span class="example-io">true</span></p></div>
    <p><strong>Example 3:</strong></p><p><strong>Input:</strong> <code>nums = [3,3], target = 6</code></p><p><strong>Output:</strong> <code>[0,1]</code></p>
  `;
  const cases = extractExampleTestCases(html);
  assert.equal(cases.length, 3);
  assert.equal(cases[0].params.length, 2);
  assert.equal(cases[0].params[0].value, '[2,7,11,15]');
  assert.equal(cases[0].expectedOutput, '[0,1]');
  assert.match(cases[0].explanation || '', /nums\[0\]/);
  assert.equal(cases[1].params[0].value, '"()"');
  assert.equal(cases[1].expectedOutput, 'true');
  assert.equal(cases[2].params[1].value, '6');
  assert.equal(cases[2].expectedOutput, '[0,1]');
});

test('extractSqlTablesFromHtml parses Database ASCII tables into structured rows', () => {
  const html = `
    <pre><strong>Input:</strong>
Person table:
+----------+----------+-----------+
| personId | lastName | firstName |
+----------+----------+-----------+
| 1        | Wang     | Allen     |
| 2        | Alice    | Bob       |
+----------+----------+-----------+
Address table:
+-----------+----------+---------------+------------+
| addressId | personId | city          | state      |
+-----------+----------+---------------+------------+
| 1         | 2        | New York City | New York   |
+-----------+----------+---------------+------------+
<strong>Output:</strong>
+-----------+----------+---------------+----------+
| firstName | lastName | city          | state    |
+-----------+----------+---------------+----------+
| Allen     | Wang     | Null          | Null     |
| Bob       | Alice    | New York City | New York |
+-----------+----------+---------------+----------+</pre>
  `;
  const { inputTables, expectedTable } = extractSqlTablesFromHtml(html);
  assert.equal(inputTables.length, 2);
  assert.equal(inputTables[0].tableName, 'Person');
  assert.deepEqual(inputTables[0].columns, ['personId', 'lastName', 'firstName']);
  assert.equal(inputTables[0].rows.length, 2);
  assert.equal(inputTables[1].tableName, 'Address');
  assert.ok(expectedTable);
  assert.equal(expectedTable.rows.length, 2);
  assert.deepEqual(expectedTable.rows[0], ['Allen', 'Wang', 'Null', 'Null']);
});

test('detectSignatureFromSnippets detects function and class problems', () => {
  const sig = detectSignatureFromSnippets([
    { lang: 'JavaScript', langSlug: 'javascript', code: 'var twoSum = function(nums, target) {\n};' },
  ]);
  assert.equal(sig.kind, 'function');
  assert.equal(sig.name, 'twoSum');
  assert.deepEqual(sig.params, ['nums', 'target']);

  const classSig = detectSignatureFromSnippets([
    {
      lang: 'JavaScript',
      langSlug: 'javascript',
      code: 'var LRUCache = function(capacity) {};\nLRUCache.prototype.get = function(key) {};',
    },
  ]);
  assert.equal(classSig.kind, 'class');
  assert.equal(classSig.name, 'LRUCache');
});

test('compareExecutionOutputs compares arrays, primitives, and unordered arrays', () => {
  assert.equal(compareExecutionOutputs([0, 1], '[0,1]'), true);
  assert.equal(compareExecutionOutputs([1, 0], '[0,1]', { allowUnorderedArray: true }), true);
  assert.equal(compareExecutionOutputs([1, 2], '[0,1]'), false);
  assert.equal(compareExecutionOutputs(true, 'true'), true);
  assert.equal(compareExecutionOutputs(false, 'true'), false);
});

test('filterAndSortProblems filters by search, difficulty, status, and sorts accurately', () => {
  const sample: ProblemSummary[] = [
    {
      id: 1,
      frontendId: '1',
      title: 'Two Sum',
      slug: 'two-sum',
      difficulty: 'Easy',
      category: 'Algorithms',
      acRate: 58.2,
      totalAccepted: '24M',
      totalSubmission: '41M',
      likes: 71528,
      dislikes: 2687,
      topicTags: ['Array', 'Hash Table'],
      hasSolution: true,
      hasVideoSolution: true,
      wasPaidOnly: false,
      studyPlans: ['top-interview-150'],
      companies: ['Google', 'Amazon'],
      frequency: 5,
    },
    {
      id: 4138,
      frontendId: '4138',
      title: 'Minimum Operations to Achieve at Least K Peaks II',
      slug: 'minimum-operations-to-achieve-at-least-k-peaks-ii',
      difficulty: 'Hard',
      category: 'Algorithms',
      acRate: 57.6,
      totalAccepted: '72',
      totalSubmission: '125',
      likes: 0,
      dislikes: 1,
      topicTags: ['Dynamic Programming'],
      hasSolution: false,
      hasVideoSolution: false,
      wasPaidOnly: true,
      studyPlans: [],
      companies: [],
      frequency: 1,
    },
  ];

  const solved = new Set(['two-sum']);
  const attempted = new Set<string>();

  assert.equal(filterAndSortProblems(sample, { search: '4138' }, solved, attempted).length, 1);
  assert.equal(filterAndSortProblems(sample, { status: 'Solved' }, solved, attempted).length, 1);
  assert.equal(filterAndSortProblems(sample, { status: 'Todo' }, solved, attempted).length, 1);
  assert.equal(filterAndSortProblems(sample, { difficulty: 'Hard' }, solved, attempted)[0].id, 4138);
});
