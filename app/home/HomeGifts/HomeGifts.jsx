'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { DesignImage } from '@/app/components/DesignImage/DesignImage';
import { Reveal } from '@/app/components/Reveal/Reveal';
import { gifts as giftCatalog } from '@/lib/gifts';
import './homeGifts.scss';

const alias = 'ROMANYMICA.BODA';

export const HomeGifts = () => {
  const [copyStatus, setCopyStatus] = useState('');
  const [gifts, setGifts] = useState(giftCatalog);
  const [activeGift, setActiveGift] = useState(null);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [success, setSuccess] = useState('');
  const dialogRef = useRef(null);
  const aliasRef = useRef(null);
  const timerRef = useRef(null);
  const savingRef = useRef(false);
  const selected = activeGift && !activeGift.multiple && gifts.find(gift => gift.id === activeGift.id)?.reserved;

  useEffect(() => {
    return () => clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadGifts(controller.signal);
    return () => controller.abort();
  }, []);

  async function loadGifts(signal) {
    setLoading(true);
    setLoadError('');
    try {
      const response = await fetch('/api/regalos', { cache: 'no-store', signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setGifts(data.gifts);
    } catch (error) {
      if (error.name !== 'AbortError') setLoadError('No pudimos cargar los regalos. Intentá nuevamente.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  function openGift(gift) {
    setActiveGift(gift);
    setName('');
    setError('');
    setSuccess('');
    dialogRef.current.showModal();
  }

  async function copyAlias() {
    try {
      await navigator.clipboard.writeText(alias);
      setCopyStatus('¡Alias copiado!');
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(aliasRef.current);
      selection.removeAllRanges();
      selection.addRange(range);
      setCopyStatus('Seleccioná y copiá el alias');
    }
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopyStatus(''), 3000);
  }

  async function reserveGift(event) {
    event.preventDefault();
    if (savingRef.current || selected || !activeGift || !name.trim()) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/regalos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gift: activeGift.id, name: name.trim() }),
      });
      const data = await response.json();
      if (data.reserved && (response.ok || response.status === 409)) {
        setGifts(previous => previous.map(gift => gift.id === activeGift.id ? { ...gift, reserved: true } : gift));
      }
      if (!response.ok) throw new Error(data.error);
      setSuccess(activeGift.multiple ? '¡Gracias! Te anotaste para aportar a nuestra luna de miel.' : `¡Gracias! Tu reserva de ${activeGift.name.toLocaleLowerCase('es-AR')} quedó guardada.`);
      dialogRef.current.close();
    } catch (error) {
      setError(error.message || 'No pudimos guardar tu reserva. Intentá nuevamente.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return <section id="regalos" aria-labelledby="giftsTitle">
    <DesignImage name="gifts-flowers.png" width={180} height={307} className="giftsFlowers ornament" />
    <DesignImage name="gifts-branches.png" width={157} height={252} className="giftsBranches ornament" />
    <Reveal className="giftsContent">
      <h2 id="giftsTitle"><Image src="/home/gift.svg" width={30} height={32} alt="" /><span>Lista de regalos</span></h2>
      <p className="eyebrow giftsIntro">TU PRESENCIA ES NUESTRO MAYOR REGALO,<br />PERO SI DESEÁS HACERNOS UN AGASAJO,<br />PODÉS HACERLO A TRAVÉS DE:</p>
      <div className="aliasCard">
        <div className="mercadoPago"><Image src="/home/handshake.svg" width={43} height={32} alt="" /><span>mercado<br />pago</span></div>
        <div className="aliasDetails"><p>Alias:</p><div className="aliasCopy"><span ref={aliasRef}>{alias}</span><button type="button" onClick={copyAlias} aria-label={`Copiar alias ${alias}`}><Image src="/home/copy.svg" width={20} height={24} alt="" /></button></div></div>
        <span className="copyStatus" role="status" aria-live="polite">{copyStatus}</span>
      </div>
      <div className="giftIdeas">
        <p className="eyebrow">¿QUERÉS REGALARNOS ALGO Y NO SABÉS QUÉ?<br />ACÁ TE DEJAMOS ALGUNAS IDEAS DE COSAS QUE<br />NECESITAMOS Y QUE VAMOS A USAR UN MONTÓN.</p>
        <ul className="giftList">
          {gifts.map(gift => {
            const occupied = !gift.multiple && gift.reserved;
            return <li key={gift.id} className={occupied ? 'giftOccupied' : ''}>
              <span className={`giftCheckbox ${occupied ? 'isChecked' : ''}`} aria-hidden="true">{occupied && <Image src="/home/check.svg" width={8} height={6} alt="" />}</span>
              <span className="giftName">{gift.name}</span>
              <button type="button" className="reserveGift" disabled={loading || occupied || Boolean(loadError)} onClick={() => openGift(gift)} aria-haspopup="dialog" aria-label={occupied ? `${gift.name}: ocupado` : `Anotarme para ${gift.name}`}>
                {loading ? 'CARGANDO…' : occupied ? 'OCUPADO' : '¡ANOTARME!'}
                {!occupied && <Image src="/home/hand.svg" width={8} height={10} alt="" />}
              </button>
            </li>;
          })}
        </ul>
        <p className="honeymoonNote">Para la luna de miel pueden anotarse todas las personas que quieran.</p>
        <p className="reservationStatus" role="status">{success}</p>
        {loadError && <div className="giftLoadError"><p role="alert">{loadError}</p><button type="button" onClick={() => loadGifts()} disabled={loading}>Reintentar</button></div>}
      </div>
    </Reveal>
    <dialog className="giftDialog" ref={dialogRef} aria-labelledby="giftDialogTitle" aria-describedby="dialogGiftName" onCancel={event => { if (savingRef.current) event.preventDefault(); }} onClick={event => { if (!savingRef.current && event.target === event.currentTarget) event.currentTarget.close(); }}>
      <form method="dialog"><button className="closeDialog" aria-label="Cerrar" disabled={saving}>×</button></form>
      <h3 id="giftDialogTitle">{activeGift?.multiple ? 'Un aporte para nuestro viaje' : 'Un regalo para nuestro hogar'}</h3>
      <p className="dialogGiftName" id="dialogGiftName">{activeGift?.name}</p>
      <form onSubmit={reserveGift}>
        <label htmlFor="giftReservationName">Tu nombre y apellido</label>
        <input id="giftReservationName" name="name" autoComplete="name" required maxLength={100} value={name} onChange={event => setName(event.target.value)} disabled={saving || selected} />
        {error && <p className="selectionNote" role="alert">{error}</p>}
        <button className="dialogAction" type="submit" disabled={saving || selected || !name.trim()}>{saving ? 'Guardando…' : selected ? 'Regalo reservado' : 'Anotarme'}</button>
      </form>
    </dialog>
  </section>;
};
