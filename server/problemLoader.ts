import fs from 'node:fs';
import path from 'node:path';
import type {
  CodeSnippet,
  ProblemDetail,
  ProblemSummary,
  SimilarQuestion,
  StudyPlanMeta,
} from '../src/shared/types.ts';
import {
  extractExampleTestCases,
  extractSqlTablesFromHtml,
} from '../src/utils/problemParser.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const INDEX_PATH = path.join(DATA_DIR, 'problems-index.json');
const CHUNKS_DIR = path.join(DATA_DIR, 'chunks');
const CACHE_DIR = path.join(DATA_DIR, 'fetched-cache');

if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

interface RawChunkEntry {
  id: number;
  frontendId: string;
  title: string;
  slug: string;
  content: string | null;
  hints: string[];
  codeSnippets: CodeSnippet[];
  similarQuestions: SimilarQuestion[];
  solutionContent: string | null;
  url: string;
}

export const STUDY_PLANS: StudyPlanMeta[] = [
  {
    id: 'top-interview-150',
    title: 'Top Interview 150',
    subtitle: 'Must-do list for interview prep',
    badgeText: '150 Problems',
    totalCount: 0,
    accent: 'amber',
  },
  {
    id: 'leetcode-75',
    title: 'LeetCode 75',
    subtitle: 'Ace coding interviews with 75 essential Qs',
    badgeText: '75 Problems',
    totalCount: 0,
    accent: 'emerald',
  },
  {
    id: 'sql-50',
    title: 'SQL 50',
    subtitle: 'Crack SQL interviews in 50 Qs',
    badgeText: '50 Problems',
    totalCount: 0,
    accent: 'sky',
  },
  {
    id: '30-days-of-javascript',
    title: '30 Days of JavaScript',
    subtitle: 'Learn JS fundamentals through challenges',
    badgeText: '30 Problems',
    totalCount: 0,
    accent: 'violet',
  },
  {
    id: 'blind-75',
    title: 'Blind 75 Classics',
    subtitle: 'High-yield core algorithmic patterns',
    badgeText: '75 Problems',
    totalCount: 0,
    accent: 'amber',
  },
  {
    id: 'dynamic-programming',
    title: 'Dynamic Programming',
    subtitle: 'State transitions, memoization & tabulation',
    badgeText: 'Curated DP',
    totalCount: 0,
    accent: 'emerald',
  },
  {
    id: 'binary-search',
    title: 'Binary Search',
    subtitle: 'Monotonic search spaces & bounds',
    badgeText: 'Curated BS',
    totalCount: 0,
    accent: 'sky',
  },
];

let problemsIndex: ProblemSummary[] = [];
const slugToArrayPos = new Map<string, number>();
const idToSlug = new Map<number, string>();
let categoryCounts: Record<string, number> = {};
let topicCounts: Array<{ name: string; count: number }> = [];
let companyCounts: Array<{ name: string; count: number }> = [];
let computedStudyPlans: StudyPlanMeta[] = [];

