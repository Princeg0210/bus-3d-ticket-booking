// Fleet, routes, fares and seat maps. Everything is made up and lives in the browser.

export const ROUTES = [
  {
    id: 'jai-del',
    from: 'Jaipur', to: 'Delhi', fromCode: 'JAI', toCode: 'DEL', km: 280, factor: 1,
    board: ['Sindhi Camp', 'Narayan Singh Circle', 'Ajmer Road Bypass'],
    drop: ['Kashmere Gate ISBT', 'Dhaula Kuan', 'Gurugram Bus Stand'],
  },
  {
    id: 'jai-udr',
    from: 'Jaipur', to: 'Udaipur', fromCode: 'JAI', toCode: 'UDR', km: 395, factor: 1.02,
    board: ['Sindhi Camp', 'Jagatpura', 'Ajmer Road Bypass'],
    drop: ['Udiapole', 'Fatehsagar', 'Rampura Circle'],
  },
  {
    id: 'jai-agr',
    from: 'Jaipur', to: 'Agra', fromCode: 'JAI', toCode: 'AGR', km: 240, factor: 0.9,
    board: ['Sindhi Camp', 'Narayan Singh Circle', 'Bharatpur Road'],
    drop: ['Idgah Bus Stand', 'Taj Mahal East Gate', 'Mathura Bypass'],
  },
  {
    id: 'jai-amd',
    from: 'Jaipur', to: 'Ahmedabad', fromCode: 'JAI', toCode: 'AMD', km: 660, factor: 1.12,
    board: ['Sindhi Camp', 'Ajmer Road Bypass', 'Kishangarh Toll'],
    drop: ['Paldi', 'Geeta Mandir', 'Maninagar'],
  },
  {
    id: 'jai-jdh',
    from: 'Jaipur', to: 'Jodhpur', fromCode: 'JAI', toCode: 'JDH', km: 335, factor: 0.95,
    board: ['Sindhi Camp', 'Ajmer Road Bypass', 'Pali Bypass'],
    drop: ['Raika Bagh', 'Mandore', 'Airport Road'],
  },
];

// A seat block: how one deck is laid out.
const reclinerDeck = (rows, left, right, startRow = 1, prefix = '') => ({
  id: 'lower', name: 'Lower deck', type: 'recliner', rows, left, right, startRow, prefix,
});
const berthDeck = (id, name, count, prefix) => ({ id, name, type: 'berth', count, prefix });
const suiteDeck = (rows) => ({ id: 'lower', name: 'Suites', type: 'suite', rows });

export const COACHES = [
  {
    id: 'zephyr', name: 'ZEPHYR', type: 'A/C Semi-Sleeper', layout: '2+2',
    tagline: 'Recline all the way.', taglineItalic: 'Sleep like a stone.',
    blurb: 'Wide recliners on a single deck, curtains on every window.',
    amenities: ['Wi-Fi', 'Charging', 'Blanket', 'Water', 'Reading light', 'CCTV'],
    rating: 4.4, reviews: 2187,
    departs: '20:15', arrives: '01:55', duration: '5h 40m', plusDay: 1,
    price: 899, priceUnit: 'per seat',
    theme: { bg1: '#052522', bg2: '#0f9b8e', text: '#eafffb', accent: '#2fe0c6', deep: '#041a18' },
    decks: [reclinerDeck(12, 2, 2)],
    engine: 'Diesel · 6 speed',
    reg: 'RJ 14 ZP 4412',
  },
  {
    id: 'volt', name: 'VOLT', type: 'Electric Semi-Sleeper', layout: '2+1',
    tagline: 'Silent all night.', taglineItalic: 'Charged by morning.',
    blurb: 'An electric coach with 2+1 recliners and a quiet cabin.',
    amenities: ['Wi-Fi', 'Charging', 'Blanket', 'Water', 'No engine noise'],
    rating: 4.7, reviews: 986,
    departs: '21:00', arrives: '02:45', duration: '5h 45m', plusDay: 1,
    price: 1149, priceUnit: 'per seat',
    theme: { bg1: '#071a2c', bg2: '#1474c4', text: '#eaf4ff', accent: '#63c8ff', deep: '#05121f' },
    decks: [reclinerDeck(13, 2, 1)],
    engine: 'Electric · 480 kWh',
    reg: 'RJ 14 EV 7781',
  },
  {
    id: 'orion', name: 'ORION', type: 'A/C Seater + Sleeper', layout: '2+1',
    tagline: 'Recline below.', taglineItalic: 'Stretch out above.',
    blurb: 'Semi-sleeper recliners on the lower deck, private sleeper berths stacked above.',
    amenities: ['Wi-Fi', 'Charging', 'Blanket', 'Water', 'Curtains', 'Reading light'],
    rating: 4.6, reviews: 3172,
    departs: '21:30', arrives: '03:15', duration: '5h 45m', plusDay: 1,
    price: 1099, priceUnit: 'per berth',
    theme: { bg1: '#0a1730', bg2: '#2a4fa6', text: '#eef2ff', accent: '#f2c46d', deep: '#070f22' },
    decks: [reclinerDeck(8, 2, 2), berthDeck('upper', 'Upper deck', 13, 'U')],
    engine: 'Diesel · 6 speed',
    reg: 'RJ 14 NJ 2485',
  },
  {
    id: 'eclipse', name: 'ECLIPSE', type: 'A/C Sleeper', layout: '2+1',
    tagline: 'Flat beds, both decks.', taglineItalic: 'Arrive rested.',
    blurb: 'Double berths on two decks with curtains, a mattress and a reading lamp.',
    amenities: ['Wi-Fi', 'Charging', 'Mattress', 'Blanket', 'Curtains', 'Pillow'],
    rating: 4.8, reviews: 1504,
    departs: '22:00', arrives: '03:35', duration: '5h 35m', plusDay: 1,
    price: 1599, priceUnit: 'per berth',
    theme: { bg1: '#2a0710', bg2: '#c21b32', text: '#fff0f2', accent: '#ff8fa3', deep: '#1c0409' },
    decks: [berthDeck('lower', 'Lower deck', 15, 'L'), berthDeck('upper', 'Upper deck', 15, 'U')],
    engine: 'Diesel · 6 speed',
    reg: 'RJ 14 EC 9021',
  },
  {
    id: 'monarch', name: 'MONARCH', type: 'Private Suites', layout: '1+1',
    tagline: 'Walnut doors.', taglineItalic: 'Your own cabin.',
    blurb: 'Six private suites with sliding walnut doors, a full bed and a screen.',
    amenities: ['Wi-Fi', 'Charging', 'Full bed', 'Walnut cabin', 'Washroom', 'Attendant'],
    rating: 4.9, reviews: 412,
    departs: '22:30', arrives: '04:10', duration: '5h 40m', plusDay: 1,
    price: 3299, priceUnit: 'per suite',
    theme: { bg1: '#1d160d', bg2: '#8a6a3c', text: '#fff6e8', accent: '#f3d9a4', deep: '#120d07' },
    decks: [suiteDeck(6)],
    engine: 'Diesel · 6 speed',
    reg: 'RJ 14 MN 0034',
  },
];

