const $ = (id) => document.getElementById(id);

// ===== Переключение игр =====
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab, .game').forEach((el) => el.classList.remove('active'));
    tab.classList.add('active');
    $(tab.dataset.game).classList.add('active');
    if (tab.dataset.game !== 'snake' && timer) {
      stopSnake('Игра остановлена. Нажмите «Старт»');
    }
  });
});

// ===== Змейка =====
const ctx = $('canvas').getContext('2d');
const SIZE = 20; // клеток в ряду
const CELL = 20; // пикселей в клетке
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
};
let snake, dir, nextDir, food, score, timer = null;
let best = 0;
try { best = Number(localStorage.getItem('snakeBest')) || 0; } catch {}
$('best').textContent = best;

function placeFood() {
  do {
    food = [Math.floor(Math.random() * SIZE), Math.floor(Math.random() * SIZE)];
  } while (snake.some(([x, y]) => x === food[0] && y === food[1]));
}

function draw() {
  ctx.clearRect(0, 0, 400, 400);
  ctx.fillStyle = '#ff5d5d';
  ctx.fillRect(food[0] * CELL, food[1] * CELL, CELL - 2, CELL - 2);
  ctx.fillStyle = '#4ade80';
  snake.forEach(([x, y]) => ctx.fillRect(x * CELL, y * CELL, CELL - 2, CELL - 2));
}

function startSnake() {
  clearInterval(timer);
  snake = [[10, 10], [9, 10], [8, 10]];
  dir = nextDir = DIRS.right;
  score = 0;
  $('score').textContent = score;
  $('snake-status').textContent = 'Играем!';
  placeFood();
  draw();
  timer = setInterval(step, 120);
}

function stopSnake(message) {
  clearInterval(timer);
  timer = null;
  $('snake-status').textContent = message;
}

function step() {
  dir = nextDir;
  const head = [snake[0][0] + dir[0], snake[0][1] + dir[1]];
  const eats = head[0] === food[0] && head[1] === food[1];
  // если змейка не ест, хвост в этот ход освобождается
  const body = eats ? snake : snake.slice(0, -1);
  const hitWall = head.some((v) => v < 0 || v >= SIZE);
  if (hitWall || body.some(([x, y]) => x === head[0] && y === head[1])) {
    stopSnake('Игра окончена! Нажмите «Старт»');
    return;
  }
  snake = [head, ...body];
  if (eats) {
    score++;
    $('score').textContent = score;
    if (score > best) {
      best = score;
      $('best').textContent = best;
      try { localStorage.setItem('snakeBest', best); } catch {}
    }
    placeFood();
  }
  draw();
}

function turn(name) {
  const d = DIRS[name];
  // запрещаем разворот на 180°
  if (dir && (d[0] !== -dir[0] || d[1] !== -dir[1])) nextDir = d;
}

document.addEventListener('keydown', (e) => {
  if (KEYS[e.code] && timer) {
    e.preventDefault();
    turn(KEYS[e.code]);
  }
});
document.querySelectorAll('.pad button').forEach((b) => {
  b.addEventListener('click', () => turn(b.dataset.dir));
});
$('snake-start').addEventListener('click', startSnake);

// ===== Крестики-нолики =====
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
let cells, over;

const winner = (mark) => LINES.some((line) => line.every((i) => cells[i] === mark));

// ход, который завершает линию для указанного знака
function findMove(mark) {
  return cells.findIndex((v, i) => !v && LINES.some(
    (line) => line.includes(i) && line.every((j) => j === i || cells[j] === mark)
  ));
}

function computerMove() {
  let move = findMove('O');
  if (move < 0) move = findMove('X');
  if (move < 0 && !cells[4]) move = 4;
  if (move < 0) {
    const free = cells.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    move = free[Math.floor(Math.random() * free.length)];
  }
  cells[move] = 'O';
}

function checkEnd() {
  let text = '';
  if (winner('X')) text = 'Вы победили! 🎉';
  else if (winner('O')) text = 'Победил компьютер 🤖';
  else if (cells.every(Boolean)) text = 'Ничья 🤝';
  if (text) {
    over = true;
    $('ttt-status').textContent = text;
  }
}

function renderBoard() {
  $('board').innerHTML = '';
  cells.forEach((value, i) => {
    const b = document.createElement('button');
    b.textContent = value;
    b.addEventListener('click', () => {
      if (over || cells[i]) return;
      cells[i] = 'X';
      checkEnd();
      if (!over) {
        computerMove();
        checkEnd();
      }
      renderBoard();
    });
    $('board').appendChild(b);
  });
}

function startTtt() {
  cells = Array(9).fill('');
  over = false;
  $('ttt-status').textContent = 'Вы играете за X';
  renderBoard();
}
$('ttt-restart').addEventListener('click', startTtt);

// ===== Найди пару =====
let opened, found, moves, round = 0;

function startMemory() {
  round++;
  const current = round;
  const icons = ['🍎', '🍌', '🍇', '🍉', '🐶', '🐱', '🚀', '⭐'];
  const deck = [...icons, ...icons];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  opened = [];
  found = 0;
  moves = 0;
  $('memory-status').textContent = 'Ходов: 0';
  $('cards').innerHTML = '';

  deck.forEach((icon) => {
    const card = document.createElement('button');
    card.textContent = '?';
    card.addEventListener('click', () => {
      if (opened.length === 2 || card.classList.contains('open')) return;
      card.textContent = icon;
      card.classList.add('open');
      opened.push(card);
      if (opened.length < 2) return;

      $('memory-status').textContent = `Ходов: ${++moves}`;
      const [a, b] = opened;
      if (a.textContent === b.textContent) {
        opened = [];
        if (++found === icons.length) {
          $('memory-status').textContent = `Победа за ${moves} ходов! 🎉`;
        }
      } else {
        setTimeout(() => {
          if (current !== round) return; // игру уже перезапустили
          opened.forEach((c) => {
            c.textContent = '?';
            c.classList.remove('open');
          });
          opened = [];
        }, 800);
      }
    });
    $('cards').appendChild(card);
  });
}
$('memory-restart').addEventListener('click', startMemory);

// ===== Запуск =====
snake = [[10, 10], [9, 10], [8, 10]];
placeFood();
draw();
startTtt();
startMemory();
