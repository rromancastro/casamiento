'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

const formatDate = value => new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires',
}).format(new Date(value));

async function fetchReservations(signal) {
  const response = await fetch('/api/admin/regalos', { cache: 'no-store', signal });
  const data = await response.json();
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(data.error);
  return data;
}

export default function AdminPanel() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [gifts, setGifts] = useState([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const pending = useRef(false);

  const applyReservations = useCallback(data => {
    if (!data) {
      setAuthenticated(false);
      setGifts([]);
      return;
    }
    setAuthenticated(true);
    setGifts(data.gifts);
    setUpdatedAt(new Date().toISOString());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchReservations(controller.signal)
      .then(applyReservations)
      .catch(error => { if (error.name !== 'AbortError') setError(error.message || 'No pudimos cargar las reservas.'); })
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [applyReservations]);

  async function login(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPassword('');
      setAuthenticated(true);
      applyReservations(await fetchReservations());
    } catch (error) {
      setError(error.message || 'No pudimos iniciar sesión. Intentá nuevamente.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function refresh() {
    setBusy(true);
    setError('');
    try { applyReservations(await fetchReservations()); }
    catch (error) { setError(error.message || 'No pudimos cargar las reservas.'); }
    finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/admin/session', { method: 'DELETE' });
      if (!response.ok) throw new Error('No pudimos cerrar la sesión. Intentá nuevamente.');
      setAuthenticated(false);
      setGifts([]);
      setPassword('');
      setUpdatedAt('');
    } catch (error) {
      setError(error.message || 'No pudimos cerrar la sesión. Intentá nuevamente.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="adminContent">
    <Link className="adminBack" href="/">← Volver a la invitación</Link>
    <header className="adminHeader">
      <p className="adminEyebrow">ROMÁN & MICAELA</p>
      <h1>Lista de regalos</h1>
      <p>{authenticated ? 'Las personas que nos acompañan con un regalo.' : 'Ingresá para ver los regalos y quién se anotó.'}</p>
    </header>
    {checking ? <p role="status">Cargando…</p> : <>
      {error && <p className="adminError" role="alert">{error}</p>}
      {!authenticated ? <form className="adminLogin" onSubmit={login}>
        <label htmlFor="adminUsername">Usuario</label>
        <input id="adminUsername" name="username" autoComplete="username" required maxLength={100} value={username} onChange={event => setUsername(event.target.value)} disabled={busy} />
        <label htmlFor="adminPassword">Contraseña</label>
        <input id="adminPassword" name="password" type="password" autoComplete="current-password" required maxLength={200} value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
        <button className="adminButton" type="submit" disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
      </form> : <>
        <div className="adminToolbar">
          <p role="status">{updatedAt ? `Última actualización: ${formatDate(updatedAt)}` : 'Consultá las reservas.'}</p>
          <div><button className="adminButton" type="button" onClick={refresh} disabled={busy}>{busy ? 'Cargando…' : 'Actualizar'}</button><button className="adminButton adminSecondary" type="button" onClick={logout} disabled={busy}>Cerrar sesión</button></div>
        </div>
        <div className="adminGiftList">
          {gifts.map(gift => <article className="adminGift" key={gift.id}>
            <div className="adminGiftHeading"><h2>{gift.name}</h2><span className={`adminBadge ${gift.reservations.length ? 'hasReservations' : ''}`}>{gift.multiple ? 'Aporte abierto' : gift.reservations.length ? 'Ocupado' : 'Disponible'}</span></div>
            {gift.reservations.length ? <ul className="adminReservations">
              {gift.reservations.map((reservation, index) => <li key={`${reservation.reservedAt}-${index}`}><span>{reservation.name}</span><time dateTime={reservation.reservedAt}>{formatDate(reservation.reservedAt)}</time></li>)}
            </ul> : <p className="adminEmpty">Todavía no se anotó nadie.</p>}
            {gift.multiple && <p className="adminGiftNote">Pueden anotarse varias personas. Este aporte permanece disponible.</p>}
          </article>)}
        </div>
      </>}
    </>}
  </div>;
}