export const SEAT_COLORS = { free: '#3cf08f', booked: '#ff4b5c', pick: '#ffc64a' };

// ---------- seat maps ----------

const LETTERS = ['A', 'B', 'C', 'D'];

function buildDeck(deck, coachId) {
  const seats = [];
  if (deck.type === 'berth') {
    // berths alternate lower/upper half on the deck, 2+1 per row
    const rows = Math.ceil(deck.count / 3);
    let n = 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 3 && n <= deck.count; c++, n++) {
        seats.push({
          id: deck.prefix + n,
          deck: deck.id,
          kind: 'berth',
          type: c === 2 ? 'Single berth' : 'Double berth',
          position: c === 2 ? 'aisle side' : c === 0 ? 'window half' : 'aisle half',
          row: r, col: c, cols: 3,
        });
      }
    }
    return seats;
  }
  if (deck.type === 'suite') {
    for (let r = 0; r < deck.rows; r++) {
      for (let c = 0; c < 2; c++) {
        seats.push({
          id: 'S' + (r + 1) + (c === 0 ? 'L' : 'R'),
          deck: deck.id,
          kind: 'suite',
          type: 'Private suite',
          position: c === 0 ? 'left cabin' : 'right cabin',
          row: r, col: c, cols: 2,
        });
      }
    }
    return seats;
  }
  // recliners: left block + right block
  for (let r = 0; r < deck.rows; r++) {
    const rowNo = deck.startRow + r;
    const cols = deck.left + deck.right;
    for (let c = 0; c < cols; c++) {
      const letter = LETTERS[c] || String(c);
      const isWindow = c === 0 || c === cols - 1;
      seats.push({
        id: `${rowNo}${letter}`,
        deck: deck.id,
        kind: 'recliner',
        type: isWindow ? 'Recliner · window' : 'Recliner · aisle',
        position: isWindow ? 'window' : 'aisle',
        row: r, col: c, cols,
      });
    }
  }
  return seats;
}

export function seatMapFor(coach) {
  const map = {};
  for (const deck of coach.decks) map[deck.id] = buildDeck(deck, coach.id);
  return map;
}

export function seatPrice(coach, route, seat) {
  let base = coach.price * route.factor;
  if (seat.kind === 'berth') base += 100;
  if (seat.kind === 'suite') base += 1400;
  return Math.round(base / 10) * 10 - 1;
}

// ---------- seeded booked seats ----------

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry(seed) {
  let a = seed;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const bookedCache = new Map();

export function bookedFor(coach, route, dateKey) {
  const key = `${coach.id}|${route.id}|${dateKey}`;
  if (bookedCache.has(key)) return bookedCache.get(key);
  const rnd = mulberry(hash(key));
  const set = new Set();
  const map = seatMapFor(coach);
  for (const deckId of Object.keys(map)) {
    for (const seat of map[deckId]) {
      const chance = seat.position.includes('window') ? 0.32 : 0.18;
      if (rnd() < chance) set.add(seat.id);
    }
  }
  bookedCache.set(key, set);
  return set;
}

export function allSeats(coach) {
  const map = seatMapFor(coach);
  return Object.values(map).flat();
}

// ---------- dates ----------

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function nextNights(n = 7, from = new Date()) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    out.push({
      date: d,
      key: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`,
      day: DAYS[d.getDay()],
      dateNo: d.getDate(),
      month: MONTHS[d.getMonth()],
      long: `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`,
      label: i === 0 ? 'Tonight' : i === 1 ? 'Tomorrow' : null,
    });
  }
  return out;
}

export function addMinutes(hhmm, mins) {
  const [h, m] = hhmm.split(':').map(Number);
  const t = (h * 60 + m + mins) % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export function durationMinutes(coach) {
  const [dh, dm] = coach.departs.split(':').map(Number);
  const [ah, am] = coach.arrives.split(':').map(Number);
  let mins = ah * 60 + am - (dh * 60 + dm);
  if (mins < 0) mins += 24 * 60;
  return mins;
}

export function pnr() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
