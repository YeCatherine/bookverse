// Bytes of heap per entry of the sign-in throttle maps (apps/backend/src/auth:
// login-throttle.ts keys by email, login-ip-limit.ts by address). Each entry
// is a string key and a { count, since } object, as in those classes.
//
//   node --expose-gc scripts/measure-throttle-entry-bytes.mjs
//
// Prints heapUsed growth per entry after a forced collection, for 200 000
// entries per key shape. The figures depend on the Node version.
if (typeof gc !== 'function') {
  console.error(
    'run with: node --expose-gc scripts/measure-throttle-entry-bytes.mjs'
  );
  process.exit(1);
}

const ENTRIES = 200_000;
const keep = [];

function measure(label, makeKey) {
  gc();
  gc();
  const before = process.memoryUsage().heapUsed;
  const map = new Map();
  for (let i = 0; i < ENTRIES; i++) {
    map.set(makeKey(i), { count: 1, since: Date.now() + i });
  }
  gc();
  gc();
  const after = process.memoryUsage().heapUsed;
  keep.push(map);
  console.log(
    `${label}: ${((after - before) / ENTRIES).toFixed(1)} bytes per entry`
  );
}

const pad = (i) => String(i).padStart(8, '0');
measure('email of 30 characters', (i) =>
  `${pad(i)}@example.test`.padEnd(30, 'x')
);
measure('email of 254 characters (the longest LoginDto accepts)', (i) =>
  pad(i).padEnd(254, 'a')
);
measure(
  'IPv4 address',
  (i) => `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`
);
measure(
  'IPv6 address of 39 characters',
  (i) => `2001:0db8:0000:0000:0000:${String(i).padStart(4, '0')}:0000:0001`
);
console.log(`node ${process.version}, ${ENTRIES} entries per shape`);
