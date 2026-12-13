import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCommitMessage,
  buildGitHubFilePaths,
  buildGitHubNewFileUrl,
  buildProblemReadmeMarkdown,
  getExtensionForLang,
  validateBranchName,
  validateOwnerLogin,
  validateRepoName,
} from './githubFormat.ts';

test('getExtensionForLang maps coding and SQL languages accurately', () => {
  assert.equal(getExtensionForLang('javascript'), 'js');
  assert.equal(getExtensionForLang('typescript'), 'ts');
  assert.equal(getExtensionForLang('python3'), 'py');
  assert.equal(getExtensionForLang('cpp'), 'cpp');
  assert.equal(getExtensionForLang('mysql'), 'sql');
});

test('buildGitHubFilePaths supports problem-folder, difficulty-folder, and flat layouts', () => {
  const p = { id: 1, slug: 'two-sum', difficulty: 'Easy' };
  assert.deepEqual(buildGitHubFilePaths(p, 'python3', 'problem-folder'), {
    codePath: '0001-two-sum/0001-two-sum.py',
    readmePath: '0001-two-sum/README.md',
  });
  assert.deepEqual(buildGitHubFilePaths(p, 'javascript', 'difficulty-folder'), {
    codePath: 'Easy/0001-two-sum/0001-two-sum.js',
    readmePath: 'Easy/0001-two-sum/README.md',
  });
  assert.deepEqual(buildGitHubFilePaths(p, 'cpp', 'flat'), {
    codePath: '0001-two-sum.cpp',
    readmePath: '0001-two-sum.md',
  });
});

test('validators reject path traversal and invalid GitHub identifiers', () => {
  assert.equal(validateRepoName('trucode-solutions'), true);
  assert.equal(validateRepoName('..'), false);
  assert.equal(validateRepoName('foo/bar'), false);
  assert.equal(validateOwnerLogin('octocat'), true);
  assert.equal(validateOwnerLogin('bad/owner'), false);
  assert.equal(validateBranchName('main'), true);
  assert.equal(validateBranchName('../etc'), false);
});

test('buildProblemReadmeMarkdown and buildCommitMessage generate clean GitHub output', () => {
  const msg = buildCommitMessage({ frontendId: '1', title: 'Two Sum' }, 'javascript', 4);
  assert.equal(msg, 'Solved 1. Two Sum (javascript, 4ms) [TruuCode]');

  const md = buildProblemReadmeMarkdown(
    {
      frontendId: '1',
      title: 'Two Sum',
      url: 'https://leetcode.com/problems/two-sum/',
      difficulty: 'Easy',
      acRate: 58.2,
      topicTags: ['Array', 'Hash Table'],
      content: '<p>Given an array of integers <code>nums</code>.</p>',
    },
    { language: 'javascript', runtimeMs: 4, memoryMb: 48.4 }
  );
  assert.match(md, /# \[1\. Two Sum\]/);
  assert.match(md, /Array, Hash Table/);
  assert.match(md, /Given an array of integers nums\./);
});

test('buildGitHubNewFileUrl generates safe prefilled GitHub new-file URL and rejects invalid input', () => {
  const built = buildGitHubNewFileUrl({
    owner: 'octocat',
    repo: 'trucode-solutions',
    branch: 'main',
    problem: { id: 1, frontendId: '1', title: 'Two Sum', slug: 'two-sum', difficulty: 'Easy' },
    langSlug: 'javascript',
    layout: 'problem-folder',
    code: 'var twoSum = function(nums, target) {};',
    runtimeMs: 4,
  });
  assert.ok(built);
  assert.equal(built.codePath, '0001-two-sum/0001-two-sum.js');
  assert.match(built.url, /^https:\/\/github\.com\/octocat\/trucode-solutions\/new\/main\?/);
  assert.match(built.url, /filename=0001-two-sum%2F0001-two-sum\.js/);

  assert.equal(
    buildGitHubNewFileUrl({
      owner: '../bad',
      repo: 'trucode-solutions',
      problem: { id: 1, frontendId: '1', title: 'Two Sum', slug: 'two-sum', difficulty: 'Easy' },
      langSlug: 'javascript',
      code: '',
    }),
    null
  );
});
