import { createServer, type Server } from 'node:http';
import { DataSource } from 'typeorm';
import { dataSourceOptions } from '../../src/database/data-source-options';

/**
 * Test-only control port for the browser suites, started by
 * serve-with-fixture-db.ts when FIXTURE_CONTROL_PORT is set and never by
 * the app. The public API has no way to write chapters (that is the
 * editorial screen's job), so full-stack tests add them here.
 *
 *   POST /chapters {bookId, position, title, body} -> 201 {id}
 *
 * It listens on 127.0.0.1 only and talks to the throw-away fixture database.
 */
export async function startFixtureControl(port: number): Promise<Server> {
  const db = await new DataSource(dataSourceOptions()).initialize();
  const server = createServer((req, res) => {
    const reply = (status: number, body: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST' || req.url !== '/chapters') {
      return reply(404, { message: 'Not found' });
    }
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', async () => {
      try {
        const { bookId, position, title, body } = JSON.parse(raw);
        const result = await db.query(
          'INSERT INTO chapter (bookId, position, title, body) VALUES (?, ?, ?, ?)',
          [bookId, position, title, body],
        );
        reply(201, { id: result.insertId });
      } catch (error) {
        reply(400, { message: (error as Error).message });
      }
    });
  });
  server.on('close', () => void db.destroy());
  await new Promise<void>((resolve) =>
    server.listen(port, '127.0.0.1', resolve),
  );
  return server;
}
