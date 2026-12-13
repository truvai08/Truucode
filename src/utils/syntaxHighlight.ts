export type TokenType =
  | 'plain'
  | 'comment'
  | 'string'
  | 'keyword'
  | 'type'
  | 'number'
  | 'function'
  | 'operator';

export interface SyntaxToken {
  type: TokenType;
  value: string;
}

const COMMON_KEYWORDS = new Set([
  'var', 'let', 'const', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
  'switch', 'case', 'break', 'continue', 'default', 'try', 'catch', 'finally',
  'throw', 'new', 'typeof', 'instanceof', 'in', 'of', 'async', 'await', 'export',
  'import', 'from', 'class', 'extends', 'super', 'this', 'static', 'public',
  'private', 'protected', 'virtual', 'override', 'const_cast', 'using', 'namespace',
  'struct', 'enum', 'typedef', 'template', 'typename', 'sizeof', 'auto', 'inline',
  'def', 'elif', 'pass', 'lambda', 'yield', 'with', 'as', 'assert', 'del', 'global',
  'nonlocal', 'raise', 'except', 'and', 'or', 'not', 'is', 'fn', 'mut', 'pub',
  'impl', 'trait', 'match', 'loop', 'mod', 'use', 'func', 'package', 'defer', 'go',
  'select', 'range', 'type', 'interface',
]);

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL',
  'CROSS', 'ON', 'AS', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'LIKE', 'BETWEEN',
  'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC', 'LIMIT', 'OFFSET', 'DISTINCT',
  'UNION', 'ALL', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'WITH', 'OVER',
  'PARTITION', 'ROW_NUMBER', 'RANK', 'DENSE_RANK', 'COUNT', 'SUM', 'AVG', 'MIN',
  'MAX', 'COALESCE', 'IFNULL', 'CAST', 'CREATE', 'INSERT', 'UPDATE', 'DELETE',
  'INTO', 'VALUES', 'SET', 'EXISTS',
]);

const BUILTIN_TYPES_AND_LITERALS = new Set([
  'true', 'false', 'null', 'undefined', 'NaN', 'Infinity', 'True', 'False', 'None',
  'nullptr', 'int', 'long', 'double', 'float', 'bool', 'boolean', 'char', 'string',
  'str', 'void', 'number', 'any', 'unknown', 'never', 'vector', 'unordered_map',
  'unordered_set', 'map', 'set', 'pair', 'queue', 'stack', 'deque', 'List', 'Dict',
  'Set', 'Tuple', 'Optional', 'Any', 'Map', 'Array', 'Math', 'Object', 'String',
  'Number', 'Boolean', 'console', 'print', 'len', 'range', 'enumerate', 'self',
  'Solution', 'ListNode', 'TreeNode', 'Node',
]);

export function tokenizeCode(code: string, langSlug = 'javascript'): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  const isHashCommentLang =
    langSlug === 'python3' ||
    langSlug === 'python' ||
    langSlug === 'pythondata' ||
    langSlug === 'bash' ||
    langSlug === 'mysql' ||
    langSlug === 'ruby';
  const isSql = langSlug === 'mysql' || langSlug === 'postgresql' || langSlug === 'mssql' || langSlug === 'oraclesql';

  let i = 0;
  const n = code.length;

  const pushToken = (type: TokenType, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === type) {
      prev.value += value;
    } else {
      tokens.push({ type, value });
    }
  };

  while (i < n) {
    const ch = code[i];
    const next = code[i + 1];

    // Line comments: //, #, -- (SQL)
    if (
      (ch === '/' && next === '/') ||
      (isHashCommentLang && ch === '#') ||
      (isSql && ch === '-' && next === '-')
    ) {
      let end = code.indexOf('\n', i);
      if (end === -1) end = n;
      pushToken('comment', code.slice(i, end));
      i = end;
      continue;
    }

    // Block comments: /* ... */
    if (ch === '/' && next === '*') {
      const closeIdx = code.indexOf('*/', i + 2);
      const end = closeIdx === -1 ? n : closeIdx + 2;
      pushToken('comment', code.slice(i, end));
      i = end;
      continue;
    }

    // Strings: "...", '...', `...`
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < n) {
        if (code[j] === '\\') {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j++;
          break;
        }
        if (code[j] === '\n' && quote !== '`') {
          break;
        }
        j++;
      }
      pushToken('string', code.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(code[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxXoObB._]/.test(code[j])) j++;
      pushToken('number', code.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers / Keywords / Types / Functions
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(code[j])) j++;
      const word = code.slice(i, j);

      // Look ahead for '(' to detect function call/declaration
      let k = j;
      while (k < n && code[k] === ' ') k++;
      const followedByParen = code[k] === '(';

      if (isSql && SQL_KEYWORDS.has(word.toUpperCase())) {
        pushToken('keyword', word);
      } else if (COMMON_KEYWORDS.has(word)) {
        pushToken('keyword', word);
      } else if (BUILTIN_TYPES_AND_LITERALS.has(word)) {
        pushToken('type', word);
      } else if (followedByParen) {
        pushToken('function', word);
      } else {
        pushToken('plain', word);
      }
      i = j;
      continue;
    }

    // Operators & punctuation
    if (/[+\-*/%=<>!&|^~?:{}()[\];,.]/.test(ch)) {
      pushToken('operator', ch);
      i++;
      continue;
    }

    // Whitespace / other
    pushToken('plain', ch);
    i++;
  }

  return tokens;
}
