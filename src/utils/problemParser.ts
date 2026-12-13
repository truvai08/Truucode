import type {
  CodeSnippet,
  ParsedTestCase,
  ProblemFilterQuery,
  ProblemSummary,
  SqlTableData,
} from '../shared/types.ts';

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}

export function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ''));
}

/**
 * Splits `nums = [2,7,11,15], target = 9` or `s = "a, b", k = 2` cleanly
 * without breaking inside brackets, braces, parentheses, or string quotes.
 */
export function splitTopLevelAssignments(rawInput: string): Array<{ name: string; value: string }> {
  const cleaned = rawInput.trim().replace(/\r\n/g, '\n');
  if (!cleaned) return [];

  const parts: string[] = [];
  let current = '';
  let depthBracket = 0;
  let depthBrace = 0;
  let depthParen = 0;
  let inQuote: '"' | "'" | null = null;
  let escapeNext = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escapeNext) {
      current += ch;
      escapeNext = false;
      continue;
    }
    if (ch === '\\' && inQuote) {
      current += ch;
      escapeNext = true;
      continue;
    }
    if ((ch === '"' || ch === "'") && !inQuote) {
      inQuote = ch;
      current += ch;
      continue;
    }
    if (ch === inQuote) {
      inQuote = null;
      current += ch;
      continue;
    }
    if (!inQuote) {
      if (ch === '[') depthBracket++;
      else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
      else if (ch === '{') depthBrace++;
      else if (ch === '}') depthBrace = Math.max(0, depthBrace - 1);
      else if (ch === '(') depthParen++;
      else if (ch === ')') depthParen = Math.max(0, depthParen - 1);

      const atTop = depthBracket === 0 && depthBrace === 0 && depthParen === 0;
      if (atTop && (ch === ',' || ch === '\n')) {
        // Check if the remainder looks like a new assignment `ident =` or if we split anyway
        const rest = cleaned.slice(i + 1).trim();
        if (ch === '\n' || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(rest)) {
          if (current.trim()) parts.push(current.trim());
          current = '';
          continue;
        }
      }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());

  const params: Array<{ name: string; value: string }> = [];
  for (let idx = 0; idx < parts.length; idx++) {
    const part = parts[idx];
    const eqIdx = part.indexOf('=');
    if (eqIdx > 0) {
      const candidateName = part.slice(0, eqIdx).trim();
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(candidateName)) {
        params.push({ name: candidateName, value: part.slice(eqIdx + 1).trim() });
        continue;
      }
    }
    params.push({ name: `arg${idx + 1}`, value: part });
  }
  return params;
}

export function htmlToStructuredText(html: string): string {
  const withNewlines = html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|pre|li|tr|h[1-6])>/gi, '\n');
  return decodeHtmlEntities(withNewlines.replace(/<[^>]+>/g, ''))
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ');
}

export function extractExampleTestCases(htmlContent: string): ParsedTestCase[] {
  if (!htmlContent) return [];

  const cases: ParsedTestCase[] = [];
  const text = htmlToStructuredText(htmlContent);

  // Split by Example headers or match Input:/Output: blocks directly
  const blockRegex =
    /Input:\s*([\s\S]*?)\n+\s*Output:\s*([^\n]+(?:\n(?!\s*(?:Explanation:|Example\s+\d+:|Constraints:|Follow[- ]up:|Input:|Note:))[^\n]+)*)(?:\n+\s*Explanation:\s*([\s\S]*?))?(?=\n+\s*(?:Example\s+\d+:|Constraints:|Follow[- ]up:|Input:|Note:|$))/gi;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(text)) !== null) {
    const rawInput = match[1].trim();
    const expectedOutput = match[2].trim();
    const explanation = match[3] ? match[3].trim() : undefined;

    // Skip ASCII SQL table blocks (handled by extractSqlTablesFromHtml)
    if (rawInput.includes('+--') || expectedOutput.includes('+--')) {
      continue;
    }
    if (!rawInput || !expectedOutput) continue;

    const params = splitTopLevelAssignments(rawInput);
    cases.push({
      id: `case-${cases.length + 1}`,
      rawInput,
      params,
      expectedOutput,
      explanation,
    });
  }

  return cases;
}

/**
 * Parses ASCII SQL tables from Database problems like:
 * Table: Person
 * +-------------+---------+
 * | Column Name | Type    |
 * ...
 * Input:
 * Person table:
 * +----------+----------+-----------+
 * | personId | lastName | firstName |
 * +----------+----------+-----------+
 * | 1        | Wang     | Allen     |
 */
