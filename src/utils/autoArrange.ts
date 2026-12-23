/**
 * Smart Paste & Auto-Arrange Formatter
 * Detects tabular data (Excel/TSV, CSV, Markdown pipes), bullet lists,
 * key:value pairs, and messy text, then formats them cleanly.
 */

function formatAlignedTable(rows: string[][]): string {
  if (!rows.length) return '';
  const colCount = Math.max(...rows.map((r) => r.length));
  const padded = rows.map((r) => {
    const copy = r.map((c) => c.trim());
    while (copy.length < colCount) copy.push('');
    return copy;
  });

  const widths = Array.from({ length: colCount }, (_, colIdx) =>
    Math.min(36, Math.max(3, ...padded.map((r) => r[colIdx].length)))
  );

  const sep = '+-' + widths.map((w) => '-'.repeat(w)).join('-+-') + '-+';
  const formatRow = (r: string[]) =>
    '| ' + r.map((cell, i) => cell.padEnd(widths[i], ' ')).join(' | ') + ' |';

  const lines = [sep, formatRow(padded[0]), sep];
  for (let i = 1; i < padded.length; i++) {
    lines.push(formatRow(padded[i]));
  }
  lines.push(sep);
  return lines.join('\n');
}

function tryParseTable(text: string): string[][] | null {
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) return null;

  // 1. Tab-separated (Excel / Google Sheets copy)
  if (rawLines.every((l) => l.includes('\t'))) {
    return rawLines.map((l) => l.split('\t'));
  }

  // 2. Pipe-separated (Markdown table)
  if (rawLines.filter((l) => l.includes('|')).length >= 2) {
    const cleaned = rawLines.filter((l) => !/^\|?[\s:-]+\|[\s|:-]*$/.test(l.trim()));
    return cleaned.map((l) =>
      l
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim())
    );
  }

  // 3. Consistent CSV (at least 2 columns)
  const commaCounts = rawLines.map((l) => (l.match(/,/g) || []).length);
  if (commaCounts[0] >= 1 && commaCounts.every((c) => c === commaCounts[0])) {
    return rawLines.map((l) => l.split(',').map((c) => c.trim()));
  }

  return null;
}

export function autoArrangeText(input: string): { text: string; kind: 'table' | 'list' | 'clean' } {
  if (!input || !input.trim()) return { text: input, kind: 'clean' };

  const tableRows = tryParseTable(input);
  if (tableRows && tableRows.length >= 2) {
    return { text: formatAlignedTable(tableRows), kind: 'table' };
  }

  const lines = input.split(/\r?\n/);

  // Normalize bullets / numbered lists
  const listCount = lines.filter((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l)).length;
  if (listCount >= 2) {
    let idx = 1;
    const isNumbered = lines.filter((l) => /^\s*\d+[.)]\s+/.test(l)).length >= listCount / 2;
    const out = lines
      .map((l) => {
        const t = l.trim();
        if (!t) return '';
        if (/^([-*•]|\d+[.)])\s+/.test(t)) {
          const body = t.replace(/^([-*•]|\d+[.)])\s+/, '').trim();
          return isNumbered ? `${idx++}. ${body}` : `• ${body}`;
        }
        return t;
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { text: out, kind: 'list' };
  }

  // Clean general messy spacing
  const cleaned = lines
    .map((l) => l.replace(/[ \t]{2,}/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { text: cleaned, kind: 'clean' };
}
