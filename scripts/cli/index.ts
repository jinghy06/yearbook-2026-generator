#!/usr/bin/env node
import { EXIT_CODES, CliError } from './exitCodes';
import {
  detectCommandFromArgv,
  executeCli,
  getServeHelpText,
  isJsonRequested,
  parseArgs,
  resolveServeOptions,
} from './runner';
import { startPreviewServer } from './serve';

function assertNodeVersion(): void {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 20 || (major === 20 && minor < 19)) {
    throw new CliError(
      EXIT_CODES.FAILURE,
      'NODE_VERSION_UNSUPPORTED',
      `需要 Node.js >=20.19.0，当前为 ${process.versions.node}`,
    );
  }
}

async function runServe(argv: string[], json: boolean): Promise<void> {
  let running: Awaited<ReturnType<typeof startPreviewServer>> | undefined;
  try {
    assertNodeVersion();
    const parsed = parseArgs(argv);
    if (parsed.flags.help === true) {
      const help = getServeHelpText();
      if (json) process.stdout.write(`${JSON.stringify({ ok: true, command: 'serve', help })}\n`);
      else process.stdout.write(`${help}\n`);
      return;
    }

    const { paths, port } = resolveServeOptions(argv);
    running = await startPreviewServer({ dir: paths.dir, port });
    const payload = {
      ok: true,
      command: 'serve',
      host: running.host,
      port: running.port,
      url: running.url,
      dir: paths.dir,
    };
    if (json) process.stdout.write(`${JSON.stringify(payload)}\n`);
    else process.stdout.write(`本地预览已启动（仅监听 127.0.0.1）：${running.url}\n按 Ctrl+C 停止。\n`);

    let closing = false;
    const shutdown = () => {
      if (closing || !running) return;
      closing = true;
      void running.close().then(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    if (running) await running.close();
    const code = error instanceof CliError ? error.exitCode : EXIT_CODES.FAILURE;
    const message = error instanceof Error ? error.message : String(error);
    const errCode = error instanceof CliError ? error.code : 'SERVE_FAILED';
    if (json) {
      process.stdout.write(`${JSON.stringify({ ok: false, command: 'serve', error: { code: errCode, message } })}\n`);
    } else {
      process.stderr.write(`错误 [${errCode}]：${message}\n`);
    }
    process.exitCode = code;
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const json = isJsonRequested(argv);
  if (detectCommandFromArgv(argv) === 'serve') {
    await runServe(argv, json);
    return;
  }
  try {
    assertNodeVersion();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (json) process.stdout.write(`${JSON.stringify({ ok: false, command: 'cli', error: { code: 'NODE_VERSION_UNSUPPORTED', message } })}\n`);
    else process.stderr.write(`${message}\n`);
    process.exitCode = EXIT_CODES.FAILURE;
    return;
  }

  const result = await executeCli(argv);
  if (json) {
    process.stdout.write(`${JSON.stringify(result.json, null, 2)}\n`);
  } else if (result.exitCode === 0 || result.json.valid === false) {
    process.stdout.write(`${result.human}\n`);
  } else {
    process.stderr.write(`${result.human}\n`);
  }
  process.exitCode = result.exitCode;
}

void main();
