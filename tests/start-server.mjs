import { createServer } from 'node:http';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Each run has isolated data and never uses production credentials.
const mode = process.argv[2];
const port = mode === 'redis' ? 3101 : 3100;
const directory = await mkdtemp(path.join(tmpdir(), `casamiento-test-${mode}-`));
const legacyReservation = { name: 'Reserva anterior', reservedAt: '2026-12-01T12:00:00.000Z' };
for (const key of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN', 'ADMIN_SESSION_SECRET', 'VERCEL', 'NETLIFY', 'AWS_LAMBDA_FUNCTION_NAME']) {
  process.env[key] = '';
}
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = '123';
process.env.REGALOS_DATA_DIR = directory;

if (mode === 'redis') {
  const entries = new Map([['casamiento:regalos:microondas', JSON.stringify(legacyReservation)]]);
  // Exercise the HTTP storage adapter without an external account or real guest data.
  const redis = createServer(async (request, response) => {
    if (request.headers.authorization !== 'Bearer test-only') {
      response.writeHead(401).end();
      return;
    }
    try {
      let body = '';
      for await (const chunk of request) body += chunk;
      const [command, key, value, option] = JSON.parse(body);
      let result;
      switch (command) {
        case 'GET': result = entries.get(key) ?? null; break;
        case 'SET':
          if (option === 'NX' && entries.has(key)) result = null;
          else { entries.set(key, value); result = 'OK'; }
          break;
        case 'RPUSH': {
          const list = entries.get(key) || [];
          list.push(value);
          entries.set(key, list);
          result = list.length;
          break;
        }
        case 'LRANGE': result = entries.get(key) || []; break;
        default: throw new Error(`Unsupported test command: ${command}`);
      }
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ result }));
    } catch {
      response.writeHead(400).end(JSON.stringify({ error: 'Invalid test request' }));
    }
  });
  await new Promise(resolve => redis.listen(0, '127.0.0.1', resolve));
  // Use the names injected by the Vercel Marketplace integration.
  process.env.KV_REST_API_URL = `http://127.0.0.1:${redis.address().port}`;
  process.env.KV_REST_API_TOKEN = 'test-only';
  process.env.VERCEL = '1';
} else {
  // The original version stored one object, not an array; include a Windows BOM.
  await writeFile(path.join(directory, 'regalos.json'), `\uFEFF${JSON.stringify({ microondas: legacyReservation })}`);
}

const { default: next } = await import('next');
const app = next({ dev: false, hostname: '127.0.0.1', port });
await app.prepare();
createServer(app.getRequestHandler()).listen(port, '127.0.0.1');
