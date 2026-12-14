import 'server-only';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { gifts, giftReservations } from './gifts';

const prefix = 'casamiento:regalos';

function storage() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) return { url: url.replace(/\/$/, ''), token };
  if (url || token || process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    throw new Error('Configurá UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_TOKEN para guardar las reservas en una base persistente.');
  }
  return { directory: process.env.REGALOS_DATA_DIR || path.join(process.cwd(), 'data') };
}

async function redis(config, command) {
  const response = await fetch(config.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`El almacenamiento respondió con estado ${response.status}.`);
  const data = await response.json();
  if (data.error) throw new Error('El almacenamiento no pudo completar la operación.');
  return data.result;
}

async function readLocal(directory) {
  try {
    const contents = await readFile(path.join(directory, 'regalos.json'), 'utf8');
    const reservations = JSON.parse(contents.replace(/^\uFEFF/, ''));
    if (!reservations || typeof reservations !== 'object' || Array.isArray(reservations)) {
      throw new Error('El archivo de reservas no tiene un formato válido.');
    }
    return reservations;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

export async function readReservations() {
  const config = storage();
  if (!config.url) return readLocal(config.directory);
  const entries = await Promise.all(gifts.map(async gift => {
    const value = await redis(config, gift.multiple
      ? ['LRANGE', `${prefix}:${gift.id}`, 0, -1]
      : ['GET', `${prefix}:${gift.id}`]);
    return [gift.id, gift.multiple ? value.map(entry => JSON.parse(entry)) : value ? [JSON.parse(value)] : []];
  }));
  return Object.fromEntries(entries);
}

async function withLocalLock(directory, operation) {
  await mkdir(directory, { recursive: true });
  const lockPath = path.join(directory, 'regalos.lock');
  let lock;
  // An exclusive file also protects against concurrent Node processes.
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      lock = await open(lockPath, 'wx', 0o600);
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await delay(50);
    }
  }
  if (!lock) throw new Error('Hay otra reserva en curso. Volvé a intentar.');
  try {
    return await operation();
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}

export async function saveReservation(gift, name) {
  const config = storage();
  const reservation = { name, reservedAt: new Date().toISOString() };
  if (config.url) {
    const result = await redis(config, gift.multiple
      ? ['RPUSH', `${prefix}:${gift.id}`, JSON.stringify(reservation)]
      : ['SET', `${prefix}:${gift.id}`, JSON.stringify(reservation), 'NX']);
    return result !== null;
  }

  return withLocalLock(config.directory, async () => {
    const reservations = await readLocal(config.directory);
    const entries = giftReservations(reservations, gift.id);
    if (!gift.multiple && entries.length) return false;
    reservations[gift.id] = [...entries, reservation];
    const file = path.join(config.directory, 'regalos.json');
    const temporary = `${file}.${randomUUID()}.tmp`;
    try {
      await writePrivateFile(temporary, `${JSON.stringify(reservations, null, 2)}\n`);
      await rename(temporary, file);
    } finally {
      await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
    return true;
  });
}

async function writePrivateFile(file, contents) {
  const handle = await open(file, 'wx', 0o600);
  try {
    await handle.writeFile(contents, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
}

export async function getSessionSecret() {
  if (process.env.ADMIN_SESSION_SECRET) return process.env.ADMIN_SESSION_SECRET;
  const config = storage();
  if (config.url) {
    const key = `${prefix}:admin-secret`;
    const existing = await redis(config, ['GET', key]);
    if (existing) return existing;
    await redis(config, ['SET', key, randomBytes(32).toString('hex'), 'NX']);
    return redis(config, ['GET', key]);
  }
  return withLocalLock(config.directory, async () => {
    const file = path.join(config.directory, 'admin-secret');
    try {
      return await readFile(file, 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const secret = randomBytes(32).toString('hex');
      await writePrivateFile(file, secret);
      return secret;
    }
  });
}