export function extractSqlTablesFromHtml(htmlContent: string): {
  inputTables: SqlTableData[];
  expectedTable: SqlTableData | null;
} {
  if (!htmlContent) return { inputTables: [], expectedTable: null };

  const preBlocks: string[] = [];
  const preRegex = /<pre[^>]*>([\s\S]*?)<\/pre>/gi;
  let m: RegExpExecArray | null;
  while ((m = preRegex.exec(htmlContent)) !== null) {
    preBlocks.push(stripHtmlTags(m[1]).replace(/\r\n/g, '\n'));
  }

  const inputTables: SqlTableData[] = [];
  let expectedTable: SqlTableData | null = null;

  for (const block of preBlocks) {
    if (!/Input:/i.test(block) && !/Output:/i.test(block)) continue;

    const outputSplit = block.split(/\n\s*Output:\s*\n?/i);
    const inputSection = outputSplit[0] || '';
    const outputSection = outputSplit[1] || '';

    const parseTablesInSection = (section: string): SqlTableData[] => {
      const lines = section.split('\n');
      const tables: SqlTableData[] = [];
      let currentName = 'Result';
      let i = 0;
      while (i < lines.length) {
        const line = lines[i].trim();
        const nameMatch = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+table:/i);
        if (nameMatch) {
          currentName = nameMatch[1];
          i++;
          continue;
        }
        if (line.startsWith('+--') && i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
          const headerLine = lines[i + 1].trim();
          const columns = headerLine
            .split('|')
            .slice(1, -1)
            .map((c) => c.trim());
          // Skip header separator line (+--+)
          let j = i + 2;
          if (j < lines.length && lines[j].trim().startsWith('+--')) j++;
          const rows: string[][] = [];
          while (j < lines.length) {
            const rowLine = lines[j].trim();
            if (rowLine.startsWith('+--')) {
              j++;
              break;
            }
            if (rowLine.startsWith('|')) {
              const cells = rowLine
                .split('|')
                .slice(1, -1)
                .map((c) => c.trim());
              if (cells.length === columns.length) {
                rows.push(cells);
              }
            }
            j++;
          }
          if (columns.length > 0) {
            tables.push({ tableName: currentName, columns, rows });
          }
          i = j;
          continue;
        }
        i++;
      }
      return tables;
    };

    const parsedInputs = parseTablesInSection(inputSection);
    if (parsedInputs.length > 0 && inputTables.length === 0) {
      inputTables.push(...parsedInputs);
    }
    if (outputSection && !expectedTable) {
      const parsedOutputs = parseTablesInSection(outputSection);
      if (parsedOutputs.length > 0) {
        expectedTable = parsedOutputs[0];
      }
    }
  }

  return { inputTables, expectedTable };
}

export interface DetectedSignature {
  kind: 'function' | 'class';
  name: string;
  params: string[];
  usesListNode: boolean;
  usesTreeNode: boolean;
}

export function detectSignatureFromSnippets(snippets: CodeSnippet[]): DetectedSignature {
  const js = snippets.find((s) => s.langSlug === 'javascript')?.code || '';
  const ts = snippets.find((s) => s.langSlug === 'typescript')?.code || '';
  const py = snippets.find((s) => s.langSlug === 'python3')?.code || '';

  const combined = js + '\n' + ts + '\n' + py;
  const usesListNode = /\bListNode\b/.test(combined);
  const usesTreeNode = /\bTreeNode\b/.test(combined);

  // Check JS `var fnName = function(a, b)` or `function fnName(a, b)`
  const jsVarMatch = js.match(/var\s+([A-Za-z0-9_]+)\s*=\s*function\s*\(([^)]*)\)/);
  if (jsVarMatch) {
    const name = jsVarMatch[1];
    const params = jsVarMatch[2]
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    // Check if prototype methods exist -> class design problem (like LRUCache)
    const protoMatch = js.match(new RegExp(`${name}\\.prototype\\.([A-Za-z0-9_]+)`));
    if (protoMatch) {
      return { kind: 'class', name, params, usesListNode, usesTreeNode };
    }
    return { kind: 'function', name, params, usesListNode, usesTreeNode };
  }

  // Check TS `function fnName(a: type, b: type): ret`
  const tsFnMatch = ts.match(/function\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)/);
  if (tsFnMatch) {
    const name = tsFnMatch[1];
    const params = tsFnMatch[2]
      .split(',')
      .map((p) => p.split(':')[0].trim())
      .filter(Boolean);
    return { kind: 'function', name, params, usesListNode, usesTreeNode };
  }

  // Check TS/JS `class ClassName`
  const classMatch = (ts || js).match(/class\s+([A-Za-z0-9_]+)/);
  if (classMatch) {
    return { kind: 'class', name: classMatch[1], params: [], usesListNode, usesTreeNode };
  }

  // Fallback Python `def fnName(self, a: ..., b: ...)`
  const pyFnMatch = py.match(/def\s+([A-Za-z0-9_]+)\s*\(\s*self\s*,?\s*([^)]*)\)/);
  if (pyFnMatch && pyFnMatch[1] !== '__init__') {
    const name = pyFnMatch[1];
    const params = pyFnMatch[2]
      .split(',')
      .map((p) => p.split(':')[0].split('=')[0].trim())
      .filter(Boolean);
    return { kind: 'function', name, params, usesListNode, usesTreeNode };
  }

  return { kind: 'function', name: 'solve', params: [], usesListNode, usesTreeNode };
}

