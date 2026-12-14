import { gifts, publicGifts } from '@/lib/gifts';
import { readReservations, saveReservation } from '@/lib/reservations';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    return Response.json({ gifts: publicGifts(await readReservations()) }, { headers });
  } catch (error) {
    console.error('No se pudieron leer las reservas:', error.message);
    return Response.json({ error: 'No pudimos cargar los regalos. Intentá nuevamente.' }, { status: 503, headers });
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Los datos enviados no son válidos.' }, { status: 400, headers });
  }
  const gift = gifts.find(gift => gift.id === body?.gift);
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!gift) {
    return Response.json({ error: 'Elegí un regalo de la lista.' }, { status: 400, headers });
  }
  if (!name || name.length > 100) {
    return Response.json({ error: 'Ingresá tu nombre (hasta 100 caracteres).' }, { status: 400, headers });
  }

  try {
    const saved = await saveReservation(gift, name);
    if (!saved) {
      return Response.json({ error: 'Este regalo ya está reservado.', gift: gift.id, reserved: true }, { status: 409, headers });
    }
    return Response.json({ gift: gift.id, reserved: !gift.multiple }, { status: 201, headers });
  } catch (error) {
    console.error('No se pudo guardar la reserva:', error.message);
    return Response.json({ error: 'No pudimos guardar tu reserva. Intentá nuevamente.' }, { status: 503, headers });
  }
}
