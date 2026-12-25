export interface ImportIssue {
  path: string;
  message: string;
}

export class DataImportError extends Error {
  readonly issues: ImportIssue[];

  constructor(issues: ImportIssue[] | string, message?: string) {
    const normalized = typeof issues === 'string' ? [{ path: message ?? 'root', message: issues }] : issues;
    const summary = normalized.map((issue) => `- ${issue.path}: ${issue.message}`).join('\n');
    super(`导入失败（${normalized.length} 项）：\n${summary}`);
    this.name = 'DataImportError';
    this.issues = normalized;
  }
}