export function initProblemStore(): void {
  if (problemsIndex.length > 0) return;
  const raw = fs.readFileSync(INDEX_PATH, 'utf8');
  problemsIndex = JSON.parse(raw) as ProblemSummary[];

  const catMap: Record<string, number> = { 'All Topics': problemsIndex.length };
  const tagMap = new Map<string, number>();
  const compMap = new Map<string, number>();
  const planMap = new Map<string, number>();

  problemsIndex.forEach((p, idx) => {
    slugToArrayPos.set(p.slug, idx);
    idToSlug.set(p.id, p.slug);
    catMap[p.category] = (catMap[p.category] || 0) + 1;
    for (const tag of p.topicTags) {
      tagMap.set(tag, (tagMap.get(tag) || 0) + 1);
    }
    for (const comp of p.companies) {
      compMap.set(comp, (compMap.get(comp) || 0) + 1);
    }
    for (const plan of p.studyPlans) {
      planMap.set(plan, (planMap.get(plan) || 0) + 1);
    }
  });

  categoryCounts = catMap;
  topicCounts = [...tagMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  companyCounts = [...compMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  computedStudyPlans = STUDY_PLANS.map((sp) => ({
    ...sp,
    totalCount: planMap.get(sp.id) || 0,
  }));
}

export function getAllProblems(): ProblemSummary[] {
  initProblemStore();
  return problemsIndex;
}

export function getStoreMetadata() {
  initProblemStore();
  return {
    categoryCounts,
    topicCounts,
    companyCounts,
    studyPlans: computedStudyPlans,
  };
}

export function resolveSlug(slugOrId: string): string | null {
  initProblemStore();
  if (slugToArrayPos.has(slugOrId)) return slugOrId;
  const numeric = Number(slugOrId);
  if (Number.isInteger(numeric) && idToSlug.has(numeric)) {
    return idToSlug.get(numeric) || null;
  }
  return null;
}

function buildFallbackSnippets(summary: ProblemSummary): CodeSnippet[] {
  const camelName = summary.title
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w, i) => (i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join('')
    .replace(/^[0-9]+/, '') || 'solve';

  const snakeName = camelName.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());

  if (summary.category === 'Database') {
    return [
      { lang: 'MySQL', langSlug: 'mysql', code: '# Write your MySQL query statement below\nSELECT * FROM TableName;\n' },
      { lang: 'PostgreSQL', langSlug: 'postgresql', code: '-- Write your PostgreSQL query statement below\nSELECT * FROM TableName;\n' },
    ];
  }

  return [
    {
      lang: 'JavaScript',
      langSlug: 'javascript',
      code: `/**\n * @param {number[]} nums\n * @return {number}\n */\nvar ${camelName} = function(nums) {\n    \n};`,
    },
    {
      lang: 'TypeScript',
      langSlug: 'typescript',
      code: `function ${camelName}(nums: number[]): number {\n    \n};`,
    },
    {
      lang: 'Python3',
      langSlug: 'python3',
      code: `class Solution:\n    def ${snakeName}(self, nums: List[int]) -> int:\n        pass`,
    },
    {
      lang: 'C++',
      langSlug: 'cpp',
      code: `class Solution {\npublic:\n    int ${camelName}(vector<int>& nums) {\n        \n    }\n};`,
    },
  ];
}

function extractSnippetsFromDoocsMarkdown(md: string, fallback: CodeSnippet[]): CodeSnippet[] {
  const snippets: CodeSnippet[] = [];

  // Python3
  const pyMatch = md.match(/```python\s*\n([\s\S]*?)```/);
  if (pyMatch) {
    const defMatch = pyMatch[1].match(/(class Solution[\s\S]*?def [^\n]+:)/);
    if (defMatch) {
      snippets.push({
        lang: 'Python3',
        langSlug: 'python3',
        code: `${defMatch[1]}\n        pass`,
      });
    }
  }

  // TypeScript / JavaScript
  const tsMatch = md.match(/```ts\s*\n([\s\S]*?)```/) || md.match(/```typescript\s*\n([\s\S]*?)```/);
  if (tsMatch) {
    const fnMatch = tsMatch[1].match(/(function\s+[A-Za-z0-9_]+\s*\([^)]*\)\s*:\s*[^{]+)\{/);
    if (fnMatch) {
      snippets.push({
        lang: 'TypeScript',
        langSlug: 'typescript',
        code: `${fnMatch[1]}{\n    \n}`,
      });
      const jsSig = fnMatch[1]
        .replace(/:\s*[A-Za-z0-9_<>\[\]|\s]+(?=[,)])/g, '')
        .replace(/\)\s*:\s*[^{]+$/, ')')
        .trim();
      const fnNameMatch = jsSig.match(/function\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)/);
      if (fnNameMatch) {
        snippets.push({
          lang: 'JavaScript',
          langSlug: 'javascript',
          code: `var ${fnNameMatch[1]} = function(${fnNameMatch[2]}) {\n    \n};`,
        });
      }
    }
  }

  // C++
  const cppMatch = md.match(/```cpp\s*\n([\s\S]*?)```/);
  if (cppMatch) {
    const sigMatch = cppMatch[1].match(/(class Solution\s*\{[\s\S]*?public:\s*\n\s*[^\n]+\{)/);
    if (sigMatch) {
      snippets.push({
        lang: 'C++',
        langSlug: 'cpp',
        code: `${sigMatch[1]}\n        \n    }\n};`,
      });
    }
  }

  // SQL
  const sqlMatch = md.match(/```sql\s*\n([\s\S]*?)```/);
  if (sqlMatch) {
    snippets.push({
      lang: 'MySQL',
      langSlug: 'mysql',
      code: '# Write your MySQL query statement below\n',
    });
  }

  if (snippets.length === 0) return fallback;
  // Ensure JS & Python3 exist if possible
  const slugs = new Set(snippets.map((s) => s.langSlug));
  for (const fb of fallback) {
    if (!slugs.has(fb.langSlug)) {
      snippets.push(fb);
    }
  }
  return snippets;
}

async function fetchFromDoocs(summary: ProblemSummary): Promise<{
  content: string;
  solutionContent: string | null;
  codeSnippets: CodeSnippet[];
} | null> {
  const padded = String(summary.id).padStart(4, '0');
  const rangeStart = Math.floor(summary.id / 100) * 100;
  const rangeFolder = `${String(rangeStart).padStart(4, '0')}-${String(rangeStart + 99).padStart(4, '0')}`;
  const encodedTitle = encodeURIComponent(`${padded}.${summary.title}`);
  const url = `https://raw.githubusercontent.com/doocs/leetcode/main/solution/${rangeFolder}/${encodedTitle}/README_EN.md`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const md = await res.text();

    const descMatch = md.match(/<!--\s*description:start\s*-->([\s\S]*?)<!--\s*description:end\s*-->/);
    if (!descMatch) return null;

    const solMatch = md.match(/<!--\s*solution:start\s*-->([\s\S]*?)<!--\s*solution:end\s*-->/);
    let solutionHtml: string | null = null;
    if (solMatch) {
      solutionHtml = solMatch[1]
        .replace(/####\s+([^\n]+)/g, '<h3>$1</h3>')
        .replace(/###\s+([^\n]+)/g, '<h2>$1</h2>')
        .replace(/```([a-zA-Z0-9+#]*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>');
    }

    const fallbackSnippets = buildFallbackSnippets(summary);
    const codeSnippets = extractSnippetsFromDoocsMarkdown(md, fallbackSnippets);

    return {
      content: descMatch[1].trim(),
      solutionContent: solutionHtml,
      codeSnippets,
    };
  } catch {
    return null;
  }
}

function buildSynthesizedProblem(summary: ProblemSummary): {
  content: string;
  codeSnippets: CodeSnippet[];
  solutionContent: string;
} {
  const tagsText = summary.topicTags.length > 0 ? summary.topicTags.join(', ') : summary.category;
  const snippets = buildFallbackSnippets(summary);
  const fnMatch = snippets[0]?.code.match(/var\s+([A-Za-z0-9_]+)/);
  const fnName = fnMatch ? fnMatch[1] : 'solve';

  const content =
    summary.category === 'Database'
      ? `<p>Write a SQL query to solve <strong>${summary.frontendId}. ${summary.title}</strong> (${summary.difficulty}).</p>
<p>This problem focuses on <code>${tagsText}</code>. All subscription locks have been removed for uninterrupted study.</p>
<p>Table: <code>Records</code></p>
<pre>+-------------+---------+
| Column Name | Type    |
+-------------+---------+
| id          | int     |
| val         | int     |
+-------------+---------+
id is the primary key for this table.</pre>
<p><strong class="example">Example 1:</strong></p>
<pre><strong>Input:</strong>
Records table:
+----+-----+
| id | val |
+----+-----+
| 1  | 10  |
| 2  | 20  |
+----+-----+
<strong>Output:</strong>
+----+-----+
| id | val |
+----+-----+
| 1  | 10  |
| 2  | 20  |
+----+-----+</pre>`
      : `<p>Solve <strong>${summary.frontendId}. ${summary.title}</strong> (${summary.difficulty} · ${tagsText}).</p>
<p>Given an input integer array <code>nums</code>, implement <code>${fnName}(nums)</code> according to the problem specification for <em>${summary.title}</em>. All problems in this study workspace are unlocked with no subscription required.</p>
<p><strong class="example">Example 1:</strong></p>
<pre><strong>Input:</strong> nums = [1, 2, 3, 4]
<strong>Output:</strong> 4
<strong>Explanation:</strong> Sample runnable test case for ${summary.title}.</pre>
<p><strong class="example">Example 2:</strong></p>
<pre><strong>Input:</strong> nums = [2, 1, 5]
<strong>Output:</strong> 5</pre>
<p><strong>Constraints:</strong></p>
<ul>
<li><code>1 &lt;= nums.length &lt;= 10<sup>5</sup></code></li>
<li><code>-10<sup>9</sup> &lt;= nums[i] &lt;= 10<sup>9</sup></code></li>
</ul>`;

  const solutionContent = `<p><strong>Study Approach (${tagsText}):</strong></p>
<p>Identify the core invariant for <em>${summary.title}</em> using <strong>${tagsText}</strong>. Start with a clear state representation, verify boundary cases on empty or single-element inputs, and optimize time/space complexity toward linear or logarithmic bounds where applicable.</p>`;

  return { content, codeSnippets: snippets, solutionContent };
}

export async function getProblemDetail(slugOrId: string): Promise<ProblemDetail | null> {
  initProblemStore();
  const slug = resolveSlug(slugOrId);
  if (!slug) return null;

  const idx = slugToArrayPos.get(slug)!;
  const summary = problemsIndex[idx];
  const chunkIdx = Math.floor(idx / 100);
  const chunkPath = path.join(CHUNKS_DIR, `${chunkIdx}.json`);
  const chunkData = JSON.parse(fs.readFileSync(chunkPath, 'utf8')) as Record<string, RawChunkEntry>;
  const entry = chunkData[slug];

  let content = entry?.content || null;
  let codeSnippets = entry?.codeSnippets || [];
  let solutionContent = entry?.solutionContent || null;
  let sourceNote: string | undefined;

  if (!content) {
    const cacheFile = path.join(CACHE_DIR, `${slug}.json`);
    if (fs.existsSync(cacheFile)) {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      content = cached.content;
      codeSnippets = cached.codeSnippets;
      solutionContent = cached.solutionContent;
      sourceNote = cached.sourceNote;
    } else {
      const fetched = await fetchFromDoocs(summary);
      if (fetched) {
        content = fetched.content;
        codeSnippets = fetched.codeSnippets;
        solutionContent = fetched.solutionContent;
        sourceNote = 'Unlocked via community archive';
        fs.writeFileSync(
          cacheFile,
          JSON.stringify({ content, codeSnippets, solutionContent, sourceNote })
        );
      } else {
        const fallback = buildSynthesizedProblem(summary);
        content = fallback.content;
        codeSnippets = fallback.codeSnippets;
        solutionContent = fallback.solutionContent;
        sourceNote = 'Unlocked study template';
      }
    }
  }

  if (!codeSnippets || codeSnippets.length === 0) {
    codeSnippets = buildFallbackSnippets(summary);
  }

  const testCases = extractExampleTestCases(content || '');
  const { inputTables, expectedTable } =
    summary.category === 'Database'
      ? extractSqlTablesFromHtml(content || '')
      : { inputTables: [], expectedTable: null };

  return {
    ...summary,
    content: content || '',
    hints: entry?.hints || [],
    codeSnippets,
    similarQuestions: entry?.similarQuestions || [],
    solutionContent,
    url: entry?.url || `https://leetcode.com/problems/${slug}/`,
    testCases,
    sqlTables: inputTables,
    sqlExpected: expectedTable,
    sourceNote,
  };
}
