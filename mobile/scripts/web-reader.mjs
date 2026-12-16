// Acts as the web app for the native end-to-end flows: signs in as the
// demo reader against the same API and reads or changes what the web
// reader would. Usage (API on :5312 unless BOOKVERSE_API_URL is set):
//   node web-reader.mjs reset                  place back to the start, notes removed
//   node web-reader.mjs progress <ch> <para>   read on to a place (forward only)
//   node web-reader.mjs note <ch> <para> <text>  add a note on a paragraph
//   node web-reader.mjs show                   print place and notes as JSON
import { randomUUID } from 'node:crypto';

const API = (process.env.BOOKVERSE_API_URL ?? 'http://127.0.0.1:5312').replace(
  /\/+$/,
  ''
);
const BOOK = Number(process.env.BOOKVERSE_BOOK ?? 1);
const EMAIL = process.env.BOOKVERSE_EMAIL ?? 'reader@example.test';
const PASSWORD = process.env.BOOKVERSE_PASSWORD ?? 'bookverse-demo';

let cookie = '';
async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      cookie,
      'content-type': 'application/json',
      ...(method === 'GET' ? {} : { 'x-bookverse-csrf': '1' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

await call('POST', '/auth/login', { email: EMAIL, password: PASSWORD });
const [command, ...args] = process.argv.slice(2);
const base = `/reading/books/${BOOK}`;

if (command === 'reset') {
  await call('PUT', `${base}/progress`, {
    chapter: 1,
    paragraph: 0,
    offset: 0,
    backward: true,
  });
  for (const a of await call('GET', `${base}/annotations`))
    await call('DELETE', `/reading/annotations/${a.id}`);
} else if (command === 'progress') {
  const [chapter, paragraph] = args.map(Number);
  console.log(
    JSON.stringify(
      await call('PUT', `${base}/progress`, { chapter, paragraph, offset: 0 })
    )
  );
} else if (command === 'note') {
  const [chapter, paragraph] = args.slice(0, 2).map(Number);
  const { body } = await call('GET', `/book/${BOOK}/chapters/${chapter}`);
  const text = body.split(/\n\s*\n/)[paragraph];
  const start = text.search(/\S/);
  const end = Math.min(text.length, start + 40);
  await call('POST', `${base}/annotations`, {
    clientId: randomUUID(),
    chapter,
    paragraph,
    start,
    end,
    quote: text.slice(start, end),
    note: args.slice(2).join(' '),
  });
}
const { progress } = await call('GET', `${base}/progress`);
const notes = await call('GET', `${base}/annotations`);
console.log(
  JSON.stringify({
    progress: progress && {
      chapter: progress.chapter,
      paragraph: progress.paragraph,
    },
    notes: notes.map((n) => ({
      chapter: n.chapter,
      paragraph: n.paragraph,
      note: n.note,
    })),
  })
);
