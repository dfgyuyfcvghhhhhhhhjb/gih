// ===== Морской бой =====
const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];

let enemy, player, seaOver, myTurn, waiting, enemyTimer;
let peer = null, conn = null, online = false, isHost = false;

// ----- Настройки -----
const settings = { level: 'normal', delay: 700, sound: true, color: '#9fb0d9' };
try { Object.assign(settings, JSON.parse(localStorage.getItem('seaSettings'))); } catch {}

function applySettings() {
  $('set-level').value = settings.level;
  $('set-delay').value = settings.delay;
  $('set-sound').checked = settings.sound;
  $('set-color').value = settings.color;
  $('sea').style.setProperty('--ship', settings.color);
}

$('settings').addEventListener('change', () => {
  settings.level = $('set-level').value;
  settings.delay = Number($('set-delay').value);
  settings.sound = $('set-sound').checked;
  settings.color = $('set-color').value;
  applySettings();
  try { localStorage.setItem('seaSettings', JSON.stringify(settings)); } catch {}
});

let audio;
function beep(result) {
  if (!settings.sound) return;
  try {
    audio = audio || new AudioContext();
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = { miss: 200, hit: 520, sunk: 800 }[result];
    gain.gain.value = 0.08;
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.15);
  } catch {}
}

// ----- Корабли и поле -----
function around(i, diagonal) {
  const x = i % 10, y = Math.floor(i / 10), result = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || (!diagonal && dx && dy)) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < 10 && ny >= 0 && ny < 10) result.push(ny * 10 + nx);
    }
  }
  return result;
}

// случайная расстановка: корабли не касаются друг друга
function makeSide() {
  const ships = [], taken = new Set();
  for (const length of FLEET) {
    let placed = false;
    while (!placed) {
      const horizontal = Math.random() < 0.5;
      const x = Math.floor(Math.random() * (horizontal ? 11 - length : 10));
      const y = Math.floor(Math.random() * (horizontal ? 10 : 11 - length));
      const cellsOfShip = Array.from({ length }, (_, k) =>
        horizontal ? y * 10 + x + k : (y + k) * 10 + x);
      if (cellsOfShip.every((c) => !taken.has(c) && around(c, true).every((n) => !taken.has(n)))) {
        cellsOfShip.forEach((c) => taken.add(c));
        ships.push(cellsOfShip);
        placed = true;
      }
    }
  }
  return { ships, shots: new Set(), hits: new Set() };
}

// поле соперника по сети: его корабли нам неизвестны
const emptySide = () => ({ ships: [], shots: new Set(), hits: new Set() });

const shipAt = (side, i) => side.ships.find((s) => s.includes(i));
const isSunk = (side, ship) => ship.every((c) => side.shots.has(c));
const sunkShips = (side) => side.ships.filter((s) => isSunk(side, s));
const allSunk = (side) => sunkShips(side).length === FLEET.length;

function markAround(side, ship) {
  ship.forEach((c) => around(c, true).forEach((n) => {
    if (!ship.includes(n)) side.shots.add(n);
  }));
}

function shoot(side, i) {
  side.shots.add(i);
  const ship = shipAt(side, i);
  if (!ship) return 'miss';
  side.hits.add(i);
  if (!isSunk(side, ship)) return 'hit';
  markAround(side, ship);
  return 'sunk';
}

// ----- Картинки кораблей -----
function shipSvg(length, vertical) {
  const w = length * 30;
  let parts = `<path d="M2 8 H${w - 12} L${w - 1} 15 L${w - 12} 22 H2 Q0 15 2 8Z" fill="var(--ship)" stroke="#1b2336" stroke-width="1.5"/>`;
  for (let k = 0; k < length; k++) {
    parts += `<circle cx="${k * 30 + 14}" cy="15" r="4.5" fill="#46557d"/>`;
    parts += `<rect x="${k * 30 + 14}" y="13.8" width="10" height="2.4" fill="#1b2336"/>`;
  }
  const box = vertical ? `0 0 30 ${w}` : `0 0 ${w} 30`;
  const group = vertical ? `<g transform="translate(30 0) rotate(90)">${parts}</g>` : parts;
  return `<svg viewBox="${box}" preserveAspectRatio="none">${group}</svg>`;
}

