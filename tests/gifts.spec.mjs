import { test, expect } from '@playwright/test';

const expectedNames = ['Lavarropas', 'Heladera', 'Microondas', 'Anafe', 'Plancha para ropa', 'Horno eléctrico', 'Pava eléctrica', 'Sillas Tulip negras', 'Tostadora', 'Juego de sábanas', 'Tender', 'Aporte para luna de miel'];
const reserve = (request, gift, name) => request.post('/api/regalos', { data: { gift, name } });
async function login(request) {
  const response = await request.post('/api/admin/session', { data: { username: 'admin', password: '123' } });
  expect(response.status()).toBe(200);
  return response;
}

test('lista final, compatibilidad con reservas anteriores y privacidad pública', async ({ request }) => {
  const response = await request.get('/api/regalos');
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toContain('no-store');
  const data = await response.json();
  expect(data.gifts.map(gift => gift.name)).toEqual(expectedNames);
  expect(data.gifts.find(gift => gift.id === 'microondas').reserved).toBe(true);
  expect(data.gifts.find(gift => gift.id === 'luna-de-miel').reserved).toBe(false);
  expect(JSON.stringify(data)).not.toContain('Reserva anterior');
  expect(data.gifts.every(gift => !('reservations' in gift))).toBe(true);
});

test('valida datos y evita que dos invitados reserven el mismo regalo', async ({ request }) => {
  for (const data of [null, {}, { gift: 'regalo-inexistente', name: 'Ana' }, { gift: 'tender', name: '   ' }, { gift: 'tender', name: 'A'.repeat(101) }, { gift: '__proto__', name: 'Ana' }]) {
    expect((await request.post('/api/regalos', { data })).status()).toBe(400);
  }
  expect((await request.post('/api/regalos', { data: '{broken', headers: { 'Content-Type': 'application/json' } })).status()).toBe(400);
  const responses = await Promise.all(Array.from({ length: 8 }, (_, index) => reserve(request, 'lavarropas', `Invitado ${index}`)));
  expect(responses.filter(response => response.status() === 201)).toHaveLength(1);
  expect(responses.filter(response => response.status() === 409)).toHaveLength(7);
  const others = ['heladera', 'anafe', 'horno-electrico', 'pava-electrica', 'sillas-tulip-negras', 'tostadora', 'juego-de-sabanas'];
  const saved = await Promise.all(others.map(gift => reserve(request, gift, `Invitado de ${gift}`)));
  expect(saved.every(response => response.status() === 201)).toBe(true);
  const { gifts } = await (await request.get('/api/regalos')).json();
  expect(gifts.filter(gift => ['lavarropas', ...others].includes(gift.id)).every(gift => gift.reserved)).toBe(true);
});

test('conserva todos los aportes simultáneos para luna de miel', async ({ request }) => {
  const responses = await Promise.all(Array.from({ length: 12 }, (_, index) => reserve(request, 'luna-de-miel', `Aportante ${index}`)));
  expect(responses.every(response => response.status() === 201)).toBe(true);
  for (const response of responses) expect((await response.json()).reserved).toBe(false);
  await login(request);
  const { gifts } = await (await request.get('/api/admin/regalos')).json();
  const contributions = gifts.find(gift => gift.id === 'luna-de-miel').reservations;
  expect(contributions).toHaveLength(12);
  expect(new Set(contributions.map(entry => entry.name)).size).toBe(12);
});

test('protege nombres, rechaza sesiones falsas y permite cerrar sesión', async ({ request }) => {
  expect((await request.get('/api/admin/regalos')).status()).toBe(401);
  expect((await request.post('/api/admin/session', { data: { username: 'admin', password: 'incorrecta' } })).status()).toBe(401);
  const response = await login(request);
  const cookie = response.headers()['set-cookie'];
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toContain('SameSite=strict');
  const admin = await request.get('/api/admin/regalos');
  expect(admin.status()).toBe(200);
  expect(admin.headers()['cache-control']).toContain('no-store');
  const { gifts } = await admin.json();
  expect(gifts.find(gift => gift.id === 'microondas').reservations[0].name).toBe('Reserva anterior');
  expect((await request.get('/api/admin/regalos', { headers: { Cookie: `casamiento_admin=${Date.now() + 60000}.fake.forged` } })).status()).toBe(401);
  const validToken = cookie.split(';')[0].split('=')[1];
  const expiredToken = validToken.replace(/^\d+/, '1');
  expect((await request.get('/api/admin/regalos', { headers: { Cookie: `casamiento_admin=${expiredToken}` } })).status()).toBe(401);
  expect((await request.delete('/api/admin/session')).status()).toBe(200);
  expect((await request.get('/api/admin/regalos')).status()).toBe(401);
});

