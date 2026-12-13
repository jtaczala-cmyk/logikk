/* Pure Logic local step coach. No network calls. */
(function () {
  'use strict';
  window.PURE_LOGIC_COACH_ENABLED = window.PURE_LOGIC_COACH_ENABLED !== false; // kill-switch: set to false to disable the coach
  if (window.PURE_LOGIC_COACH_ENABLED === false) return;

  var LAYER_ALPHA = 0.72;
  var SAVE_KEY = 'logikk_save_v1';
  var ALL = 511;

  var ROW = [], COL = [], BOX = [], UNITS = [], PEERS = [];
  var POP = [];
  (function geometry() {
    var i, u, s, k, c, x;
    for (i = 0; i < 81; i++) {
      ROW[i] = (i / 9) | 0;
      COL[i] = i % 9;
      BOX[i] = ((ROW[i] / 3) | 0) * 3 + ((COL[i] / 3) | 0);
    }
    for (u = 0; u < 27; u++) UNITS[u] = [];
    for (i = 0; i < 81; i++) {
      UNITS[ROW[i]].push(i);
      UNITS[9 + COL[i]].push(i);
      UNITS[18 + BOX[i]].push(i);
    }
    for (i = 0; i < 81; i++) {
      s = {};
      for (k = 0; k < 9; k++) {
        if (UNITS[ROW[i]][k] !== i) s[UNITS[ROW[i]][k]] = 1;
        if (UNITS[9 + COL[i]][k] !== i) s[UNITS[9 + COL[i]][k]] = 1;
        if (UNITS[18 + BOX[i]][k] !== i) s[UNITS[18 + BOX[i]][k]] = 1;
      }
      PEERS[i] = [];
      for (x in s) if (Object.prototype.hasOwnProperty.call(s, x)) PEERS[i].push(+x);
    }
    for (i = 0; i < 512; i++) {
      c = 0;
      x = i;
      while (x) { c += x & 1; x >>= 1; }
      POP[i] = c;
    }
  })();

  function bit(d) { return 1 << (d - 1); }
  function digitOf(m) {
    var d;
    for (d = 1; d <= 9; d++) if (m === bit(d)) return d;
    return 0;
  }
  function digitsOf(m) {
    var r = [], d;
    for (d = 1; d <= 9; d++) if (m & bit(d)) r.push(d);
    return r;
  }
  function candidates(g) {
    var c = [], i, m, k, v;
    for (i = 0; i < 81; i++) {
      if (g[i]) { c.push(0); continue; }
      m = ALL;
      for (k = 0; k < PEERS[i].length; k++) {
        v = g[PEERS[i][k]];
        if (v) m &= ~bit(v);
      }
      c.push(m);
    }
    return c;
  }
  function findSingle(g) {
    var c = candidates(g), i, u, d, b, at, n, has, k, j;
    for (i = 0; i < 81; i++) if (!g[i] && POP[c[i]] === 1) return { i: i, d: digitOf(c[i]), kind: 'naked' };
    for (u = 0; u < 27; u++) {
      for (d = 1; d <= 9; d++) {
        b = bit(d);
        at = -1;
        n = 0;
        has = false;
        for (k = 0; k < 9; k++) {
          j = UNITS[u][k];
          if (g[j] === d) { has = true; break; }
          if (c[j] & b) { n++; at = j; }
        }
        if (!has && n === 1) return { i: at, d: d, kind: 'hidden', unit: u };
      }
    }
    return null;
  }
  function blockersFor(g, i, answer) {
    var out = [], d, where, at, k, j, r, c, b;
    r = ROW[i];
    c = COL[i];
    b = BOX[i];
    for (d = 1; d <= 9; d++) {
      if (d === answer) continue;
      where = '';
      at = -1;
      for (k = 0; k < 9; k++) {
        j = UNITS[r][k];
        if (j !== i && g[j] === d) { where = 'row'; at = j; break; }
      }
      if (!where) {
        for (k = 0; k < 9; k++) {
          j = UNITS[9 + c][k];
          if (j !== i && g[j] === d) { where = 'col'; at = j; break; }
        }
      }
      if (!where) {
        for (k = 0; k < 9; k++) {
          j = UNITS[18 + b][k];
          if (j !== i && g[j] === d) { where = 'box'; at = j; break; }
        }
      }
      if (where) out.push({ d: d, where: where, at: at });
    }
    return out;
  }
  function hiddenReasons(g, unit, digit, target) {
    var reasons = [], cells = UNITS[unit], k, j, p, peer, where;
    for (k = 0; k < 9; k++) {
      j = cells[k];
      if (j === target) continue;
      if (g[j]) { reasons.push({ i: j, kind: 'filled', v: g[j] }); continue; }
      for (p = 0; p < PEERS[j].length; p++) {
        peer = PEERS[j][p];
        if (g[peer] !== digit) continue;
        where = 'box';
        if (ROW[peer] === ROW[j]) where = 'row';
        else if (COL[peer] === COL[j]) where = 'col';
        reasons.push({ i: j, kind: 'sees', where: where, at: peer, d: digit });
        break;
      }
    }
    return reasons;
  }
  function duplicateIn(g, i) {
    var d = g[i], u, k, j;
    if (!d) return null;
    for (u = 0; u < 3; u++) {
      var unit = u === 0 ? ROW[i] : u === 1 ? 9 + COL[i] : 18 + BOX[i];
      for (k = 0; k < 9; k++) {
        j = UNITS[unit][k];
        if (j !== i && g[j] === d) return { unit: unit, other: j };
      }
    }
    return null;
  }
  function findMistake(g, sol, given) {
    var i, best = -1, dup, unit;
    if (sol) {
      for (i = 0; i < 81; i++) {
        if (g[i] && !given[i] && g[i] !== sol[i]) { best = i; break; }
      }
    }
    if (best < 0) {
      for (i = 0; i < 81; i++) {
        if (!g[i]) continue;
        dup = duplicateIn(g, i);
        if (dup) { best = given[i] && !given[dup.other] ? dup.other : i; break; }
      }
    }
    if (best < 0) return null;
    dup = duplicateIn(g, best);
    unit = dup ? dup.unit : ROW[best];
    return {
      kind: 'mistake',
      i: best,
      d: sol ? sol[best] : 0,
      wrong: g[best],
      unit: unit,
      other: dup ? dup.other : -1,
      cells: UNITS[unit].slice()
    };
  }
  function bestEmpty(g, sol) {
    var c = candidates(g), i, n, best = -1, bestN = 99, score;
    for (i = 0; i < 81; i++) {
      if (g[i]) continue;
      n = POP[c[i]];
      score = n;
      if (sol && (c[i] & bit(sol[i]))) score -= 0.25;
      if (score < bestN) { bestN = score; best = i; }
    }
    if (best < 0) return null;
    return { i: best, d: sol ? sol[best] : digitOf(c[best]), cands: digitsOf(c[best]), n: POP[c[best]] };
  }
  function isSolved(g, sol) {
    var i;
    for (i = 0; i < 81; i++) {
      if (!g[i]) return false;
      if (sol && g[i] !== sol[i]) return false;
    }
    if (!sol) {
      for (i = 0; i < 81; i++) if (duplicateIn(g, i)) return false;
    }
    return true;
  }

  function analyze(cur, sol, given) {
    var g = cur.slice(), mistake, single, best, blocks;
    given = given || [];
    if (!g || g.length !== 81) return { kind: 'none' };
    if (isSolved(g, sol)) return { kind: 'solved' };
    mistake = findMistake(g, sol, given);
    if (mistake) return mistake;
    single = findSingle(g);
    if (single && single.kind === 'naked') {
      blocks = blockersFor(g, single.i, single.d);
      return { kind: 'naked', i: single.i, d: single.d, blocks: blocks, cells: [single.i] };
    }
    if (single && single.kind === 'hidden') {
      return {
        kind: 'hidden',
        i: single.i,
        d: single.d,
        unit: single.unit,
        reasons: hiddenReasons(g, single.unit, single.d, single.i),
        cells: UNITS[single.unit].slice()
      };
    }
    best = bestEmpty(g, sol);
    if (!best) return { kind: 'none' };
    return {
      kind: 'fallback',
      i: best.i,
      d: best.d || 0,
      cands: best.cands,
      cells: [best.i].concat(UNITS[18 + BOX[best.i]].filter(function (j) { return j !== best.i; }))
    };
  }

  function joinAnd(lang, parts) {
    var conj;
    if (!parts.length) return '';
    if (parts.length === 1) return parts[0];
    conj = lang === 'pl' ? ' i ' : lang === 'no' ? ' og ' : ' and ';
    return parts.slice(0, -1).join(', ') + conj + parts[parts.length - 1];
  }
  function cellPhrase(lang, i) {
    var r = ROW[i] + 1, c = COL[i] + 1;
    if (lang === 'pl') return 'wiersz ' + r + ', kolumna ' + c;
    if (lang === 'no') return 'rad ' + r + ', kolonne ' + c;
    return 'row ' + r + ', column ' + c;
  }
  function regionPhrase(lang, unit) {
    var n, kind;
    if (unit < 9) { kind = 'row'; n = unit + 1; }
    else if (unit < 18) { kind = 'col'; n = unit - 8; }
    else { kind = 'box'; n = unit - 17; }
    if (lang === 'pl') {
      if (kind === 'row') return 'wiersz ' + n;
      if (kind === 'col') return 'kolumnę ' + n;
      return 'kwadrat 3×3';
    }
    if (lang === 'no') {
      if (kind === 'row') return 'rad ' + n;
      if (kind === 'col') return 'kolonne ' + n;
      return '3×3-ruten';
    }
    if (kind === 'row') return 'row ' + n;
    if (kind === 'col') return 'column ' + n;
    return 'this 3×3 box';
  }
  function whereShort(lang, where) {
    if (lang === 'pl') return where === 'row' ? 'w tym wierszu' : where === 'col' ? 'w tej kolumnie' : 'w tym kwadracie 3×3';
    if (lang === 'no') return where === 'row' ? 'i denne raden' : where === 'col' ? 'i denne kolonnen' : 'i denne 3×3-ruten';
    return where === 'row' ? 'in this row' : where === 'col' ? 'in this column' : 'in this box';
  }

  var COPY = {
    en: {
      title: 'Logic coach',
      kicker: 'Step by step',
      lead: 'Two calm steps. The first one never gives the digit away.',
      step1: 'Where to look',
      step2: 'Explain logic',
      close: 'Close',
      orb: 'Open the step-by-step coach',
      keep: 'Keep playing',
      fill: 'Fill {d}',
      clear: 'Clear the cell',
      solved: 'This board is already complete. Nothing to place.',
      solvedWhy: 'Every row, every column and every 3×3 box already holds the digits 1 to 9 exactly once.',
      none: 'There is no board to read yet. Start a puzzle, then ask again.',
      noneWhy: 'Once a board is on the screen, these two steps can point to a real deduction.',
      naked: 'Look at the cell in {cell}. Only one digit can still go there.',
      hidden: 'Look along {region}. One digit has only a single home there.',
      mistake: 'Have a calm second look at {region}. Something there does not agree.',
      fallback: 'No simple single is showing. The best next cell is {cell}.'
    },
    no: {
      title: 'Logikkveileder',
      kicker: 'Steg for steg',
      lead: 'To rolige steg. Det første sier ikke hvilket siffer.',
      step1: 'Hvor du bør se',
      step2: 'Forklar steget',
      close: 'Lukk',
      orb: 'Åpne veilederen steg for steg',
      keep: 'Jeg spiller videre',
      fill: 'Fyll inn {d}',
      clear: 'Tøm ruten',
      solved: 'Brettet er allerede løst. Ingenting å fylle inn.',
      solvedWhy: 'Hver rad, hver kolonne og hver 3×3-rute har allerede sifrene 1 til 9 nøyaktig én gang.',
      none: 'Det er ikke noe brett å lese ennå. Start en runde, og spør igjen.',
      noneWhy: 'Når et brett ligger på skjermen, kan disse to stegene peke på et ekte trekk.',
      naked: 'Se på ruten i {cell}. Bare ett siffer kan stå der.',
      hidden: 'Se langs {region}. Ett siffer har bare én plass der.',
      mistake: 'Se rolig en gang til på {region}. Noe der stemmer ikke.',
      fallback: 'Ingen enkel single vises. Den beste neste ruten er {cell}.'
    },
    pl: {
      title: 'Trener logiki',
      kicker: 'Krok po kroku',
      lead: 'Dwa spokojne kroki. Pierwszy nie zdradza cyfry.',
      step1: 'Gdzie patrzeć',
      step2: 'Wyjaśnij krok',
      close: 'Zamknij',
      orb: 'Otwórz podpowiedź krok po kroku',
      keep: 'Gram dalej',
      fill: 'Wpisz {d}',
      clear: 'Wyczyść pole',
      solved: 'Plansza jest już ułożona. Nie ma czego wpisywać.',
      solvedWhy: 'Każdy wiersz, każda kolumna i każdy kwadrat 3×3 ma już cyfry od 1 do 9 dokładnie raz.',
      none: 'Nie ma jeszcze planszy do odczytania. Zacznij grę i spytaj ponownie.',
      noneWhy: 'Gdy plansza jest na ekranie, te dwa kroki wskażą prawdziwy wniosek.',
      naked: 'Spójrz na pole — {cell}. Zostaje tu tylko jedna możliwa cyfra.',
      hidden: 'Spójrz na {region}. Jedna cyfra ma tam tylko jedno miejsce.',
      mistake: 'Spokojnie sprawdź jeszcze raz {region}. Coś się tam nie zgadza.',
      fallback: 'Nie widać prostego pojedynczego kroku. Najlepsze następne pole to {cell}.'
    }
  };

  function L(lang) { return COPY[lang] || COPY.en; }
  function fill(s, map) {
    var k;
    for (k in map) if (Object.prototype.hasOwnProperty.call(map, k)) s = s.split('{' + k + '}').join(map[k]);
    return s;
  }
  function nudgeText(lang, h) {
    var t = L(lang);
    if (!h || h.kind === 'none') return t.none;
    if (h.kind === 'solved') return t.solved;
    if (h.kind === 'naked') return fill(t.naked, { cell: cellPhrase(lang, h.i) });
    if (h.kind === 'hidden') return fill(t.hidden, { region: regionPhrase(lang, h.unit) });
    if (h.kind === 'mistake') return fill(t.mistake, { region: regionPhrase(lang, h.unit) });
    if (h.kind === 'fallback') return fill(t.fallback, { cell: cellPhrase(lang, h.i) });
    return t.none;
  }
  function explainText(lang, h) {
    var t = L(lang), parts, i, b, reasons, sees, filled, bits;
    if (!h || h.kind === 'none') return t.noneWhy;
    if (h.kind === 'solved') return t.solvedWhy;
    if (h.kind === 'naked') {
      parts = [];
      for (i = 0; i < h.blocks.length; i++) {
        b = h.blocks[i];
        parts.push(b.d + ' ' + whereShort(lang, b.where));
      }
      if (lang === 'pl') return 'Pozostałe cyfry są już obok: ' + joinAnd(lang, parts) + '. Zostaje ' + h.d + '.';
      if (lang === 'no') return 'De andre sifrene står allerede i nærheten: ' + joinAnd(lang, parts) + '. Da gjenstår ' + h.d + '.';
      return 'The other digits are already nearby: ' + joinAnd(lang, parts) + '. The digit that remains is ' + h.d + '.';
    }
    if (h.kind === 'hidden') {
      reasons = h.reasons || [];
      sees = [];
      filled = 0;
      for (i = 0; i < reasons.length; i++) {
        if (reasons[i].kind === 'filled') filled++;
        else if (sees.length < 3) {
          if (lang === 'pl') sees.push('pole ' + cellPhrase(lang, reasons[i].i) + ' widzi ją ' + whereShort(lang, reasons[i].where));
          else if (lang === 'no') sees.push('ruten ' + cellPhrase(lang, reasons[i].i) + ' ser den ' + whereShort(lang, reasons[i].where));
          else sees.push('the cell in ' + cellPhrase(lang, reasons[i].i) + ' already sees it ' + whereShort(lang, reasons[i].where));
        }
      }
      bits = sees.slice();
      if (filled && lang === 'pl') bits.push(filled + (filled === 1 ? ' pole jest już zajęte' : ' pól jest już zajętych'));
      else if (filled && lang === 'no') bits.push(filled + (filled === 1 ? ' rute er allerede fylt' : ' ruter er allerede fylt'));
      else if (filled) bits.push(filled + (filled === 1 ? ' cell is already filled' : ' cells are already filled'));
      if (lang === 'pl') return 'Cyfra ' + h.d + ' musi wystąpić w tym obszarze (' + regionPhrase(lang, h.unit) + '). ' + (bits.length ? joinAnd(lang, bits) + '. ' : '') + 'Wolne zostaje tylko ' + cellPhrase(lang, h.i) + ', więc wpisz tam ' + h.d + '.';
      if (lang === 'no') return 'Sifferet ' + h.d + ' må stå ett sted i ' + regionPhrase(lang, h.unit) + '. ' + (bits.length ? joinAnd(lang, bits) + '. ' : '') + 'Bare ' + cellPhrase(lang, h.i) + ' er ledig, så der står ' + h.d + '.';
      return 'The digit ' + h.d + ' still has to appear in ' + regionPhrase(lang, h.unit) + '. ' + (bits.length ? joinAnd(lang, bits) + '. ' : '') + 'Only ' + cellPhrase(lang, h.i) + ' is free, so that is where ' + h.d + ' goes.';
    }
    if (h.kind === 'mistake') {
      if (h.other >= 0) {
        if (lang === 'pl') return 'Cyfra ' + h.wrong + ' jest już w tym obszarze (' + cellPhrase(lang, h.other) + '), więc nie może zostać też na polu ' + cellPhrase(lang, h.i) + '.' + (h.d ? ' Cyfra, która tu pasuje, to ' + h.d + '.' : '');
        if (lang === 'no') return 'Sifferet ' + h.wrong + ' står allerede her (' + cellPhrase(lang, h.other) + '), så det kan ikke også bli stående i ' + cellPhrase(lang, h.i) + '.' + (h.d ? ' Sifferet som hører hjemme der, er ' + h.d + '.' : '');
        return 'The digit ' + h.wrong + ' is already in this region (' + cellPhrase(lang, h.other) + '), so it cannot also stay in ' + cellPhrase(lang, h.i) + '.' + (h.d ? ' The digit that belongs there is ' + h.d + '.' : '');
      }
      if (lang === 'pl') return 'Cyfra ' + h.wrong + ' na polu ' + cellPhrase(lang, h.i) + ' nie zgadza się z resztą planszy.' + (h.d ? ' Pasuje tu ' + h.d + '.' : '');
      if (lang === 'no') return 'Sifferet ' + h.wrong + ' i ' + cellPhrase(lang, h.i) + ' stemmer ikke med resten av brettet.' + (h.d ? ' Her hører ' + h.d + ' hjemme.' : '');
      return 'The digit ' + h.wrong + ' in ' + cellPhrase(lang, h.i) + ' does not agree with the rest of the board.' + (h.d ? ' The digit that belongs there is ' + h.d + '.' : '');
    }
    if (h.kind === 'fallback') {
      var list = (h.cands && h.cands.length) ? h.cands.join(', ') : '';
      if (lang === 'pl') return 'Nie ma tu gołego ani ukrytego singla. To pole ma najmniej możliwości' + (list ? ' (' + list + ')' : '') + '.' + (h.d ? ' W rozwiązaniu stoi tu ' + h.d + '.' : '');
      if (lang === 'no') return 'Ingen naken eller skjult single venter. Denne ruten har færrest mulige siffer' + (list ? ' (' + list + ')' : '') + '.' + (h.d ? ' I løsningen står ' + h.d + ' her.' : '');
      return 'No naked or hidden single is waiting. This cell has the fewest digits that still fit' + (list ? ' (' + list + ')' : '') + '.' + (h.d ? ' The digit that completes the puzzle here is ' + h.d + '.' : '');
    }
    return t.noneWhy;
  }

  function pageLang() {
    var l = '';
    if (typeof document !== 'undefined' && document.documentElement) l = (document.documentElement.getAttribute('lang') || '').toLowerCase();
    if (l.indexOf('pl') === 0) return 'pl';
    if (l.indexOf('en') === 0) return 'en';
    return 'no';
  }

  function readModel() {
    if (typeof document === 'undefined') return null;
    var buttons = document.querySelectorAll('#board > .c');
    if (!buttons || buttons.length !== 81) return null;
    var cur = [], given = [], i, el, note, tx, saved = null, sol = null, trust, j;
    for (i = 0; i < 81; i++) {
      el = buttons[i];
      note = el.querySelector('.n');
      tx = note ? '' : (el.textContent || '').replace(/\s+/g, '');
      cur.push(tx.length === 1 && tx >= '1' && tx <= '9' ? +tx : 0);
      given.push(el.classList.contains('g'));
    }
    try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { saved = null; }
    if (saved && saved.sol && saved.sol.length === 81 && saved.puz && saved.puz.length === 81) {
      trust = true;
      for (j = 0; j < 81; j++) {
        if (!(saved.sol[j] >= 1 && saved.sol[j] <= 9)) trust = false;
        if (saved.puz[j] && saved.puz[j] !== cur[j]) trust = false;
        if (given[j] && saved.sol[j] !== cur[j]) trust = false;
      }
      if (trust) sol = saved.sol.slice();
    }
    return { cur: cur, sol: sol, given: given };
  }

  window.PURE_LOGIC_COACH = { analyze: analyze, readModel: readModel, COPY: COPY };

  if (typeof document === 'undefined' || !document.getElementById) return;

  var reducedMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function reduced() { return !!(reducedMq && reducedMq.matches); }

  var ui = {};
  var sim = 1.15;
  var speed = 1;
  var speedTarget = 1;
  var hover = false;
  var pressed = false;
  var rafId = 0;
  var running = false;
  var lastTs = 0;
  var dead = false;
  var panelOpen = false;
  var lastHint = null;
  var lastSig = '';
  var marked = [];
  var dpr = 1;

  function cssSize() {
    var w = window.innerWidth || 800;
    if (w >= 1100) return 64;
    if (w >= 700) return 60;
    return 52;
  }
  function killOn() { return window.PURE_LOGIC_COACH_ENABLED === false; }

  function ellipsePath(ctx, x, y, rx, ry, rot, a0, a1) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(rx, ry);
    ctx.beginPath();
    ctx.arc(0, 0, 1, a0 == null ? 0 : a0, a1 == null ? Math.PI * 2 : a1);
    ctx.restore();
  }
  function hexPath(ctx, x, y, r, rot) {
    var i, a;
    ctx.beginPath();
    for (i = 0; i < 6; i++) {
      a = rot + i * Math.PI / 3;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
  }
  function drawOrb(ctx, size, t, still) {
    var cx = size / 2, cy = size / 2;
    var breath = still ? 1 : (1 + 0.028 * Math.sin(t * 1.65));
    var R = size * 0.40 * breath;
    var glow, body, vig, b, phase, amp, base, steps, i, a, x, y, wob, g, k, lat, lim, u, bulge, px, py;
    var shiftX = Math.cos(t * 0.55) * 0.07;
    var shiftY = Math.sin(t * 0.62) * 0.07;
    ctx.clearRect(0, 0, size, size);
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    glow = ctx.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 1.22);
    glow.addColorStop(0, 'rgba(255, 224, 71, 0.34)');
    glow.addColorStop(0.42, 'rgba(247, 181, 0, 0.16)');
    glow.addColorStop(0.68, 'rgba(37, 99, 235, 0.20)');
    glow.addColorStop(1, 'rgba(29, 78, 216, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.72)';
    ctx.lineWidth = Math.max(1.25, R * 0.055);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.08, t * 0.55, t * 0.55 + 1.25);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
    ctx.lineWidth = Math.max(1, R * 0.03);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.15, -t * 0.42 + 2.1, -t * 0.42 + 3.35);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.55)';
    ctx.lineWidth = Math.max(1, R * 0.04);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.11, t * 0.33 + 3.6, t * 0.33 + 4.55);
    ctx.stroke();
    ctx.restore();

    body = ctx.createRadialGradient(cx - R * 0.34, cy - R * 0.4, R * 0.05, cx + R * 0.05, cy + R * 0.08, R);
    body.addColorStop(0, '#FFF9C4');
    body.addColorStop(0.22, '#FFE047');
    body.addColorStop(0.5, '#F7B500');
    body.addColorStop(0.76, '#DC8600');
    body.addColorStop(1, '#B86600');
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = body;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R - 0.5, 0, Math.PI * 2);
    ctx.clip();

    ctx.save();
    ctx.globalAlpha = LAYER_ALPHA;
    for (b = 0; b < 3; b++) {
      phase = t * (0.8 + b * 0.11) + b * 2.05;
      amp = R * (0.05 + b * 0.012);
      base = (b - 1) * R * 0.3;
      ctx.beginPath();
      steps = 42;
      for (i = 0; i <= steps; i++) {
        a = -1.05 + 2.1 * i / steps;
        wob = Math.sin(a * 2.5 + phase) * amp + Math.sin(a * 5.0 - phase * 1.2 + b) * amp * 0.4;
        x = cx + a * R;
        y = cy + base + wob;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (i = steps; i >= 0; i--) {
        a = -1.05 + 2.1 * i / steps;
        wob = Math.sin(a * 2.5 + phase + 0.5) * amp + R * (0.085 + 0.02 * Math.sin(t * 0.7 + b));
        x = cx + a * R;
        y = cy + base + wob;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      g = ctx.createLinearGradient(cx - R, cy + base, cx + R, cy + base);
      g.addColorStop(0, 'rgba(184, 102, 0, 0.02)');
      g.addColorStop(0.28, 'rgba(255, 249, 196, 0.95)');
      g.addColorStop(0.5, 'rgba(255, 224, 71, 0.8)');
      g.addColorStop(0.74, 'rgba(247, 181, 0, 0.55)');
      g.addColorStop(1, 'rgba(184, 102, 0, 0.05)');
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = LAYER_ALPHA;
    ctx.lineWidth = Math.max(1, R * 0.032);
    ctx.strokeStyle = 'rgba(122, 58, 0, 0.95)';
    ctx.lineCap = 'round';
    for (k = 0; k < 2; k++) {
      lat = (k === 0 ? -0.34 : 0.34) + shiftY * (k === 0 ? 1 : 0.75);
      lim = Math.sqrt(Math.max(0.05, 0.92 - lat * lat));
      ctx.beginPath();
      for (i = 0; i <= 28; i++) {
        u = -1 + 2 * i / 28;
        bulge = Math.cos(u * Math.PI / 2) * 0.05 * Math.sin(t * 0.85 + k);
        px = u * lim;
        py = lat + bulge * (0.35 + Math.abs(lat));
        if (i === 0) ctx.moveTo(cx + px * R, cy + py * R);
        else ctx.lineTo(cx + px * R, cy + py * R);
      }
      ctx.stroke();
    }
    for (k = 0; k < 2; k++) {
      var lon = (k === 0 ? -0.34 : 0.34) + shiftX * (k === 0 ? 1 : 0.75);
      lim = Math.sqrt(Math.max(0.05, 0.92 - lon * lon));
      ctx.beginPath();
      for (i = 0; i <= 28; i++) {
        u = -1 + 2 * i / 28;
        bulge = Math.cos(u * Math.PI / 2) * 0.05 * Math.cos(t * 0.78 + k);
        py = u * lim;
        px = lon + bulge * (0.35 + Math.abs(lon));
        if (i === 0) ctx.moveTo(cx + px * R, cy + py * R);
        else ctx.lineTo(cx + px * R, cy + py * R);
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.32);
    ctx.globalAlpha = LAYER_ALPHA;
    ctx.lineWidth = Math.max(1, R * 0.02);
    ctx.strokeStyle = 'rgba(255, 236, 150, 0.95)';
    for (k = 1; k <= 3; k++) {
      hexPath(ctx, 0, 0, R * (0.15 + k * 0.145), Math.PI / 6);
      ctx.stroke();
    }
    var hr = R * 0.155;
    for (k = 0; k < 6; k++) {
      a = Math.PI / 6 + k * Math.PI / 3;
      hexPath(ctx, Math.cos(a) * hr * 2.05, Math.sin(a) * hr * 2.05, hr, Math.PI / 6);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-t * 0.58);
    ctx.globalAlpha = LAYER_ALPHA;
    ctx.setLineDash([Math.max(2, R * 0.07), Math.max(1.5, R * 0.045)]);
    ctx.lineWidth = Math.max(1, R * 0.028);
    ctx.strokeStyle = '#F7B500';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#DC8600';
    ctx.lineWidth = Math.max(1, R * 0.016);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.16);
    var pulse = still ? 0.9 : (0.8 + 0.2 * Math.sin(t * 2.35));
    ctx.globalAlpha = LAYER_ALPHA * (0.55 + 0.45 * pulse);
    for (k = 0; k < 8; k++) {
      ctx.rotate(Math.PI / 4);
      ellipsePath(ctx, 0, R * 0.2 * pulse, R * 0.055 * pulse, R * 0.145 * pulse, 0);
      ctx.fillStyle = k % 2 ? '#FFE047' : '#FFF3B0';
      ctx.fill();
    }
    ctx.restore();

    vig = ctx.createRadialGradient(cx, cy, R * 0.45, cx, cy, R);
    vig.addColorStop(0, 'rgba(255, 249, 196, 0)');
    vig.addColorStop(1, 'rgba(140, 70, 0, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.95);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = Math.max(1.25, R * 0.035);
    ellipsePath(ctx, 0, 0, R * 0.74, R * 0.3, 0, 0.15, Math.PI * 1.15);
    ctx.stroke();
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = Math.max(1, R * 0.016);
    ellipsePath(ctx, 0, 0, R * 0.74, R * 0.3, 0, 0.15, Math.PI * 1.15);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.lineCap = 'round';
    ctx.translate(cx, cy);
    ctx.rotate(-t * 0.72);
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = Math.max(1.25, R * 0.032);
    ellipsePath(ctx, 0, 0, R * 0.3, R * 0.72, 0, 0.35, Math.PI * 1.35);
    ctx.stroke();
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = Math.max(1, R * 0.015);
    ellipsePath(ctx, 0, 0, R * 0.3, R * 0.72, 0, 0.35, Math.PI * 1.35);
    ctx.stroke();
    ctx.restore();

    for (k = 0; k < 4; k++) {
      a = t * 0.88 + k * Math.PI / 2;
      x = cx + Math.cos(a) * R * 0.68;
      y = cy + Math.sin(a) * R * 0.68 * 0.42;
      var rad = R * 0.07;
      g = ctx.createRadialGradient(x, y, 0, x, y, rad * 3.1);
      g.addColorStop(0, 'rgba(125, 211, 252, 0.95)');
      g.addColorStop(0.35, 'rgba(37, 99, 235, 0.72)');
      g.addColorStop(1, 'rgba(29, 78, 216, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad * 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4 + t * 0.35);
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.moveTo(0, -rad);
      ctx.lineTo(rad * 0.72, 0);
      ctx.lineTo(0, rad);
      ctx.lineTo(-rad * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7DD3FC';
      ctx.beginPath();
      ctx.moveTo(0, -rad * 0.45);
      ctx.lineTo(rad * 0.32, 0);
      ctx.lineTo(0, rad * 0.45);
      ctx.lineTo(-rad * 0.32, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    var coreR = R * (0.105 + (still ? 0 : 0.02 * Math.sin(t * 2.7)));
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
    ctx.lineWidth = Math.max(1, R * 0.02);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.2, R * 0.038), 0, Math.PI * 2);
    ctx.fillStyle = '#7DD3FC';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0.8, R * 0.016), 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    g = ctx.createRadialGradient(cx - R * 0.32, cy - R * 0.4, R * 0.02, cx - R * 0.12, cy - R * 0.18, R * 0.62);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
    g.addColorStop(0.28, 'rgba(255, 255, 255, 0.22)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    var rim = still ? 1.6 : (1.25 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.5)));
    ctx.beginPath();
    ctx.arc(cx, cy, R - rim * 0.35, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 249, 196, 0.92)';
    ctx.lineWidth = rim;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(184, 102, 0, 0.9)';
    ctx.lineWidth = Math.max(1, size * 0.012);
    ctx.stroke();
  }

  function paint() {
    if (!ui.ctx) return;
    drawOrb(ui.ctx, ui.canvas.width, sim, reduced());
  }
  function resizeCanvas() {
    if (!ui.canvas) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var size = cssSize();
    var px = Math.round(size * dpr);
    ui.orb.style.width = size + 'px';
    ui.orb.style.height = size + 'px';
    ui.canvas.style.width = size + 'px';
    ui.canvas.style.height = size + 'px';
    if (ui.canvas.width !== px || ui.canvas.height !== px) {
      ui.canvas.width = px;
      ui.canvas.height = px;
    }
    paint();
  }
  function frame(now) {
    if (dead || killOn()) { destroy(); return; }
    if (document.hidden || reduced() || (ui.orb && ui.orb.hidden)) { running = false; return; }
    var dt = Math.min(0.05, lastTs ? (now - lastTs) / 1000 : 0.016);
    lastTs = now;
    speed += (speedTarget - speed) * (1 - Math.exp(-dt * 6));
    sim += dt * speed;
    paint();
    rafId = window.requestAnimationFrame(frame);
  }
  function startLoop() {
    if (dead || running || reduced() || document.hidden) return;
    if (ui.orb && ui.orb.hidden) return;
    running = true;
    lastTs = 0;
    rafId = window.requestAnimationFrame(frame);
  }
  function stopLoop() {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function updateSpeed() {
    if (reduced()) { speedTarget = 0; return; }
    speedTarget = pressed ? 2.8 : hover ? 2.15 : 1;
  }

  function insets() {
    var cs = getComputedStyle(document.documentElement);
    function px(name) {
      var v = parseFloat(cs.getPropertyValue(name));
      return isNaN(v) ? 0 : v;
    }
    return { top: px('--sat'), right: px('--sar'), bottom: px('--sab'), left: px('--sal') };
  }
  function rectOf(el) {
    if (!el || el.hidden) return null;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    return r;
  }
  function obstacles() {
    var list = [], ids = ['board', 'pad', 'tools', 'top', 'info', 'foot'], n, el, r, nodes, i, cs;
    for (n = 0; n < ids.length; n++) {
      r = rectOf(document.getElementById(ids[n]));
      if (r) list.push(r);
    }
    nodes = document.body ? document.body.children : [];
    for (i = 0; i < nodes.length; i++) {
      el = nodes[i];
      if (!el || el.id === 'plc-orb' || el.id === 'plc-panel' || el.id === 'plc-style') continue;
      cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position !== 'fixed') continue;
      r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.width > (window.innerWidth || 0) * 0.85) continue;
      list.push(r);
    }
    return list;
  }
  function overlaps(box, o, pad) {
    return box.right > o.left - pad && box.left < o.right + pad && box.bottom > o.top - pad && box.top < o.bottom + pad;
  }
  function overlayOpen() {
    var ovs = document.querySelectorAll('.ov'), i;
    for (i = 0; i < ovs.length; i++) if (!ovs[i].hidden) return true;
    return false;
  }
  function placeOrb() {
    if (!ui.orb) return;
    if (overlayOpen()) {
      ui.orb.hidden = true;
      if (panelOpen) closePanel();
      stopLoop();
      return;
    }
    ui.orb.hidden = false;
    var size = cssSize();
    var vw = window.innerWidth, vh = window.innerHeight;
    var ins = insets();
    var m = 8;
    var obs = obstacles();
    function free(x, y) {
      if (x < ins.left + 2 || y < ins.top + 2) return false;
      if (x + size > vw - ins.right - 2 || y + size > vh - ins.bottom - 2) return false;
      var box = { left: x, top: y, right: x + size, bottom: y + size };
      var i;
      for (i = 0; i < obs.length; i++) if (overlaps(box, obs[i], 6)) return false;
      return true;
    }
    var spots = [
      [vw - ins.right - m - size, vh - ins.bottom - m - size],
      [ins.left + m, vh - ins.bottom - m - size],
      [vw - ins.right - m - size, ins.top + m],
      [ins.left + m, ins.top + m]
    ];
    var board = document.getElementById('board');
    var wrap = document.getElementById('boardWrap');
    if (board && wrap) {
      var b = board.getBoundingClientRect();
      var w = wrap.getBoundingClientRect();
      spots.push(
        [Math.min(w.right, vw - ins.right) - size - 4, b.bottom + 4],
        [w.left + 4, b.bottom + 4],
        [Math.min(w.right, vw - ins.right) - size - 4, b.top - size - 4],
        [w.left + 4, b.top - size - 4],
        [b.right + 6, b.bottom - size],
        [b.left - size - 6, b.bottom - size],
        [b.right + 6, b.top],
        [b.left - size - 6, b.top]
      );
    }
    var pick = null, s;
    for (s = 0; s < spots.length; s++) if (free(spots[s][0], spots[s][1])) { pick = spots[s]; break; }
    if (!pick) {
      var y, x;
      for (y = vh - ins.bottom - m - size; y >= ins.top && !pick; y -= 12) {
        for (x = vw - ins.right - m - size; x >= ins.left; x -= 12) {
          if (free(x, y)) { pick = [x, y]; break; }
        }
      }
    }
    if (!pick) pick = [vw - size - m, vh - size - m];
    ui.orb.style.left = Math.round(pick[0]) + 'px';
    ui.orb.style.top = Math.round(pick[1]) + 'px';
    if (!reduced()) startLoop();
    else paint();
  }

  function clearMarks() {
    var i, el;
    for (i = 0; i < marked.length; i++) {
      el = marked[i];
      if (!el) continue;
      el.style.boxShadow = '';
      el.style.backgroundColor = '';
      if (el.removeAttribute) el.removeAttribute('data-plc');
    }
    marked = [];
  }
  function markCells(indices, target) {
    clearMarks();
    var buttons = document.querySelectorAll('#board > .c');
    var n, i, el, strong;
    var seen = {};
    for (n = 0; n < indices.length; n++) {
      i = indices[n];
      if (seen[i]) continue;
      seen[i] = 1;
      el = buttons[i];
      if (!el) continue;
      strong = i === target;
      el.style.boxShadow = strong ? 'inset 0 0 0 3px #F7B500' : 'inset 0 0 0 2px rgba(247, 181, 0, 0.7)';
      el.style.backgroundColor = strong ? 'rgba(255, 224, 71, 0.42)' : 'rgba(255, 249, 196, 0.2)';
      el.setAttribute('data-plc', strong ? 'cell' : 'region');
      marked.push(el);
    }
  }
  function placePanel() {
    if (!ui.panel || ui.panel.hidden) return;
    ui.panel.style.visibility = 'hidden';
    ui.panel.style.width = '';
    ui.panel.style.top = '8px';
    ui.panel.style.left = '8px';
    ui.panel.style.bottom = 'auto';
    ui.panel.style.right = 'auto';
    var vw = window.innerWidth, vh = window.innerHeight;
    var board = document.getElementById('board');
    var br = board ? board.getBoundingClientRect() : null;
    var pad = document.getElementById('pad');
    var padR = pad ? pad.getBoundingClientRect() : null;
    var side = 0;
    if (br && vw - br.right >= 220) side = Math.min(380, Math.floor(vw - br.right - 16));
    else if (br && br.left >= 220) side = Math.min(380, Math.floor(br.left - 16));
    if (side) ui.panel.style.width = side + 'px';
    var pw = ui.panel.offsetWidth;
    var ph = ui.panel.offsetHeight;
    var left = Math.max(8, Math.round((vw - pw) / 2));
    var top = Math.max(8, vh - ph - 10);
    if (side && br && vw - br.right >= 220) {
      left = Math.max(br.right + 8, vw - pw - 8);
      top = Math.max(8, Math.min(br.top, vh - ph - 8));
    } else if (side && br && br.left >= 220) {
      left = Math.max(8, br.left - pw - 8);
      top = Math.max(8, Math.min(br.top, vh - ph - 8));
    } else if (padR && padR.top > 80) {
      top = Math.max(8, Math.min(padR.top + 4, vh - ph - 8));
    }
    function hits(l, t) {
      var box = { left: l, top: t, right: l + pw, bottom: t + ph };
      var nodes = document.querySelectorAll('[data-plc]'), i, r;
      for (i = 0; i < nodes.length; i++) {
        r = nodes[i].getBoundingClientRect();
        if (box.right > r.left + 1 && box.left < r.right - 1 && box.bottom > r.top + 1 && box.top < r.bottom - 1) return true;
      }
      if (ui.orb) {
        r = ui.orb.getBoundingClientRect();
        if (box.right > r.left && box.left < r.right && box.bottom > r.top && box.top < r.bottom) return true;
      }
      if (br && box.right > br.left + 4 && box.left < br.right - 4 && box.bottom > br.top + 4 && box.top < br.bottom - 4) {
        var coverW = Math.min(box.right, br.right) - Math.max(box.left, br.left);
        var coverH = Math.min(box.bottom, br.bottom) - Math.max(box.top, br.top);
        if (coverW > 24 && coverH > 24) return true;
      }
      return false;
    }
    if (hits(left, top)) {
      if (!hits(left, 8)) top = 8;
      else if (!hits(Math.max(8, Math.round((vw - pw) / 2)), Math.max(8, vh - ph - 10))) {
        left = Math.max(8, Math.round((vw - pw) / 2));
        top = Math.max(8, vh - ph - 10);
      }
    }
    ui.panel.style.left = Math.round(left) + 'px';
    ui.panel.style.top = Math.round(top) + 'px';
    ui.panel.style.visibility = '';
  }

  function sigOf(model) { return model && model.cur ? model.cur.join('') : ''; }
  function applyCopy() {
    var lang = pageLang();
    var t = L(lang);
    ui.title.textContent = t.title;
    ui.kicker.textContent = t.kicker;
    ui.lead.textContent = t.lead;
    ui.step1.textContent = t.step1;
    ui.step2.textContent = t.step2;
    ui.closeBtn.setAttribute('aria-label', t.close);
    ui.closeBtn.textContent = '\u00d7';
    ui.orb.setAttribute('aria-label', t.orb);
    ui.keep.textContent = t.keep;
    if (lastHint && panelOpen) {
      ui.nudge.textContent = nudgeText(lang, lastHint);
      if (!ui.explain.hidden) ui.why.textContent = explainText(lang, lastHint);
      paintApply(lang, lastHint);
    }
  }
  function paintApply(lang, h) {
    var t = L(lang);
    if (h && h.d && (h.kind === 'naked' || h.kind === 'hidden' || h.kind === 'fallback' || h.kind === 'mistake')) {
      ui.apply.hidden = false;
      ui.apply.textContent = fill(t.fill, { d: h.d });
    } else if (h && h.kind === 'mistake') {
      ui.apply.hidden = false;
      ui.apply.textContent = t.clear;
    } else ui.apply.hidden = true;
  }
  function resetSteps() {
    lastHint = null;
    ui.nudge.hidden = true;
    ui.nudge.textContent = '';
    ui.explain.hidden = true;
    ui.why.textContent = '';
    ui.step2.disabled = true;
    ui.apply.hidden = true;
    clearMarks();
  }
  function openPanel() {
    if (killOn() || overlayOpen()) return;
    panelOpen = true;
    ui.panel.hidden = false;
    ui.orb.setAttribute('aria-expanded', 'true');
    applyCopy();
    resetSteps();
    placePanel();
    try { ui.closeBtn.focus(); } catch (e) {}
    pressed = true;
    updateSpeed();
  }
  function closePanel() {
    panelOpen = false;
    if (ui.panel) ui.panel.hidden = true;
    if (ui.orb) ui.orb.setAttribute('aria-expanded', 'false');
    clearMarks();
    pressed = false;
    updateSpeed();
  }
  function currentHint() {
    var model = readModel();
    if (!model) return { hint: { kind: 'none' }, sig: '' };
    return { hint: analyze(model.cur, model.sol, model.given), sig: sigOf(model), model: model };
  }
  function showStep1() {
    var pack = currentHint();
    var lang = pageLang();
    lastHint = pack.hint;
    lastSig = pack.sig;
    ui.nudge.hidden = false;
    ui.nudge.textContent = nudgeText(lang, lastHint);
    ui.explain.hidden = true;
    ui.step2.disabled = !(lastHint && lastHint.kind && lastHint.kind !== 'none');
    if (lastHint.cells && lastHint.cells.length) markCells(lastHint.cells, lastHint.i);
    else clearMarks();
    placePanel();
  }
  function showStep2() {
    if (!lastHint) showStep1();
    var pack = currentHint();
    if (pack.sig !== lastSig) showStep1();
    var lang = pageLang();
    ui.explain.hidden = false;
    ui.why.textContent = explainText(lang, lastHint);
    paintApply(lang, lastHint);
    placePanel();
  }
  function tap(el) {
    if (!el) return;
    try {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 }));
    } catch (e) {
      var ev = document.createEvent('Event');
      ev.initEvent('pointerdown', true, true);
      el.dispatchEvent(ev);
    }
  }
  function applyHint() {
    if (!lastHint) return;
    var h = lastHint;
    var notes = document.getElementById('tNotes');
    if (notes && (notes.classList.contains('on') || notes.getAttribute('aria-pressed') === 'true')) notes.click();
    var cell = document.querySelector('#board > .c[data-i="' + h.i + '"]');
    if (h.d && (h.kind === 'naked' || h.kind === 'hidden' || h.kind === 'fallback' || h.kind === 'mistake')) {
      var key = document.querySelector('#pad > .k[data-d="' + h.d + '"]');
      tap(cell);
      tap(key);
    } else if (h.kind === 'mistake') {
      tap(cell);
      var erase = document.getElementById('tErase');
      if (erase) erase.click();
    }
    clearMarks();
    ui.explain.hidden = true;
    ui.nudge.hidden = true;
    ui.step2.disabled = true;
    lastHint = null;
    placePanel();
  }

  function destroy() {
    dead = true;
    stopLoop();
    clearMarks();
    if (ui.orb && ui.orb.parentNode) ui.orb.parentNode.removeChild(ui.orb);
    if (ui.panel && ui.panel.parentNode) ui.panel.parentNode.removeChild(ui.panel);
    if (ui.style && ui.style.parentNode) ui.style.parentNode.removeChild(ui.style);
    ui = {};
  }

  function build() {
    if (document.getElementById('plc-orb')) return;
    var style = document.createElement('style');
    style.id = 'plc-style';
    style.textContent = [
      '#plc-orb{position:fixed;z-index:18;padding:0;margin:0;border:0;background:transparent;border-radius:50%;cursor:pointer;touch-action:manipulation;-webkit-appearance:none;appearance:none;line-height:0;box-shadow:none}',
      '#plc-orb canvas{display:block;width:100%;height:100%;pointer-events:none;border-radius:50%}',
      '#plc-panel{position:fixed;z-index:18;width:min(380px,calc(100vw - 16px));max-height:min(420px,48vh);overflow:auto;-webkit-overflow-scrolling:touch;background:rgba(28,26,23,.97);color:#f5f1e8;border:1px solid rgba(245,241,232,.18);border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.55);padding:12px 14px 14px;font:400 14.5px/1.45 "IBM Plex Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
      '#plc-panel header{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}',
      '#plc-panel h2{margin:0;font:600 20px/1.1 Oswald,"Arial Narrow",sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#f5f1e8}',
      '#plc-kicker{margin:0 0 2px;font:500 11px/1 Oswald,"Arial Narrow",sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#2dd4bf}',
      '#plc-lead{margin:8px 0 4px;color:#d6d3d1;font-size:13.5px}',
      '#plc-nudge,#plc-why{margin:8px 0 0;color:#f5f1e8}',
      '#plc-close{flex:0 0 auto;width:44px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.35);color:#f5f1e8;font:400 26px/1 system-ui,sans-serif;cursor:pointer}',
      '.plc-btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin-top:8px;border-radius:14px;border:1px solid rgba(255,255,255,.2);background:rgba(18,17,15,.72);color:#f5f1e8;font:600 16px/1.15 Oswald,"Arial Narrow",sans-serif;letter-spacing:.02em;cursor:pointer;text-align:center;padding:8px 10px}',
      '.plc-btn.main{background:#2dd4bf;border-color:#2dd4bf;color:#06201d}',
      '.plc-btn[disabled]{opacity:.38;cursor:default}',
      '#plc-panel:focus{outline:none}',
      '#plc-orb:focus-visible,#plc-panel button:focus-visible{outline:2px solid #2dd4bf;outline-offset:2px}'
    ].join('');
    document.head.appendChild(style);

    var orb = document.createElement('button');
    orb.id = 'plc-orb';
    orb.type = 'button';
    orb.setAttribute('aria-haspopup', 'dialog');
    orb.setAttribute('aria-expanded', 'false');
    orb.setAttribute('aria-controls', 'plc-panel');
    var canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    orb.appendChild(canvas);

    var panel = document.createElement('div');
    panel.id = 'plc-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'plc-title');
    panel.hidden = true;
    panel.innerHTML = '<header><div><p id="plc-kicker"></p><h2 id="plc-title"></h2></div><button type="button" id="plc-close"></button></header><p id="plc-lead"></p><button type="button" class="plc-btn" id="plc-step1"></button><p id="plc-nudge" aria-live="polite" hidden></p><button type="button" class="plc-btn" id="plc-step2"></button><div id="plc-explain" hidden><p id="plc-why"></p><button type="button" class="plc-btn main" id="plc-apply" hidden></button><button type="button" class="plc-btn" id="plc-keep"></button></div>';

    document.body.appendChild(orb);
    document.body.appendChild(panel);

    ui.style = style;
    ui.orb = orb;
    ui.canvas = canvas;
    ui.ctx = canvas.getContext('2d');
    ui.panel = panel;
    ui.title = document.getElementById('plc-title');
    ui.kicker = document.getElementById('plc-kicker');
    ui.lead = document.getElementById('plc-lead');
    ui.closeBtn = document.getElementById('plc-close');
    ui.step1 = document.getElementById('plc-step1');
    ui.step2 = document.getElementById('plc-step2');
    ui.nudge = document.getElementById('plc-nudge');
    ui.explain = document.getElementById('plc-explain');
    ui.why = document.getElementById('plc-why');
    ui.apply = document.getElementById('plc-apply');
    ui.keep = document.getElementById('plc-keep');
    ui.step2.disabled = true;

    if (ui.ctx) {
      ui.ctx.imageSmoothingEnabled = true;
      try { ui.ctx.imageSmoothingQuality = 'high'; } catch (e) {}
    }

    orb.addEventListener('pointerenter', function () { hover = true; updateSpeed(); });
    orb.addEventListener('pointerleave', function () { hover = false; if (!panelOpen) pressed = false; updateSpeed(); });
    orb.addEventListener('pointerdown', function () { pressed = true; updateSpeed(); });
    orb.addEventListener('pointerup', function () { if (!panelOpen) pressed = false; updateSpeed(); });
    orb.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (panelOpen) closePanel(); else openPanel();
    });
    ui.closeBtn.addEventListener('click', function () { closePanel(); });
    ui.keep.addEventListener('click', function () { closePanel(); });
    ui.step1.addEventListener('click', function () { showStep1(); });
    ui.step2.addEventListener('click', function () { if (!ui.step2.disabled) showStep2(); });
    ui.apply.addEventListener('click', function () { applyHint(); });
    document.addEventListener('keydown', function (e) {
      if (!panelOpen) return;
      if ((e.key || e.code) === 'Escape') { closePanel(); e.stopPropagation(); }
    });
    var board = document.getElementById('board');
    if (board) board.addEventListener('pointerdown', function () {
      if (!panelOpen || !lastHint) return;
      window.setTimeout(function () {
        var pack = currentHint();
        if (pack.sig !== lastSig) {
          clearMarks();
          ui.nudge.hidden = true;
          ui.explain.hidden = true;
          ui.step2.disabled = true;
          lastHint = null;
        }
      }, 0);
    }, true);

    window.addEventListener('resize', onLayout);
    window.addEventListener('orientationchange', onLayout);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopLoop();
      else if (!reduced()) startLoop();
    });
    if (reducedMq.addEventListener) reducedMq.addEventListener('change', onMotion);
    else if (reducedMq.addListener) reducedMq.addListener(onMotion);
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(onLayout);
      var app = document.getElementById('app');
      if (app) ro.observe(app);
      if (board) ro.observe(board);
    }
    var mo = new MutationObserver(onLayout);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    var ovs = document.querySelectorAll('.ov'), oi;
    for (oi = 0; oi < ovs.length; oi++) mo.observe(ovs[oi], { attributes: true, attributeFilter: ['hidden'] });
    if (document.body) mo.observe(document.body, { childList: true });

    applyCopy();
    resizeCanvas();
    placeOrb();
    if (reduced()) paint();
    else startLoop();
    window.setTimeout(placeOrb, 250);
    window.setTimeout(placeOrb, 900);
  }
  function onLayout() {
    if (dead) return;
    resizeCanvas();
    placeOrb();
    if (panelOpen) {
      applyCopy();
      placePanel();
    }
  }
  function onMotion() {
    updateSpeed();
    if (reduced()) { stopLoop(); paint(); }
    else startLoop();
  }

  if (document.getElementById('board')) build();
  else document.addEventListener('DOMContentLoaded', build);
})();
