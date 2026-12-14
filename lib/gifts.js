export const gifts = [
  { id: 'lavarropas', name: 'Lavarropas' },
  { id: 'heladera', name: 'Heladera' },
  { id: 'microondas', name: 'Microondas' },
  { id: 'anafe', name: 'Anafe' },
  { id: 'plancha-para-ropa', name: 'Plancha para ropa' },
  { id: 'horno-electrico', name: 'Horno eléctrico' },
  { id: 'pava-electrica', name: 'Pava eléctrica' },
  { id: 'sillas-tulip-negras', name: 'Sillas Tulip negras' },
  { id: 'tostadora', name: 'Tostadora' },
  { id: 'juego-de-sabanas', name: 'Juego de sábanas' },
  { id: 'tender', name: 'Tender' },
  { id: 'luna-de-miel', name: 'Aporte para luna de miel', multiple: true },
];

export function giftReservations(reservations, giftId) {
  const entries = reservations[giftId];
  // Keep reservations saved by the original, single-gift version.
  return Array.isArray(entries) ? entries : entries ? [entries] : [];
}

export function publicGifts(reservations) {
  return gifts.map(gift => ({
    ...gift,
    reserved: !gift.multiple && giftReservations(reservations, gift.id).length > 0,
  }));
}
