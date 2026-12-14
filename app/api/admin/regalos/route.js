import { isAdmin } from '@/lib/admin-auth';
import { gifts, giftReservations } from '@/lib/gifts';
import { readReservations } from '@/lib/reservations';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET() {
  try {
    if (!await isAdmin()) {
      return Response.json({ error: 'Ingresá con tu usuario y contraseña.' }, { status: 401, headers });
    }
    const reservations = await readReservations();
    return Response.json({ gifts: gifts.map(gift => ({ ...gift, reservations: giftReservations(reservations, gift.id) })) }, { headers });
  } catch (error) {
    console.error('No se pudieron cargar las reservas del administrador:', error.message);
    return Response.json({ error: 'No pudimos cargar las reservas. Intentá nuevamente.' }, { status: 503, headers });
  }
}
