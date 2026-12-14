import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { getSessionSecret } from './reservations';

export const sessionCookie = 'casamiento_admin';
export const sessionDuration = 60 * 60 * 12;

function equals(actual, expected) {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function validCredentials(username, password) {
  return typeof username === 'string' && typeof password === 'string'
    && equals(username, process.env.ADMIN_USERNAME || 'admin')
    && equals(password, process.env.ADMIN_PASSWORD || '123');
}

async function signature(payload) {
  return createHmac('sha256', await getSessionSecret()).update(payload).digest('base64url');
}

export async function createSession() {
  const expires = Date.now() + sessionDuration * 1000;
  const payload = `${expires}.${randomBytes(24).toString('base64url')}`;
  return `${payload}.${await signature(payload)}`;
}

export async function isAdmin() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || !/^\d+$/.test(parts[0]) || Number(parts[0]) <= Date.now()) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  return equals(parts[2], await signature(payload));
}

export function sessionOptions(request) {
  return {
    httpOnly: true,
    secure: new URL(request.url).protocol === 'https:',
    sameSite: 'strict',
    path: '/',
    maxAge: sessionDuration,
  };
}