function renderField(id, side, isEnemy) {
  const field = $(id);
  field.innerHTML = '';
  for (let i = 0; i < 100; i++) {
    const b = document.createElement('button');
    b.style.gridArea = `${Math.floor(i / 10) + 1} / ${(i % 10) + 1}`;
    if (side.shots.has(i)) {
      const ship = shipAt(side, i);
      const damaged = ship || side.hits.has(i);
      b.className = damaged ? (ship && isSunk(side, ship) ? 'sunk' : 'hit') : 'miss';
      b.textContent = damaged ? '✕' : '•';
    }
    if (isEnemy) b.addEventListener('click', () => playerShot(i));
    field.appendChild(b);
  }
  side.ships.forEach((ship) => {
    // корабли противника видны только потопленные или после конца игры
    if (isEnemy && !seaOver && !isSunk(side, ship)) return;
    const vertical = ship.length > 1 && ship[1] - ship[0] === 10;
    const pic = document.createElement('div');
    pic.className = 'boat';
    const row = Math.floor(ship[0] / 10) + 1, col = (ship[0] % 10) + 1;
    pic.style.gridArea = vertical
      ? `${row} / ${col} / span ${ship.length} / span 1`
      : `${row} / ${col} / span 1 / span ${ship.length}`;
    pic.innerHTML = shipSvg(ship.length, vertical);
    field.appendChild(pic);
  });
}

// сколько кораблей осталось
function renderFleet(id, side) {
  const sunk = sunkShips(side);
  let html = `<b>Осталось кораблей: ${FLEET.length - sunk.length} из ${FLEET.length}</b>`;
  for (const length of [4, 3, 2, 1]) {
    const total = FLEET.filter((n) => n === length).length;
    const left = total - sunk.filter((s) => s.length === length).length;
    html += `<div class="fleet-row${left ? '' : ' gone'}"><span style="width:${length * 22}px">${shipSvg(length, false)}</span> × ${left}</div>`;
  }
  $(id).innerHTML = html;
}

function renderSea(message) {
  if (message) $('sea-status').textContent = message;
  renderField('enemy-field', enemy, true);
  renderField('my-field', player, false);
  renderFleet('enemy-fleet', enemy);
  renderFleet('my-fleet', player);
  $('sea-restart').textContent = online ? 'Реванш' : 'Новая расстановка';
  $('sea-restart').disabled = online && !seaOver;
}

// ----- Ходы -----
function playerShot(i) {
  if (seaOver || !myTurn || waiting || enemy.shots.has(i)) return;
  if (online) {
    waiting = true;
    conn.send({ type: 'shot', i });
    return;
  }
  const result = shoot(enemy, i);
  afterMyShot(result, allSunk(enemy));
}

function afterMyShot(result, won) {
  beep(result);
  if (won) {
    seaOver = true;
    renderSea('Вы победили! 🎉');
  } else if (result === 'miss') {
    myTurn = false;
    renderSea(online ? 'Мимо. Ходит соперник…' : 'Мимо. Ходит компьютер…');
    if (!online) enemyTimer = setTimeout(computerShot, settings.delay);
  } else {
    renderSea(result === 'sunk' ? 'Корабль потоплен! Стреляйте ещё' : 'Попадание! Стреляйте ещё');
  }
}

function afterEnemyShot(result, lost) {
  const who = online ? 'Соперник' : 'Компьютер';
  beep(result);
  if (lost) {
    seaOver = true;
    renderSea(online ? 'Победил соперник' : 'Победил компьютер 🤖');
  } else if (result === 'miss') {
    myTurn = true;
    renderSea(`${who} промахнулся. Ваш ход`);
  } else {
    renderSea(`${who} попал и стреляет снова…`);
    if (!online) enemyTimer = setTimeout(computerShot, settings.delay);
  }
}

function chooseTarget() {
  const free = [...Array(100).keys()].filter((c) => !player.shots.has(c));
  const random = (list) => list[Math.floor(Math.random() * list.length)];
  if (settings.level === 'easy') return random(free);

  // раненые, но ещё не потопленные клетки
  const wounded = [...player.hits].filter((c) => !isSunk(player, shipAt(player, c)));
  let targets = wounded.flatMap((c) => around(c, false)).filter((c) => !player.shots.has(c));
  if (wounded.length > 1) {
    const row = Math.floor(wounded[0] / 10);
    const sameRow = row === Math.floor(wounded[1] / 10);
    targets = targets.filter((c) => sameRow
      ? Math.floor(c / 10) === row
      : c % 10 === wounded[0] % 10);
  }
  if (targets.length) return random(targets);

  if (settings.level === 'hard') {
    // бьём туда, где помещается больше вариантов оставшихся кораблей
    const score = Array(100).fill(0);
    player.ships.filter((s) => !isSunk(player, s)).forEach(({ length }) => {
      for (let c = 0; c < 100; c++) {
        for (const step of [1, 10]) {
          const line = Array.from({ length }, (_, k) => c + k * step);
          const fits = step === 1 ? (c % 10) + length <= 10 : line[length - 1] < 100;
          if (fits && line.every((n) => !player.shots.has(n))) line.forEach((n) => score[n]++);
        }
      }
    });
    const best = Math.max(...free.map((c) => score[c]));
    return random(free.filter((c) => score[c] === best));
  }
  return random(free);
}