test('reserva desde el celular, mantiene luna de miel disponible y muestra los nombres en admin', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/#regalos');
  await expect(page.locator('.giftList li')).toHaveCount(expectedNames.length);
  await page.getByRole('button', { name: 'Anotarme para Plancha para ropa', exact: true }).click();
  await page.getByLabel('Tu nombre y apellido').fill('  Lucía Pérez  ');
  await page.getByRole('button', { name: 'Anotarme', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Plancha para ropa: ocupado' })).toBeDisabled();
  await expect(page.locator('.reservationStatus')).toContainText('quedó guardada');
  for (const name of ['María del Viaje', 'Juan del Viaje']) {
    await page.getByRole('button', { name: 'Anotarme para Aporte para luna de miel', exact: true }).click();
    await page.getByLabel('Tu nombre y apellido').fill(name);
    await page.getByRole('button', { name: 'Anotarme', exact: true }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Anotarme para Aporte para luna de miel', exact: true })).toBeEnabled();
  }
  await page.reload();
  await expect(page.getByRole('button', { name: 'Plancha para ropa: ocupado' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Anotarme para Aporte para luna de miel', exact: true })).toBeEnabled();
  await page.locator('#regalos').screenshot({ path: testInfo.outputPath('regalos-mobile.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('#regalos').screenshot({ path: testInfo.outputPath('regalos-desktop.png') });

  await page.goto('/admin');
  await page.getByLabel('Usuario', { exact: true }).fill('admin');
  await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta');
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('incorrectos');
  await page.getByLabel('Contraseña', { exact: true }).fill('123');
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page.locator('.adminGift')).toHaveCount(expectedNames.length);
  await expect(page.getByText('Lucía Pérez', { exact: true })).toBeVisible();
  const honeymoon = page.locator('.adminGift').filter({ has: page.getByRole('heading', { name: 'Aporte para luna de miel' }) });
  await expect(honeymoon).toContainText('María del Viaje');
  await expect(honeymoon).toContainText('Juan del Viaje');
  await expect(honeymoon).toContainText('Aporte abierto');
  await page.reload();
  await expect(page.getByText('Lucía Pérez', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('admin-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByLabel('Usuario', { exact: true })).toBeVisible();
  await expect(page.getByText('Lucía Pérez', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('permite reintentar después de fallar la carga o el guardado', async ({ page }) => {
  let failLoad = true;
  let failSave = true;
  await page.route('**/api/regalos', async route => {
    const isRead = route.request().method() === 'GET';
    if ((isRead && failLoad) || (!isRead && failSave)) {
      if (isRead) failLoad = false;
      else failSave = false;
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Error temporal de prueba.' }) });
    } else await route.continue();
  });
  await page.goto('/#regalos');
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await page.getByRole('button', { name: 'Anotarme para Tender', exact: true }).click();
  await page.getByLabel('Tu nombre y apellido').fill('Pedro Reintento');
  await page.getByRole('button', { name: 'Anotarme', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Error temporal');
  await expect(page.getByRole('button', { name: 'Anotarme', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Anotarme', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Tender: ocupado' })).toBeDisabled();
});

test('un conflicto no impide anotarse después para otro regalo', async ({ page }) => {
  await page.route('**/api/regalos', async route => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    const data = await response.json();
    data.gifts = data.gifts.map(gift => gift.id === 'microondas' ? { ...gift, reserved: false } : gift);
    await route.fulfill({ response, json: data });
  });
  await page.goto('/#regalos');
  await page.getByRole('button', { name: 'Anotarme para Microondas', exact: true }).click();
  await page.getByLabel('Tu nombre y apellido').fill('Invitado tardío');
  await page.getByRole('button', { name: 'Anotarme', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('ya está reservado');
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await page.getByRole('button', { name: 'Anotarme para Aporte para luna de miel', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveCount(0);
  await page.getByLabel('Tu nombre y apellido').fill('Invitado tardío');
  await page.getByRole('button', { name: 'Anotarme', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
});
