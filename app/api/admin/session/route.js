import { cookies } from 'next/headers';
import { createSession, sessionCookie, sessionOptions, validCredentials } from '@/lib/admin-auth';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'no-store' };

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Los datos enviados no son válidos.' }, { status: 400, headers });
  }
  if (!validCredentials(body?.username, body?.password)) {
    return Response.json({ error: 'Usuario o contraseña incorrectos.' }, { status: 401, headers });
  }
  try {
    (await cookies()).set(sessionCookie, await createSession(), sessionOptions(request));
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    console.error('No se pudo iniciar la sesión:', error.message);
    return Response.json({ error: 'No pudimos iniciar sesión. Intentá nuevamente.' }, { status: 503, headers });
  }
}

export async function DELETE(request) {
  (await cookies()).set(sessionCookie, '', { ...sessionOptions(request), maxAge: 0 });
  return Response.json({ ok: true }, { headers });
}
