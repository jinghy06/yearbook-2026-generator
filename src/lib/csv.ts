import { DataImportError, type ImportIssue } from './errors';

export interface CsvRecord {
  values: Record<string, string>;
  rowNumber: number;
}

export function parseCsvRows(text: string): string[][] {
  const source = text.startsWith('\uFEFF') ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let afterQuote = false;
  let fieldTouched = false;
  let rowTouched = false;
  let line = 1;
  let rowStartLine = 1;

  const pushRow = () => {
    if (rowTouched || row.length > 0 || field.length > 0) {
      row.push(field);
      rows.push(row);
    }
    row = [];
    field = '';
    fieldTouched = false;
    rowTouched = false;
    afterQuote = false;
  };

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          afterQuote = true;
        }
      } else {
        if (ch === '\n') line += 1;
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field === '' && !fieldTouched) {
      inQuotes = true;
      fieldTouched = true;
      rowTouched = true;
      continue;
    }
    if (afterQuote) {
      if (ch === ',') {
        row.push(field);
        field = '';
        fieldTouched = false;
        afterQuote = false;
        rowTouched = true;
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && source[i + 1] === '\n') i += 1;
        pushRow();
        line += 1;
        rowStartLine = line;
        continue;
      }
      if (ch === ' ' || ch === '\t') continue;
      throw new DataImportError([{ path: `line[${line}]`, message: `第 ${line} 行：闭引号后存在意外字符「${ch}」` }]);
    }

    if (ch === ',') {
      row.push(field);
      field = '';
      fieldTouched = false;
      rowTouched = true;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      pushRow();
      line += 1;
      rowStartLine = line;
      continue;
    }
    if (ch === '"') {
      throw new DataImportError([{ path: `line[${line}]`, message: `第 ${line} 行：字段中间出现未转义引号` }]);
    }
    field += ch;
    fieldTouched = true;
    rowTouched = true;
  }

  if (inQuotes) {
    throw new DataImportError([
      { path: `rows[${rowStartLine}]`, message: `第 ${rowStartLine} 行起存在未闭合引号` },
    ]);
  }
  pushRow();

  if (rows.length === 0) {
    throw new DataImportError([{ path: 'csv', message: 'CSV 为空，缺少表头' }]);
  }
  const width = rows[0].length;
  const issues: ImportIssue[] = [];
  rows.forEach((r, index) => {
    if (r.length !== width) {
      issues.push({
        path: `rows[${index + 1}]`,
        message: `第 ${index + 1} 行列数为 ${r.length}，与表头列数 ${width} 不一致`,
      });
    }
  });
  if (issues.length > 0) throw new DataImportError(issues);
  return rows;
}

export function parseCsvRecords(text: string, requiredColumns: readonly string[]): CsvRecord[] {
  const rows = parseCsvRows(text);
  const headers = rows[0].map((h) => h.trim());
  const duplicateHeaders = headers.filter((h, i) => headers.indexOf(h) !== i);
  if (duplicateHeaders.length > 0) {
    throw new DataImportError([
      { path: 'header', message: `表头列重复：${[...new Set(duplicateHeaders)].join(', ')}` },
    ]);
  }
  const missing = requiredColumns.filter((col) => !headers.includes(col));
  if (missing.length > 0) {
    throw new DataImportError([
      { path: 'header', message: `缺少必需列：${missing.join(', ')}` },
    ]);
  }

  return rows.slice(1).map((cells, index) => {
    const values: Record<string, string> = {};
    headers.forEach((header, colIndex) => {
      values[header] = cells[colIndex] ?? '';
    });
    return { values, rowNumber: index + 2 };
  });
}