function computerShot() {
  const result = shoot(player, chooseTarget());
  afterEnemyShot(result, allSunk(player));
}

// ----- Новая игра -----
function resetBattle(newShips) {
  clearTimeout(enemyTimer);
  if (newShips) player = makeSide();
  player.shots.clear();
  player.hits.clear();
  enemy = online ? emptySide() : makeSide();
  seaOver = false;
  waiting = false;
  myTurn = online ? isHost : true;
  renderSea(myTurn ? 'Ваш ход: стреляйте по полю противника' : 'Первым ходит соперник…');
}

$('sea-restart').addEventListener('click', () => {
  if (online) conn.send({ type: 'restart' });
  resetBattle(true);
});

// ----- Игра по сети (PeerJS) -----
const PREFIX = 'igrovaya-komnata-sea-';
const netStatus = (text) => { $('net-status').textContent = text; };

function onData(msg) {
  const valid = Number.isInteger(msg.i) && msg.i >= 0 && msg.i < 100;
  if (msg.type === 'shot' && valid && !myTurn && !seaOver && !player.shots.has(msg.i)) {
    const result = shoot(player, msg.i);
    const over = allSunk(player);
    conn.send({
      type: 'result', i: msg.i, result, over,
      ship: result === 'sunk' ? shipAt(player, msg.i) : null,
      fleet: over ? player.ships : null,
    });
    afterEnemyShot(result, over);
  } else if (msg.type === 'result' && valid && waiting) {
    waiting = false;
    enemy.shots.add(msg.i);
    if (msg.result !== 'miss') enemy.hits.add(msg.i);
    if (msg.ship) {
      enemy.ships.push(msg.ship);
      markAround(enemy, msg.ship);
    }
    afterMyShot(msg.result, msg.over);
  } else if (msg.type === 'restart' && seaOver) {
    resetBattle(true);
  }
}

function connect(connection) {
  conn = connection;
  conn.on('open', () => {
    online = true;
    netStatus('Соперник подключён ✅');
    resetBattle(false);
  });
  conn.on('data', onData);
  conn.on('close', () => leaveOnline('Соперник отключился. Снова игра с компьютером'));
}

function leaveOnline(text) {
  const old = peer;
  peer = null;
  conn = null;
  online = false;
  if (old) old.destroy();
  $('net-leave').hidden = true;
  netStatus(text);
  resetBattle(true);
}

function openPeer(id, onReady) {
  if (typeof Peer === 'undefined') {
    netStatus('Нет связи: проверьте интернет и обновите страницу');
    return;
  }
  if (peer) leaveOnline('');
  const current = new Peer(id);
  peer = current;
  $('net-leave').hidden = false;
  netStatus('Подключение…');
  current.on('open', onReady);
  current.on('error', (err) => {
    if (peer !== current) return;
    leaveOnline(err.type === 'peer-unavailable'
      ? 'Комната с таким кодом не найдена'
      : 'Ошибка соединения. Попробуйте ещё раз');
  });
}

$('net-create').addEventListener('click', () => {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  openPeer(PREFIX + code, () => {
    isHost = true;
    netStatus(`Код комнаты: ${code}. Отправьте его другу и ждите`);
    peer.on('connection', (c) => {
      if (conn) c.close(); // в комнате только двое
      else connect(c);
    });
  });
});

$('net-join').addEventListener('click', () => {
  const code = $('net-code').value.trim();
  if (!code) return netStatus('Введите код комнаты');
  openPeer(undefined, () => {
    isHost = false;
    connect(peer.connect(PREFIX + code, { reliable: true }));
  });
});

$('net-leave').addEventListener('click', () => leaveOnline('Вы вышли из комнаты'));

applySettings();
player = makeSide();
resetBattle(false);
