// @ts-check
/**
 * Serves the fixture API over HTTP for the UI suite, so pages that fetch
 * on the server (Discover, book detail) render the same records the
 * browser-level mock returns. Binds 127.0.0.1 only.
 *
 * usage: node mock-api/server.js   (API_PORT, FRONTEND_PORT from env)
 */
const http = require('node:http');
const { respond } = require('./routes');

const port = Number(process.env.API_PORT ?? 5302);
const frontendOrigin = `http://localhost:${process.env.FRONTEND_PORT ?? 5301}`;

const server = http.createServer((req, res) => {
  const chunks = /** @type {Buffer[]} */ ([]);
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);
    if (req.headers.origin === frontendOrigin) {
      res.setHeader('Access-Control-Allow-Origin', frontendOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    if (req.method === 'OPTIONS') {
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET,POST,PATCH,PUT,DELETE'
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        req.headers['access-control-request-headers'] ?? ''
      );
      res.writeHead(204).end();
      return;
    }
    const answer = respond(req.method ?? 'GET', url, () =>
      JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
    );
    const status = answer.status ?? 200;
    if (answer.json !== undefined) {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(answer.json));
    } else {
      res.writeHead(status, {
        'Content-Type': answer.contentType ?? 'text/plain',
      });
      res.end(answer.body ?? '');
    }
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`mock API on http://127.0.0.1:${port}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
