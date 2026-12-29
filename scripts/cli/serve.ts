import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, relative, resolve, sep } from 'node:path';
import type { PrivacyLevel } from '../../src/types/yearbook';
import { renderStoryHtml } from '../../src/lib/storyExport';
import { EXIT_CODES, CliError } from './exitCodes';
import { getWorkspacePaths, readYearbookData } from './workspace';

export interface PreviewServerOptions {
  dir: string;
  port?: number;
}

export interface RunningPreviewServer {
  server: Server;
  host: '127.0.0.1';
  port: number;
  url: string;
  close: () => Promise<void>;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
};

export async function startPreviewServer(options: PreviewServerOptions): Promise<RunningPreviewServer> {
  const port = options.port ?? 4173;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new CliError(EXIT_CODES.USAGE, 'INVALID_PORT', `端口须为 0–65535 的整数，收到：${String(options.port)}`);
  }
  const paths = getWorkspacePaths(options.dir);
  const outRoot = resolve(paths.outDir);

  const server = createServer((req, res) => {
    void (async () => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }
      let url: URL;
      try {
        url = new URL(req.url ?? '/', 'http://127.0.0.1');
        decodeURIComponent(url.pathname);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad Request');
        return;
      }

      if (url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/story.html') {
        try {
          const audienceParam = url.searchParams.get('audience') ?? 'self';
          const audience: PrivacyLevel =
            audienceParam === 'trusted' || audienceParam === 'public' ? audienceParam : 'self';
          const html = renderStoryHtml({ data: readYearbookData(paths), audience });
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          if (req.method === 'HEAD') res.end();
          else res.end(html);
        } catch (error) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(error instanceof Error ? error.message : String(error));
        }
        return;
      }

      if (url.pathname.startsWith('/out/')) {
        let decodedPath: string;
        try {
          decodedPath = decodeURIComponent(url.pathname.slice('/out/'.length));
        } catch {
          res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Bad Request');
          return;
        }
        const filePath = resolve(outRoot, decodedPath);
        const rel = relative(outRoot, filePath);
        const ext = extname(filePath).toLowerCase();
        if (!rel || rel.startsWith(`..${sep}`) || rel === '..' || !MIME_TYPES[ext]) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }
        if (existsSync(filePath) && statSync(filePath).isFile()) {
          const body = readFileSync(filePath);
          res.writeHead(200, { 'Content-Type': MIME_TYPES[ext], 'Content-Length': body.byteLength });
          if (req.method === 'HEAD') res.end();
          else res.end(body);
          return;
        }
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    })().catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end('Internal Server Error');
    });
  });

  await new Promise<void>((resolvePromise, reject) => {
    const onError = (error: Error) => reject(new CliError(EXIT_CODES.FAILURE, 'SERVE_LISTEN_FAILED', `本地预览启动失败：${error.message}`));
    server.once('error', onError);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', onError);
      server.on('error', () => undefined);
      resolvePromise();
    });
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  return {
    server,
    host: '127.0.0.1',
    port: actualPort,
    url: `http://127.0.0.1:${actualPort}/`,
    close: () =>
      new Promise<void>((resolveClose) => {
        server.close(() => resolveClose());
        server.closeAllConnections?.();
      }),
  };
}
