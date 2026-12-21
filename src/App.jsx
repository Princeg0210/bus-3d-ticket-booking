import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import QRCode from 'qrcode';
import {
  COACHES, ROUTES, SEAT_COLORS, seatMapFor, bookedFor, allSeats, seatPrice,
  nextNights, addMinutes, durationMinutes, pnr as makePnr,
} from './data.js';
import { World } from './world.js';

const MAX_SEATS = 6;
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

/* ------------------------------------------------------------------ */
/* logo                                                               */
/* ------------------------------------------------------------------ */

function LogoMark({ small }) {
  return (
    <svg className="logo-mark" viewBox="0 0 64 40" aria-hidden="true">
      <rect x="1" y="10" width="62" height="24" rx="8" fill="currentColor" opacity="0.18" />
      <path d="M5 26h54" stroke="currentColor" strokeWidth="1.4" opacity="0.55" />
      <path d="M7 24V17c0-3 2-5 5-5h9l4 5h20c3 0 5 2 5 5v2" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="16" cy="32" r="3.2" fill="currentColor" />
      <circle cx="48" cy="32" r="3.2" fill="currentColor" />
      <text x="19" y="26" fontSize="15" fontFamily="Anton, Impact, sans-serif" fill="currentColor">D</text>
      <text x="29" y="26" fontSize="15" fontFamily="Anton, Impact, sans-serif" fill="currentColor">R</text>
      <text x="37" y="26" fontSize="15" fontFamily="Anton, Impact, sans-serif" fill="currentColor">D</text>
    </svg>
  );
}

function Wordmark() {
  return (
    <span className="wordmark">
      <span>JAIPUR</span>
      <span>ROADWAYS</span>
    </span>
  );
}

/* ------------------------------------------------------------------ */