export function normalizeValueForComparison(val: unknown): unknown {
  if (val === undefined) return null;
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return 'NaN';
    return Math.round(val * 1e6) / 1e6;
  }
  if (Array.isArray(val)) {
    return val.map(normalizeValueForComparison);
  }
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(obj).sort()) {
      sorted[k] = normalizeValueForComparison(obj[k]);
    }
    return sorted;
  }
  return val;
}

export function safeJsonParse(raw: string): { ok: true; value: unknown } | { ok: false } {
  const trimmed = raw.trim();
  if (trimmed === 'true') return { ok: true, value: true };
  if (trimmed === 'false') return { ok: true, value: false };
  if (trimmed === 'null' || trimmed === 'None') return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    // Try replacing Python-style True/False/None or single quotes
    try {
      const normalized = trimmed
        .replace(/\bTrue\b/g, 'true')
        .replace(/\bFalse\b/g, 'false')
        .replace(/\bNone\b/g, 'null')
        .replace(/'/g, '"');
      return { ok: true, value: JSON.parse(normalized) };
    } catch {
      return { ok: false };
    }
  }
}

export function compareExecutionOutputs(
  actual: unknown,
  expectedRaw: string,
  options?: { allowUnorderedArray?: boolean }
): boolean {
  const parsedExpected = safeJsonParse(expectedRaw);
  if (!parsedExpected.ok) {
    return String(actual).trim() === expectedRaw.trim();
  }

  const normActual = normalizeValueForComparison(actual);
  const normExpected = normalizeValueForComparison(parsedExpected.value);

  if (JSON.stringify(normActual) === JSON.stringify(normExpected)) {
    return true;
  }

  if (
    options?.allowUnorderedArray &&
    Array.isArray(normActual) &&
    Array.isArray(normExpected) &&
    normActual.length === normExpected.length
  ) {
    const aSorted = [...normActual].map((x) => JSON.stringify(x)).sort();
    const eSorted = [...normExpected].map((x) => JSON.stringify(x)).sort();
    return JSON.stringify(aSorted) === JSON.stringify(eSorted);
  }

  return false;
}

const DIFFICULTY_RANK: Record<string, number> = {
  Easy: 1,
  Medium: 2,
  Hard: 3,
};

export function filterAndSortProblems(
  allProblems: ProblemSummary[],
  query: ProblemFilterQuery,
  solvedSet: Set<string>,
  attemptedSet: Set<string>,
  customListSlugs?: Set<string>
): ProblemSummary[] {
  const search = (query.search || '').trim().toLowerCase();
  const category = query.category && query.category !== 'All Topics' ? query.category : '';
  const difficulty = query.difficulty && query.difficulty !== 'All' ? query.difficulty : '';
  const status = query.status && query.status !== 'All' ? query.status.toLowerCase() : '';
  const tag = query.tag || '';
  const studyPlan = query.studyPlan || '';
  const company = query.company || '';

  const filtered = allProblems.filter((p) => {
    if (category && p.category !== category) return false;
    if (difficulty && p.difficulty !== difficulty) return false;
    if (tag && !p.topicTags.includes(tag)) return false;
    if (studyPlan && !p.studyPlans.includes(studyPlan)) return false;
    if (company && !p.companies.includes(company)) return false;
    if (customListSlugs && !customListSlugs.has(p.slug)) return false;

    if (status) {
      const isSolved = solvedSet.has(p.slug);
      const isAttempted = !isSolved && attemptedSet.has(p.slug);
      if (status === 'solved' && !isSolved) return false;
      if (status === 'attempted' && !isAttempted) return false;
      if (status === 'todo' && (isSolved || isAttempted)) return false;
    }

    if (search) {
      const idMatch = p.frontendId.toLowerCase() === search || p.frontendId.includes(search);
      const titleMatch = p.title.toLowerCase().includes(search);
      const slugMatch = p.slug.includes(search);
      const tagMatch = p.topicTags.some((t) => t.toLowerCase().includes(search));
      if (!idMatch && !titleMatch && !slugMatch && !tagMatch) return false;
    }

    return true;
  });

  const sortBy = query.sortBy || 'id';
  const sortDir = query.sortDir === 'desc' ? -1 : 1;

  filtered.sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'id') {
      cmp = a.id - b.id;
    } else if (sortBy === 'acRate') {
      cmp = a.acRate - b.acRate;
    } else if (sortBy === 'difficulty') {
      cmp = (DIFFICULTY_RANK[a.difficulty] || 2) - (DIFFICULTY_RANK[b.difficulty] || 2);
    } else if (sortBy === 'likes') {
      cmp = a.likes - b.likes;
    } else if (sortBy === 'frequency') {
      cmp = a.frequency - b.frequency;
    }
    return cmp * sortDir;
  });

  return filtered;
}
