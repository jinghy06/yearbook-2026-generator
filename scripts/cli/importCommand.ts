import { readFileSync } from 'node:fs';
import type { YearbookData } from '../../src/types/yearbook';
import { parseCsvRows } from '../../src/lib/csv';
import {
  DataImportError,
  parseAgentEventsCsv,
  parseGitCommitsCsv,
  parseTransactionsCsv,
  validateYearbookData,
} from '../../src/lib/import';
import { EXIT_CODES, CliError } from './exitCodes';
import { recordProtectedSource, writeYearbookAtomic, type WorkspacePaths } from './workspace';

export type ImportType = 'transactions' | 'agent' | 'commits' | 'project';

interface ImportSpec {
  collection: 'transactions' | 'agentEvents' | 'gitCommits' | 'projects';
  idKey: 'id' | 'sha';
  sourceKind?: 'bill' | 'agent' | 'git';
  csvParser?: (text: string) => unknown[];
  jsonKeys: string[];
}

const SPECS: Record<ImportType, ImportSpec> = {
  transactions: {
    collection: 'transactions',
    idKey: 'id',
    sourceKind: 'bill',
    csvParser: parseTransactionsCsv,
    jsonKeys: ['transactions'],
  },
  agent: {
    collection: 'agentEvents',
    idKey: 'id',
    sourceKind: 'agent',
    csvParser: parseAgentEventsCsv,
    jsonKeys: ['agentEvents', 'agent'],
  },
  commits: {
    collection: 'gitCommits',
    idKey: 'sha',
    sourceKind: 'git',
    csvParser: parseGitCommitsCsv,
    jsonKeys: ['gitCommits', 'commits'],
  },
  project: {
    collection: 'projects',
    idKey: 'id',
    jsonKeys: ['projects'],
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function dedupeCsvRows(text: string, idKey: string): string {
  const rows = parseCsvRows(text);
  const headers = rows[0].map((h) => h.trim());
  const index = headers.indexOf(idKey);
  if (index < 0 || rows.length <= 2) return text;
  const seen = new Set<string>();
  const kept: string[][] = [rows[0]];
  for (const row of rows.slice(1)) {
    const key = row[index];
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(row);
  }
  if (kept.length === rows.length) return text;
  return kept.map((row) => row.map(csvEscape).join(',')).join('\n');
}

function extractJsonItems(parsed: unknown, spec: ImportSpec, type: ImportType): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (isRecord(parsed)) {
    for (const key of spec.jsonKeys) {
      if (Array.isArray(parsed[key])) return parsed[key] as unknown[];
    }
    if (type === 'project' && typeof parsed.id === 'string') return [parsed];
  }
  throw new CliError(
    EXIT_CODES.DATA,
    'IMPORT_FORMAT',
    `project/JSON 导入需要数组${type === 'project' ? '、单个 Project 对象或 { projects: [...] }' : `或包含 ${spec.jsonKeys.join('/')} 数组的对象`}`,
  );
}

function extractId(item: unknown, idKey: string): string | undefined {
  if (!isRecord(item)) return undefined;
  const value = item[idKey];
  return typeof value === 'string' ? value : undefined;
}

export function runImportCommand(
  paths: WorkspacePaths,
  typeInput: string,
  fileInput: string,
  data: YearbookData,
): Record<string, unknown> {
  if (!(typeInput in SPECS)) {
    throw new CliError(EXIT_CODES.USAGE, 'INVALID_IMPORT_TYPE', `不支持的 --type：${typeInput}（可选 transactions | agent | commits | project）`);
  }
  const type = typeInput as ImportType;
  const spec = SPECS[type];

  let rawText: string;
  try {
    rawText = readFileSync(fileInput, 'utf8');
  } catch (error) {
    throw new CliError(
      EXIT_CODES.FAILURE,
      'SOURCE_FILE_UNREADABLE',
      `无法只读读取源文件 ${fileInput}：${error instanceof Error ? error.message : String(error)}`,
    );
  }

  try {
    const cleanText = rawText.startsWith('\uFEFF') ? rawText.slice(1) : rawText;
    const trimmed = cleanText.trim();
    const asJson = type === 'project' || fileInput.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{');
    let parsedItems: unknown[];
    let receivedCount: number;

    if (asJson) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(cleanText);
      } catch (error) {
        throw new CliError(EXIT_CODES.DATA, 'IMPORT_JSON_SYNTAX', `JSON 语法错误：${error instanceof Error ? error.message : String(error)}`);
      }
      const items = extractJsonItems(parsed, spec, type);
      receivedCount = items.length;
      const seen = new Set<string>();
      parsedItems = [];
      for (const item of items) {
        const key = extractId(item, spec.idKey);
        if (key !== undefined) {
          if (seen.has(key)) continue;
          seen.add(key);
        }
        parsedItems.push(item);
      }
    } else {
      const dedupedCsv = dedupeCsvRows(rawText, spec.idKey);
      parsedItems = spec.csvParser!(dedupedCsv);
      receivedCount = parseCsvRows(rawText).length - 1;
    }

    const existing = (data[spec.collection] as unknown[]) ?? [];
    const existingKeys = new Set<string>();
    for (const item of existing) {
      const key = extractId(item, spec.idKey);
      if (key !== undefined) existingKeys.add(key);
    }

    const toAdd: unknown[] = [];
    for (const item of parsedItems) {
      const key = extractId(item, spec.idKey);
      if (key !== undefined && existingKeys.has(key)) continue;
      toAdd.push(item);
      if (key !== undefined) existingKeys.add(key);
    }

    const now = new Date().toISOString();
    const sources = data.sources.map((s) =>
      spec.sourceKind && s.kind === spec.sourceKind && toAdd.length > 0 ? { ...s, connected: true } : s,
    );
    const candidate: YearbookData = {
      ...data,
      updatedAt: now,
      sources,
      [spec.collection]: [...existing, ...toAdd],
    };
    const check = validateYearbookData(candidate);
    if (!check.ok) {
      throw new DataImportError(check.issues);
    }

    recordProtectedSource(paths, fileInput);
    if (toAdd.length > 0) writeYearbookAtomic(paths, check.data);
    const skippedDuplicates = receivedCount - toAdd.length;
    return {
      type,
      collection: spec.collection,
      file: fileInput,
      received: receivedCount,
      added: toAdd.length,
      skippedDuplicates,
      total: check.data[spec.collection].length,
    };
  } catch (error) {
    if (error instanceof CliError) throw error;
    if (error instanceof DataImportError) {
      throw new CliError(EXIT_CODES.DATA, 'IMPORT_FAILED', error.message, error.issues);
    }
    throw new CliError(
      EXIT_CODES.DATA,
      'IMPORT_FAILED',
      `导入失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