export default function App() {
  const canvasRef = useRef(null);
  const worldRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState('showroom');
  const [coachIndex, setCoachIndex] = useState(2);
  const [routeIndex, setRouteIndex] = useState(0);
  const nights = useMemo(() => nextNights(7), []);
  const [dateIndex, setDateIndex] = useState(0);
  const [deck, setDeck] = useState('lower');
  const [view, setView] = useState('walk');
  const [selected, setSelected] = useState([]);
  const [activeSeat, setActiveSeat] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [boardIdx, setBoardIdx] = useState(0);
  const [dropIdx, setDropIdx] = useState(1);
  const [passengers, setPassengers] = useState({});
  const [contact, setContact] = useState({ phone: '', email: '' });
  const [addons, setAddons] = useState({ insurance: true, cancel: false, dinner: false });
  const [payMethod, setPayMethod] = useState('upi');
  const [payStep, setPayStep] = useState(0);
  const [pnrCode, setPnrCode] = useState('');
  const [aisle, setAisle] = useState(3.2);
  const [rowInfo, setRowInfo] = useState(null);

  const coach = COACHES[coachIndex];
  const route = ROUTES[routeIndex];
  const night = nights[dateIndex];
  const theme = coach.theme;
  const seats = useMemo(() => seatMapFor(coach), [coach]);
  const booked = useMemo(() => bookedFor(coach, route, night.key), [coach, route, night]);
  const flatSeats = useMemo(() => allSeats(coach), [coach]);
  const seatsLeft = flatSeats.length - booked.size;
  const decks = coach.decks;

  const seatById = useMemo(() => {
    const m = new Map();
    flatSeats.forEach((s) => m.set(s.id, s));
    return m;
  }, [flatSeats]);

  const selectedSeats = selected.map((id) => seatById.get(id)).filter(Boolean);
  const baseFare = selectedSeats.reduce((sum, s) => sum + seatPrice(coach, route, s), 0);
  const addonTotal =
    (addons.insurance ? 29 * Math.max(selectedSeats.length, 1) : 0) +
    (addons.cancel ? 99 : 0) +
    (addons.dinner ? 149 * Math.max(selectedSeats.length, 1) : 0);
  const gst = Math.round(baseFare * 0.05);
  const fee = selectedSeats.length ? 49 : 0;
  const total = baseFare + addonTotal + gst + fee;

  /* ---------------- world ---------------- */

  useEffect(() => {
    let world;
    let cancelled = false;
    (async () => {
      try {
        await Promise.all([
          document.fonts.load('400 660px Anton'),
          document.fonts.load('400 46px Anton'),
          document.fonts.load('400 40px Anton'),
        ]);
        await document.fonts.ready;
      } catch (e) { /* fall back to system faces */ }
      if (cancelled) return;
      world = new World(canvasRef.current, {
        onSwipe: (dir) => changeCoach(dir),
        onSeatClick: (id) => handleSeatClick(id),
        onWalk: (x) => setAisle(x),
        onRow: (info) => setRowInfo(info),
      });
      worldRef.current = world;
      window.__world = world;
      window.__reveal?.();
      setTimeout(() => applyDeepLink(), 120);
    })();
    const started = performance.now();
    const reveal = () => {
      const wait = Math.max(0, 2300 - (performance.now() - started));
      setTimeout(() => { if (!cancelled) setLoading(false); }, wait);
    };
    const safety = setTimeout(() => { if (!cancelled) setLoading(false); }, 9000);
    window.__reveal = reveal;
    return () => { cancelled = true; clearTimeout(safety); world?.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // seat states
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    const map = new Map();
    flatSeats.forEach((s) => {
      map.set(s.id, booked.has(s.id) ? 'booked' : selected.includes(s.id) ? 'pick' : 'free');
    });
    world.coaches.forEach((c, i) => {
      if (i === coachIndex) c.setSeatStates(map);
      else c.setSeatStates(new Map());
    });
  }, [booked, selected, coachIndex, flatSeats]);

  useEffect(() => {
    worldRef.current?.setRoute(route);
  }, [route]);

  // deep links for testing: ?stage=top&coach=orion&seat=U12
  function applyDeepLink() {
    const q = new URLSearchParams(window.location.search);
    const world = worldRef.current;
    if (!world || !q.get('stage')) return;
    const c = q.get('coach');
    if (c) {
      const idx = COACHES.findIndex((x) => x.id === c);
      if (idx >= 0 && idx !== coachIndex) { world.coaches[world.current].group.visible = false; world.current = idx; world.coaches[idx].group.visible = true; setCoachIndex(idx); }
    }
    const st = q.get('stage');
    setTimeout(() => {
      if (st === 'top') { setView('top'); world.topView(); }
      if (st === 'cabin') { world.enterCoach(); setStage('cabin'); }
      if (st === 'seat') {
        const id = q.get('seat') || 'U12';
        setSelected([id]); setActiveSeat(id); setStage('seat');
        world.enterCoach();
        setTimeout(() => world.focusSeat(id), 3600);
      }
      if (st === 'aisle') {
        setStage('cabin'); setView('walk');
        world.buildAisle();
        world.goAisleStep(Number(q.get('row') || 0), true);
      }
      if (st === 'door') {
        setStage('cabin');
        world.stage = 'entering';
        world.coaches[world.current].setDoor(true);
        world.camTween({ x: 4.5, y: 1.95, z: 3.0, tx: 3.4, ty: 1.88, tz: 0.85, fov: 56 }, 0);
      }
      if (st === 'checkout') { setSelected(q.get('seat') ? [q.get('seat')] : ['U12']); setStage('checkout'); world.applyStage('checkout'); }
      if (st === 'ticket') { setSelected(['U12']); setPnrCode(makePnr()); setStage('ticket'); world.applyStage('ticket'); }
    }, 900);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { applyDeepLink(); }, []);

  useEffect(() => {
    if (stage === 'showroom') worldRef.current?.exitCoach();
    if (stage === 'checkout') worldRef.current?.applyStage('checkout');
    if (stage === 'ticket') worldRef.current?.applyStage('ticket');
  }, [stage]);

  /* ---------------- actions ---------------- */

  function changeCoach(dir) {
    const next = (coachIndex + dir + COACHES.length) % COACHES.length;
    worldRef.current?.setCoach(next, dir);
    setCoachIndex(next);
    setSelected([]);
    setActiveSeat(null);
    setDeck(COACHES[next].decks[0].id);
  }

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  function handleSeatClick(id) {
    const seat = seatById.get(id);
    if (!seat) return;
    if (booked.has(id)) { showToast(`Seat ${id} is already booked. Try a green one.`); return; }
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= MAX_SEATS ? prev : [...prev, id]));
    setActiveSeat(id);
    setStage('seat');
    worldRef.current?.focusSeat(id);
  }

  function stepInside() {
    setStage('cabin');
    setView('walk');
    worldRef.current?.enterCoach();
  }

  function toTop() {
    setView('top');
    setStage('cabin');
    worldRef.current?.topView();
  }

  function toWalk() {
    setView('walk');
    worldRef.current?.walkView();
  }

  function backToShowroom() {
    setStage('showroom');
    setView('walk');
    worldRef.current?.exitCoach();
  }

  function goCheckout() {
    if (!selected.length) return;
    setStage('checkout');
    worldRef.current?.applyStage('checkout');
  }

  function pay() {
    setStage('paying');
    setPayStep(0);
    setTimeout(() => setPayStep(1), 700);
    setTimeout(() => setPayStep(2), 1500);
    setTimeout(() => setPayStep(3), 2300);
    setTimeout(() => {
      setPnrCode(makePnr());
      setStage('ticket');
      worldRef.current?.applyStage('ticket');
    }, 3300);
  }

  function resetTrip() {
    setStage('showroom');
    setSelected([]);
    setActiveSeat(null);
    worldRef.current?.applyStage('showroom');
  }

  const themeVars = {
    '--bg1': theme.bg1,
    '--bg2': theme.bg2,
    '--text': theme.text,
    '--accent': theme.accent,
    '--deep': theme.deep,
  };

  const showroomVisible = stage === 'showroom';
  const inCoach = stage === 'cabin' || stage === 'seat';
  const topMode = view === 'top' && stage === 'cabin';

  return (
    <div className={`app stage-${stage}`} style={themeVars}>
      <canvas ref={canvasRef} className="scene" />
      <div className="vignette" />

      {loading && <Loader onDone={() => setLoading(false)} />}

      <header className={`nav ${inCoach ? 'nav-inside' : ''}`}>
        <div className="nav-left">
          <div className="logo-pill">
            <LogoMark />
            <Wordmark />
          </div>
          {inCoach && (
            <button className="pill ghost" onClick={backToShowroom}>
              <span className="arrow-left">←</span> All coaches
            </button>
          )}
        </div>

        {showroomVisible && (
          <div className="nav-center">
            <button className={`route-pill ${pickerOpen ? 'open' : ''}`} onClick={() => setPickerOpen((v) => !v)}>
              <span className="route-cities">{route.from} <span className="swap">⇄</span> {route.to}</span>
              <span className="route-when">{night.label ? `${night.label} · ` : ''}{night.long}</span>
              <span className="chev">⌄</span>
            </button>
          </div>
        )}

        {inCoach && (
          <div className="nav-center nav-coach">
            <span className="coach-chip">{coach.name}</span>
            <span className="coach-type">{coach.type}</span>
          </div>
        )}

        <div className="nav-right">
          {inCoach && (
            <>
              <div className="segmented">
                <button className={view === 'walk' ? 'on' : ''} onClick={toWalk}>Walk inside</button>
                <button className={view === 'top' ? 'on' : ''} onClick={toTop}>Top view</button>
              </div>
              <div className="segmented deck-seg">
                {decks.map((d) => (
                  <button
                    key={d.id}
                    className={deck === d.id ? 'on' : ''}
                    onClick={() => { setDeck(d.id); worldRef.current?.setDeck(d.id); }}
                  >
                    {d.type === 'recliner' ? 'Recliners' : d.id === 'upper' ? 'Upper berths' : 'Lower berths'}
                  </button>
                ))}
              </div>
            </>
          )}
          {!inCoach && (
            <>
              <button className="pill ghost" onClick={() => showToast('Demo · your trips live here once you book one.')}>My trips</button>
              <button className="round" onClick={() => showToast('Demo · help is not wired up.')}>?</button>
              <button className="round" onClick={() => showToast('Demo · you are browsing as a guest.')}>◔</button>
            </>
          )}
        </div>
      </header>

      {pickerOpen && showroomVisible && (
        <RoutePicker
          routeIndex={routeIndex}
          dateIndex={dateIndex}
          nights={nights}
          onRoute={(i) => { setRouteIndex(i); setSelected([]); }}
          onDate={(i) => { setDateIndex(i); setSelected([]); }}
          onClose={() => setPickerOpen(false)}
        />
      )}

      <div className="credits">
        3D coach: “Bus” by Poly by Google, CC BY 3.0, via poly.pizza
      </div>

      {showroomVisible && (
        <>
          <div className="drag-hint">DRAG · SCROLL · SWIPE <span className="rule" /></div>
          <button className="side-arrow left" onClick={() => changeCoach(-1)} aria-label="Previous coach">‹</button>
          <button className="side-arrow right" onClick={() => changeCoach(1)} aria-label="Next coach">›</button>
          <ShowroomCard
            coach={coach}
            index={coachIndex}
            total={COACHES.length}
            route={route}
            seatsLeft={seatsLeft}
            seatsTotal={flatSeats.length}
            onPick={(i) => changeCoach(i - coachIndex)}
            onEnter={stepInside}
          />
        </>
      )}

      {inCoach && view === 'walk' && stage === 'cabin' && (
        <>
          <div className="hint-pill">SCROLL OR SWIPE TO WALK THE AISLE · TAP A SEAT TO SIT IN IT</div>
          <div className="walk-tray glass">
            <div className="row-readout">
              <span className="mono label">{rowInfo ? `ROW ${rowInfo.row}` : 'AISLE'}</span>
              <span className={`side-chip ${rowInfo?.side || 'left'}`}>
                {rowInfo ? `${rowInfo.side === 'left' ? 'LEFT' : 'RIGHT'} SEATS` : 'START'}
              </span>
            </div>
            <div className="row-dots">
              {rowInfo && Array.from({ length: Math.ceil(rowInfo.total / 2) }).map((_, i) => (
                <i key={i} className={i === Math.floor(rowInfo.index / 2) ? 'on' : ''} />
              ))}
            </div>
            <div className="row-nav">
              <button className="pill light tiny" onClick={() => worldRef.current?.scrollAisle(-1)}>↑ up</button>
              <button className="pill light tiny" onClick={() => worldRef.current?.scrollAisle(1)}>↓ down</button>
              <button className="pill light" onClick={toTop}>Lift the roof</button>
            </div>
          </div>
        </>
      )}

      {inCoach && topMode && (
        <>
          <div className="hint-pill">DRAG TO SLIDE ALONG THE COACH · CLICK A SEAT</div>
          <div className="legend glass">
            <div className="legend-row"><i style={{ background: SEAT_COLORS.free }} /> Available</div>
            <div className="legend-row"><i style={{ background: SEAT_COLORS.booked }} /> Booked</div>
            <div className="legend-row"><i style={{ background: SEAT_COLORS.pick }} /> Your pick</div>
            <div className="legend-sep" />
            <div className="mono tiny">SEATS LEFT</div>
            <div className="legend-left"><b>{seatsLeft}</b><span>/ {flatSeats.length}</span></div>
            <div className="bar"><span style={{ width: `${(seatsLeft / flatSeats.length) * 100}%` }} /></div>
            <div className="mono tiny credit">On-board TV: Tu Mil Jaaye · KING</div>
          </div>
          <SeatTray
            coach={coach}
            deck={deck}
            seats={seats[deck] || []}
            booked={booked}
            selected={selected}
            onPick={handleSeatClick}
            total={baseFare}
            onContinue={goCheckout}
            onDeck={(d) => { setDeck(d); worldRef.current?.setDeck(d); }}
            decks={decks}
          />
        </>
      )}

      {stage === 'seat' && activeSeat && (
        <BoardingPass
          coach={coach}
          route={route}
          night={night}
          seat={seatById.get(activeSeat)}
          fare={seatPrice(coach, route, seatById.get(activeSeat))}
          onBook={() => { setSelected((p) => (p.includes(activeSeat) ? p : [...p, activeSeat])); setStage('checkout'); worldRef.current?.applyStage('checkout'); }}
          onMore={toWalk}
          onBack={toWalk}
          onNextCoach={() => { changeCoach(1); }}
        />
      )}

      {stage === 'checkout' && (
        <CheckoutSheet
          coach={coach}
          route={route}
          night={night}
          selectedSeats={selectedSeats}
          boardIdx={boardIdx}
          dropIdx={dropIdx}
          setBoardIdx={setBoardIdx}
          setDropIdx={setDropIdx}
          passengers={passengers}
          setPassengers={setPassengers}
          contact={contact}
          setContact={setContact}
          addons={addons}
          setAddons={setAddons}
          payMethod={payMethod}
          setPayMethod={setPayMethod}
          baseFare={baseFare}
          addonTotal={addonTotal}
          gst={gst}
          fee={fee}
          total={total}
          onBack={() => { setStage('cabin'); worldRef.current?.enterCoach(); }}
          onPay={pay}
        />
      )}

      {stage === 'paying' && <Paying step={payStep} />}

      {stage === 'ticket' && (
        <Ticket
          coach={coach}
          route={route}
          night={night}
          selectedSeats={selectedSeats}
          boardIdx={boardIdx}
          dropIdx={dropIdx}
          passengers={passengers}
          total={total}
          pnr={pnrCode}
          onAgain={resetTrip}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* loader                                                             */
/* ------------------------------------------------------------------ */

function Loader({ onDone }) {
  const logoRef = useRef(null);
  useEffect(() => {
    const tl = gsap.timeline();
    tl.fromTo(logoRef.current,
      { x: -260, filter: 'blur(9px)', opacity: 0 },
      { x: 22, filter: 'blur(0px)', opacity: 1, duration: 0.62, ease: 'power3.out' })
      .to(logoRef.current, { x: 0, duration: 0.42, ease: 'power2.out' })
      .fromTo('.loader-lamps', { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.62);
    return () => tl.kill();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const el = logoRef.current;
      if (!el) return;
      const nav = document.querySelector('.logo-pill');
      const r = nav?.getBoundingClientRect();
      if (!r) return;
      const cr = el.getBoundingClientRect();
      const dx = r.left + 12 - cr.left;
      const dy = r.top + r.height / 2 - (cr.top + cr.height / 2);
      const scale = (r.height - 12) / cr.height;
      gsap.to('.loader-white', { opacity: 0, duration: 0.55, delay: 0.1 });
      gsap.to(el, {
        x: dx, y: dy, scale, rotateY: 360, rotateZ: -3, duration: 0.85, ease: 'power3.inOut',
        onComplete: () => onDone(),
      });
    }, 2350);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div className="loader">
      <div className="loader-white" />
      <div className="loader-logo" ref={logoRef}>
        <LogoMark />
        <Wordmark />
      </div>
      <div className="loader-lamps" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* route picker                                                       */
/* ------------------------------------------------------------------ */

function RoutePicker({ routeIndex, dateIndex, nights, onRoute, onDate, onClose }) {
  return (
    <>
      <div className="picker-scrim" onClick={onClose} />
      <div className="picker glass-strong">
        <div className="mono picker-label">WHERE TO?</div>
        <div className="route-list">
          {ROUTES.map((r, i) => (
            <button key={r.id} className={`route-row ${i === routeIndex ? 'on' : ''}`} onClick={() => onRoute(i)}>
              <span className="codes">{r.fromCode} <span className="dash">→</span> {r.toCode}</span>
              <span className="names">{r.from} → {r.to}</span>
              <span className="km mono">{r.km} km</span>
            </button>
          ))}
        </div>
        <div className="mono picker-label when">WHEN?</div>
        <div className="date-chips">
          {nights.map((n, i) => (
            <button key={n.key} className={`date-chip ${i === dateIndex ? 'on' : ''}`} onClick={() => onDate(i)}>
              <span className="mono day">{n.day.toUpperCase()}</span>
              <span className="dnum">{n.dateNo}</span>
              <span className="mono mon">{n.month.toUpperCase()}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* showroom card                                                      */
/* ------------------------------------------------------------------ */

function ShowroomCard({ coach, index, total, route, seatsLeft, seatsTotal, onPick, onEnter }) {
  return (
    <div className="card glass">
      <div className="card-top">
        <div className="card-left">
          <div className="index-row">
            <span className="mono idx">{String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}</span>
            <span className="dashes">
              {COACHES.map((c, i) => <i key={c.id} className={i === index ? 'on' : ''} />)}
            </span>
            <span className="rating">★ {coach.rating.toFixed(1)} <span className="mono rev">({coach.reviews.toLocaleString('en-IN')} REVIEWS)</span></span>
          </div>
          <h2 className="tagline">{coach.tagline} <em>{coach.taglineItalic}</em></h2>
          <p className="blurb">{coach.blurb}</p>
          <div className="amenities mono">
            {coach.amenities.slice(0, 4).join(' · ')} <span className="more">+{Math.max(coach.amenities.length - 4, 0)}</span>
          </div>
        </div>
        <div className="card-right">
          <div className="coach-pills">
            {COACHES.map((c, i) => (
              <button key={c.id} className={`coach-pill ${i === index ? 'on' : ''}`} onClick={() => onPick(i)}>
                <i style={{ background: c.theme.bg2 }} /> {c.name.charAt(0) + c.name.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
          <button className="cta" onClick={onEnter}>Step inside {coach.name.charAt(0) + coach.name.slice(1).toLowerCase()} <span>→</span></button>
        </div>
      </div>
      <div className="card-rule" />
      <div className="figures">
        <Figure label="COACH" value={coach.type} sub={`${coach.layout} · ${coach.engine.split(' · ')[0]}`} />
        <Figure label="LAYOUT" value={coach.layout} sub={coach.decks.map((d) => d.type === 'recliner' ? 'Recliners' : d.id === 'upper' ? 'Berths above' : 'Berths').join(' · ')} />
        <Figure label="DEPARTS → ARRIVES" value={`${coach.departs} → ${coach.arrives}`} sup={coach.plusDay ? '+1' : ''} sub={`${route.fromCode} → ${route.toCode}`} />
        <Figure label="DURATION" value={coach.duration} sub={`${route.km} km`} />
        <Figure label="SEATS LEFT" value={String(seatsLeft)} sub={`of ${seatsTotal}`} bar={(seatsLeft / seatsTotal) * 100} big />
        <Figure label="FARE FROM" value={inr(coach.price)} sub={coach.priceUnit + ' · incl. A/C'} big />
      </div>
    </div>
  );
}

function Figure({ label, value, sub, sup, bar, big }) {
  return (
    <div className="figure">
      <div className="mono fig-label">{label}</div>
      <div className={`fig-value ${big ? 'big' : ''}`}>{value}{sup && <sup>{sup}</sup>}</div>
      {bar != null && <div className="bar"><span style={{ width: `${bar}%` }} /></div>}
      <div className="fig-sub">{sub}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* seat tray                                                          */
/* ------------------------------------------------------------------ */

function SeatTray({ coach, deck, seats, booked, selected, onPick, total, onContinue, onDeck, decks }) {
  const deckDef = decks.find((d) => d.id === deck);
  return (
    <div className="tray glass">
      <div className="tray-map">
        <div className="mono tiny">{deckDef ? deckDef.name.toUpperCase() : ''} MAP</div>
        <div className="mini-map">
          <div className="mini-grid">
            {seats.map((s) => {
              const st = booked.has(s.id) ? 'booked' : selected.includes(s.id) ? 'pick' : 'free';
              return (
                <button
                  key={s.id}
                  className={`mini-seat ${st}`}
                  onClick={() => onPick(s.id)}
                  title={s.id}
                />
              );
            })}
          </div>
          <span className="mono front">FRONT →</span>
        </div>
      </div>
      <div className="tray-mid">
        {selected.length === 0 ? (
          <>
            <div className="mono tiny">NO SEATS PICKED YET</div>
            <div className="tray-hint">● Tap a green-lit seat to sit in it</div>
          </>
        ) : (
          <>
            <div className="mono tiny">{selected.length} SEAT{selected.length > 1 ? 'S' : ''} PICKED</div>
            <div className="tray-hint">{selected.join(' · ')}</div>
          </>
        )}
        {decks.length > 1 && (
          <div className="deck-switch">
            {decks.map((d) => (
              <button key={d.id} className={deck === d.id ? 'on' : ''} onClick={() => onDeck(d.id)}>
                {d.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="tray-total">
        <div className="mono tiny">TOTAL</div>
        <div className="amount">{inr(total)}</div>
      </div>
      <button className="cta small" disabled={!selected.length} onClick={onContinue}>Continue →</button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* boarding pass                                                      */
/* ------------------------------------------------------------------ */

function BoardingPass({ coach, route, night, seat, fare, onBook, onMore, onBack, onNextCoach }) {
  if (!seat) return null;
  const deckName = seat.deck === 'upper' ? 'UPPER DECK' : 'LOWER DECK';
  const kind = seat.kind === 'berth' ? 'SLEEPER' : seat.kind === 'suite' ? 'SUITE' : 'SEATER';
  return (
    <div className="pass-wrap">
      <div className="pass">
        <div className="pass-head">
          <span className="mono">◀ BOARDING PASS · {coach.name}</span>
          <span className="mono">{kind} · {seat.position.toUpperCase()}</span>
          <span className="mono deck">{deckName}</span>
          <span className="notch" />
        </div>
        <div className="pass-body">
          <div className="pass-main">
            <div className="pass-codes">
              <div>
                <div className="code">{route.fromCode}</div>
                <div className="mono city">{route.from} · {coach.departs}</div>
              </div>
              <div className="pass-mid">
                <div className="mono dur">{coach.duration}</div>
                <div className="bus-icon">▭</div>
              </div>
              <div className="right">
                <div className="code">{route.toCode}</div>
                <div className="mono city">{route.to} · {coach.arrives}{coach.plusDay ? ' +1' : ''}</div>
              </div>
            </div>
            <div className="pass-figures">
              <div><div className="mono k">DATE</div><div className="v">{night.long}</div></div>
              <div><div className="mono k">BOARDING</div><div className="v">{route.board[0].split(' ')[0]}</div></div>
              <div><div className="mono k">TYPE</div><div className="v">{seat.position.split(' ')[0].replace(/^./, (c) => c.toUpperCase())}</div></div>
              <div><div className="mono k">FARE</div><div className="v">{inr(fare)}</div></div>
            </div>
          </div>
          <div className="pass-stub">
            <div className="mono k">{seat.kind === 'berth' ? 'BERTH' : seat.kind === 'suite' ? 'SUITE' : 'SEAT'}</div>
            <div className="stub-code">{seat.id}</div>
            <div className="barcode" />
          </div>
        </div>
      </div>
      <div className="pass-actions">
        <button className="cta" onClick={onBook}>Book {seat.id} · {inr(fare)} <span>→</span></button>
        <button className="pill ghost" onClick={onMore}>＋ Add & pick more</button>
      </div>
      <div className="pass-links">
        <button className="pill tiny-ghost" onClick={onBack}>← Back to aisle</button>
        <span className="serif-italic">Not satisfied?</span>
        <button className="pill tiny-ghost" onClick={onNextCoach}>See {COACHES[(COACHES.findIndex((c) => c.id === coach.id) + 1) % COACHES.length].name} →</button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* checkout                                                           */
/* ------------------------------------------------------------------ */

function CheckoutSheet(props) {
  const {
    coach, route, night, selectedSeats, boardIdx, dropIdx, setBoardIdx, setDropIdx,
    passengers, setPassengers, contact, setContact, addons, setAddons,
    payMethod, setPayMethod, baseFare, addonTotal, gst, fee, total, onBack, onPay,
  } = props;

  const setPass = (id, k, v) => setPassengers((p) => ({ ...p, [id]: { ...(p[id] || {}), [k]: v } }));

  return (
    <aside className="sheet glass-strong">
      <div className="sheet-head">
        <div className="mono step">STEP 2 OF 2 <span className="step-bar"><i /><i /></span></div>
        <div className="sheet-title">Review <em>& pay</em></div>
        <button className="pill ghost back" onClick={onBack}>← Seats</button>
      </div>

      <div className="sheet-scroll">
        <div className="trip-card">
          <div className="trip-top">
            <span className="mono">{coach.name} · {coach.type.toUpperCase()}</span>
            <span className="mono">{night.long.toUpperCase()}</span>
          </div>
          <div className="trip-times">
            <div>
              <div className="time">{coach.departs}</div>
              <div className="mono city">{route.from}</div>
            </div>
            <div className="trip-mid">
              <div className="mono">{coach.duration}</div>
              <div className="dash-line"><span>▭</span></div>
            </div>
            <div className="right">
              <div className="time">{coach.arrives}<sup>+1</sup></div>
              <div className="mono city">{route.to}</div>
            </div>
          </div>
          <div className="seat-chips">
            {selectedSeats.map((s) => <span key={s.id} className="seat-chip">{s.id} <b>{inr(seatPrice(coach, route, s))}</b></span>)}
          </div>
        </div>

        <div className="step-block">
          <div className="mono step-label"><b>1</b> BOARDING POINT</div>
          {route.board.map((p, i) => (
            <button key={p} className={`radio-row ${i === boardIdx ? 'on' : ''}`} onClick={() => setBoardIdx(i)}>
              <i className="dot" />
              <span>{p}</span>
              <span className="mono time">{addMinutes(coach.departs, i * 25)}</span>
            </button>
          ))}
        </div>

        <div className="step-block">
          <div className="mono step-label"><b>2</b> DROPPING POINT</div>
          {route.drop.map((p, i) => (
            <button key={p} className={`radio-row ${i === dropIdx ? 'on' : ''}`} onClick={() => setDropIdx(i)}>
              <i className="dot" />
              <span>{p}</span>
              <span className="mono time">{addMinutes(coach.arrives, (i - 1) * 30)}</span>
            </button>
          ))}
        </div>

        <div className="step-block">
          <div className="mono step-label"><b>3</b> PASSENGERS <span className="count">{selectedSeats.length}</span></div>
          {selectedSeats.map((s) => (
            <div key={s.id} className="pax-row">
              <span className="pax-seat">{s.id}</span>
              <input placeholder="Name" value={passengers[s.id]?.name || ''} onChange={(e) => setPass(s.id, 'name', e.target.value)} />
              <input placeholder="Age" className="age" value={passengers[s.id]?.age || ''} onChange={(e) => setPass(s.id, 'age', e.target.value)} />
              <div className="gender">
                {['M', 'F', 'O'].map((g) => (
                  <button key={g} className={passengers[s.id]?.gender === g ? 'on' : ''} onClick={() => setPass(s.id, 'gender', g)}>{g}</button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="step-block">
          <div className="mono step-label"><b>4</b> CONTACT FOR THE E-TICKET</div>
          <div className="contact-row">
            <input placeholder="Mobile number" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} />
            <input placeholder="Email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} />
          </div>
        </div>

        <div className="step-block">
          <div className="mono step-label"><b>5</b> ADD-ONS</div>
          <button className={`addon ${addons.insurance ? 'on' : ''}`} onClick={() => setAddons({ ...addons, insurance: !addons.insurance })}>
            <i className="box" /> Travel insurance <span className="mono">₹29 / passenger</span>
          </button>
          <button className={`addon ${addons.cancel ? 'on' : ''}`} onClick={() => setAddons({ ...addons, cancel: !addons.cancel })}>
            <i className="box" /> Free cancellation <span className="mono">₹99 · until 6h before</span>
          </button>
          <button className={`addon ${addons.dinner ? 'on' : ''}`} onClick={() => setAddons({ ...addons, dinner: !addons.dinner })}>
            <i className="box" /> Dinner box <span className="mono">₹149 / passenger</span>
          </button>
        </div>

        <div className="step-block">
          <div className="mono step-label"><b>6</b> PAY WITH</div>
          <div className="pay-tabs">
            {['upi', 'card', 'netbanking'].map((m) => (
              <button key={m} className={payMethod === m ? 'on' : ''} onClick={() => setPayMethod(m)}>
                {m === 'upi' ? 'UPI' : m === 'card' ? 'Card' : 'Net banking'}
              </button>
            ))}
          </div>
          {payMethod === 'upi' && <input className="pay-input" placeholder="yourname@upi" />}
          {payMethod === 'card' && (
            <div className="card-fields">
              <input className="pay-input" placeholder="Card number" inputMode="numeric" />
              <div className="two">
                <input className="pay-input" placeholder="MM / YY" />
                <input className="pay-input" placeholder="CVV" />
              </div>
            </div>
          )}
          {payMethod === 'netbanking' && (
            <select className="pay-input"><option>Choose your bank</option><option>HDFC Bank</option><option>ICICI Bank</option><option>SBI</option><option>Axis Bank</option></select>
          )}
          <p className="demo-note">Demo checkout · no real payment is taken.</p>
        </div>

        <div className="bill">
          <div className="bill-row"><span>Base fare</span><span>{inr(baseFare)}</span></div>
          <div className="bill-row"><span>Add-ons</span><span>{inr(addonTotal)}</span></div>
          <div className="bill-row"><span>GST 5%</span><span>{inr(gst)}</span></div>
          <div className="bill-row"><span>Convenience fee</span><span>{inr(fee)}</span></div>
        </div>
      </div>

      <div className="sheet-foot">
        <div>
          <div className="mono tiny">TO PAY</div>
          <div className="total">{inr(total)}</div>
        </div>
        <button className="cta" onClick={onPay}>🔒 Pay securely</button>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* paying + ticket                                                    */
/* ------------------------------------------------------------------ */

function Paying({ step }) {
  const steps = ['Payment authorised', 'Seats locked on the coach', 'Issuing your e-ticket'];
  return (
    <div className="paying">
      <div className="paying-card">
        <div className="mono tiny">HOLD ON</div>
        <h2>Confirming your journey</h2>
        <div className="paying-steps">
          {steps.map((s, i) => (
            <div key={s} className={`paying-step ${step > i ? 'done' : ''}`}>
              <i>{step > i ? '✓' : ''}</i> {s}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Ticket({ coach, route, night, selectedSeats, boardIdx, dropIdx, passengers, total, pnr, onAgain }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(`JAIPUR ROADWAYS|${pnr}|${coach.name}|${selectedSeats.map((s) => s.id).join(',')}`, {
      margin: 1, width: 240, color: { dark: '#15130f', light: '#f6f2ea' },
    }).then(setQr).catch(() => {});
  }, [pnr, coach, selectedSeats]);

  const bars = useMemo(() => {
    let h = 7;
    for (const ch of pnr) h = (h * 31 + ch.charCodeAt(0)) % 9973;
    return Array.from({ length: 46 }, (_, i) => 1 + ((h >> i % 12) & 1) + (i % 3 === 0 ? 1 : 0));
  }, [pnr]);

  function calendar() {
    const d = night.date;
    const stamp = (hh, mm, dayOffset = 0) => {
      const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, hh, mm);
      return dt.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    };
    const [dh, dm] = coach.departs.split(':').map(Number);
    const [ah, am] = coach.arrives.split(':').map(Number);
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jaipur Roadways//EN', 'BEGIN:VEVENT',
      `UID:${pnr}@dhamtariroadways`, `DTSTAMP:${stamp(0, 0)}`,
      `DTSTART:${stamp(dh, dm)}`, `DTEND:${stamp(ah, am, 1)}`,
      `SUMMARY:${coach.name} · ${route.from} → ${route.to}`,
      `DESCRIPTION:PNR ${pnr} · Seats ${selectedSeats.map((s) => s.id).join(', ')} · Boarding ${route.board[boardIdx]}`,
      `LOCATION:${route.board[boardIdx]}, ${route.from}`, 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url; a.download = `dhamtari-${pnr}.ics`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="ticket-wrap">
      <div className="ticket">
        <div className="ticket-head">
          <div className="ticket-head-left">
            <div className="mono">E-TICKET · {coach.type.toUpperCase()}</div>
            <div className="ticket-coach">{coach.name}</div>
          </div>
          <div className="confirmed">✓ Booking confirmed</div>
          <div className="pnr">
            <div className="mono tiny">PNR</div>
            <div className="pnr-code">{pnr}</div>
          </div>
          <span className="notch left" /><span className="notch right" />
        </div>
        <div className="ticket-body">
          <div className="ticket-main">
            <div className="ticket-codes">
              <div>
                <div className="code">{route.fromCode}</div>
                <div className="mono city">{route.from} · {coach.departs}</div>
              </div>
              <div className="ticket-mid">
                <div className="bus-icon">▭</div>
                <div className="mono">{coach.duration}</div>
                <div className="mono">{route.km} km</div>
              </div>
              <div className="right">
                <div className="code">{route.toCode}</div>
                <div className="mono city">{route.to} · {coach.arrives}</div>
              </div>
            </div>
            <div className="ticket-grid">
              <div><div className="mono k">DATE</div><div className="v">{night.long}</div></div>
              <div><div className="mono k">BOARDING AT</div><div className="v">{route.board[boardIdx]}</div></div>
              <div><div className="mono k">DROPPING AT</div><div className="v">{route.drop[dropIdx]}</div></div>
              <div><div className="mono k">COACH</div><div className="v">{coach.name} · {coach.reg}</div></div>
              <div><div className="mono k">AMOUNT PAID</div><div className="v">{inr(total)}</div></div>
              <div><div className="mono k">CONTACT</div><div className="v">—</div></div>
            </div>
            <div className="ticket-seats">
              {selectedSeats.map((s, i) => (
                <div key={s.id} className="ticket-seat">
                  <span className="seat-no">{s.id}</span>
                  <span>Passenger {i + 1}</span>
                  <span className="mono muted">{s.type} · {s.position}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="ticket-stub">
            {qr && <img src={qr} alt="QR code for this ticket" />}
            <p className="mono note">Show this at the door. Boarding closes 10 min before departure.</p>
            <div className="barcode-big">
              {bars.map((w, i) => <i key={i} style={{ width: w, height: i % 7 === 0 ? 26 : 20 }} />)}
            </div>
          </div>
        </div>
      </div>
      <div className="ticket-actions">
        <button className="cta" onClick={onAgain}>Book another trip <span>→</span></button>
        <button className="pill ghost" onClick={() => window.print()}>⤓ Download / print</button>
        <button className="pill ghost" onClick={calendar}>▤ Add to calendar</button>
      </div>
    </div>
  );
}
