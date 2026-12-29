export const EXIT_CODES = {
  OK: 0,
  FAILURE: 1,
  USAGE: 2,
  DATA: 3,
  VALIDATION: 4,
  DEPENDENCY: 5,
} as const;

export class CliError extends Error {
  readonly exitCode: number;
  readonly code: string;
  readonly issues?: Array<{ path: string; message: string }>;

  constructor(
    exitCode: number,
    code: string,
    message: string,
    issues?: Array<{ path: string; message: string }>,
  ) {
    super(message);
    this.name = 'CliError';
    this.exitCode = exitCode;
    this.code = code;
    this.issues = issues;
  }
}
