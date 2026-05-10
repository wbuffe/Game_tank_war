const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const waveEl = document.getElementById("wave");
const livesEl = document.getElementById("lives");
const enemiesEl = document.getElementById("enemies");
const overlay = document.getElementById("overlay");
const startButton = document.getElementById("startButton");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const TILE = 40;
const keys = new Set();

let player;
let bullets = [];
let enemies = [];
let walls = [];
let particles = [];
let score = 0;
let wave = 1;
let lives = 3;
let lastTime = 0;
let spawnTimer = 0;
let running = false;
let gameOver = false;

const directions = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
};

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function makeTank(x, y, color, enemy = false) {
  return {
    x,
    y,
    w: 34,
    h: 34,
    color,
    dir: enemy ? "down" : "up",
    speed: enemy ? 72 + wave * 4 : 150,
    cooldown: 0,
    enemy,
    turnTimer: 0,
    shootTimer: enemy ? 0.8 : 0
  };
}

function tankRect(tank, x = tank.x, y = tank.y) {
  return { x, y, w: tank.w, h: tank.h };
}

function buildMap() {
  const blocks = [
    [4, 3], [5, 3], [6, 3], [13, 3], [14, 3], [15, 3],
    [2, 6], [3, 6], [8, 6], [9, 6], [10, 6], [16, 6], [17, 6],
    [6, 9], [7, 9], [12, 9], [13, 9],
    [3, 12], [4, 12], [9, 12], [10, 12], [15, 12], [16, 12]
  ];

  walls = blocks.map(([gx, gy], index) => ({
    x: gx * TILE,
    y: gy * TILE,
    w: TILE,
    h: TILE,
    hp: index % 4 === 0 ? 3 : 2
  }));
}

function resetGame() {
  score = 0;
  wave = 1;
  lives = 3;
  bullets = [];
  enemies = [];
  particles = [];
  spawnTimer = 0;
  running = true;
  gameOver = false;
  player = makeTank(WIDTH / 2 - 17, HEIGHT - 58, "#70d68a");
  buildMap();
  overlay.querySelector("h1").textContent = "坦克大戰";
  overlay.querySelector("p").textContent = "守住戰線，擊毀來襲坦克並撐過更高波次。";
  startButton.textContent = "開始任務";
  overlay.classList.add("is-hidden");
  updateHud();
}

function updateHud() {
  scoreEl.textContent = score;
  waveEl.textContent = wave;
  livesEl.textContent = lives;
  enemiesEl.textContent = enemies.length;
}

function tryMove(tank, dx, dy, dt) {
  const nextX = clamp(tank.x + dx * tank.speed * dt, 0, WIDTH - tank.w);
  const nextY = clamp(tank.y + dy * tank.speed * dt, 0, HEIGHT - tank.h);
  const nextRect = tankRect(tank, nextX, nextY);

  const blockedByWall = walls.some((wall) => rectsOverlap(nextRect, wall));
  const blockedByTank = tank.enemy
    ? rectsOverlap(nextRect, tankRect(player))
    : enemies.some((enemy) => rectsOverlap(nextRect, tankRect(enemy)));

  if (!blockedByWall && !blockedByTank) {
    tank.x = nextX;
    tank.y = nextY;
    return true;
  }

  return false;
}

function fire(tank) {
  if (tank.cooldown > 0) return;
  const dir = directions[tank.dir];
  bullets.push({
    x: tank.x + tank.w / 2 - 4 + dir.x * 18,
    y: tank.y + tank.h / 2 - 4 + dir.y * 18,
    w: 8,
    h: 8,
    dx: dir.x,
    dy: dir.y,
    speed: tank.enemy ? 220 : 310,
    owner: tank.enemy ? "enemy" : "player"
  });
  tank.cooldown = tank.enemy ? 1.1 : 0.32;
}

function spawnEnemy() {
  const positions = [50, WIDTH / 2 - 17, WIDTH - 84];
  const x = positions[Math.floor(Math.random() * positions.length)];
  const enemy = makeTank(x, 34, "#f45f4c", true);

  if (!enemies.some((tank) => rectsOverlap(tankRect(enemy), tankRect(tank)))) {
    enemies.push(enemy);
  }
}

function createExplosion(x, y, color) {
  for (let i = 0; i < 18; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 180;
    particles.push({
      x,
      y,
      dx: Math.cos(angle) * speed,
      dy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.35,
      size: 2 + Math.random() * 4,
      color
    });
  }
}

function damagePlayer() {
  lives -= 1;
  createExplosion(player.x + 17, player.y + 17, "#70d68a");
  player.x = WIDTH / 2 - 17;
  player.y = HEIGHT - 58;
  player.dir = "up";

  if (lives <= 0) {
    running = false;
    gameOver = true;
    overlay.querySelector("h1").textContent = "任務失敗";
    overlay.querySelector("p").textContent = `最終分數：${score}。整備完成後再出擊。`;
    startButton.textContent = "重新開始";
    overlay.classList.remove("is-hidden");
  }
}

function updatePlayer(dt) {
  player.cooldown = Math.max(0, player.cooldown - dt);
  let dx = 0;
  let dy = 0;

  if (keys.has("ArrowUp") || keys.has("w")) {
    dy = -1;
    player.dir = "up";
  } else if (keys.has("ArrowDown") || keys.has("s")) {
    dy = 1;
    player.dir = "down";
  } else if (keys.has("ArrowLeft") || keys.has("a")) {
    dx = -1;
    player.dir = "left";
  } else if (keys.has("ArrowRight") || keys.has("d")) {
    dx = 1;
    player.dir = "right";
  }

  if (dx !== 0 || dy !== 0) tryMove(player, dx, dy, dt);
  if (keys.has(" ")) fire(player);
}

function updateEnemies(dt) {
  spawnTimer -= dt;
  const maxEnemies = Math.min(4 + wave, 9);

  if (spawnTimer <= 0 && enemies.length < maxEnemies) {
    spawnEnemy();
    spawnTimer = Math.max(0.7, 2.2 - wave * 0.16);
  }

  enemies.forEach((enemy) => {
    enemy.cooldown = Math.max(0, enemy.cooldown - dt);
    enemy.turnTimer -= dt;
    enemy.shootTimer -= dt;

    const seesPlayer =
      Math.abs(enemy.x - player.x) < 30 || Math.abs(enemy.y - player.y) < 30;

    if (seesPlayer) {
      if (Math.abs(enemy.x - player.x) > Math.abs(enemy.y - player.y)) {
        enemy.dir = player.x < enemy.x ? "left" : "right";
      } else {
        enemy.dir = player.y < enemy.y ? "up" : "down";
      }
    } else if (enemy.turnTimer <= 0) {
      const options = ["up", "down", "left", "right"];
      enemy.dir = options[Math.floor(Math.random() * options.length)];
      enemy.turnTimer = 0.5 + Math.random() * 1.5;
    }

    const dir = directions[enemy.dir];
    const moved = tryMove(enemy, dir.x, dir.y, dt);
    if (!moved) enemy.turnTimer = 0;
    if (enemy.shootTimer <= 0 || seesPlayer) {
      fire(enemy);
      enemy.shootTimer = 0.9 + Math.random() * 1.5;
    }
  });
}

function updateBullets(dt) {
  bullets.forEach((bullet) => {
    bullet.x += bullet.dx * bullet.speed * dt;
    bullet.y += bullet.dy * bullet.speed * dt;
  });

  bullets = bullets.filter((bullet) => {
    const out = bullet.x < -20 || bullet.x > WIDTH + 20 || bullet.y < -20 || bullet.y > HEIGHT + 20;
    if (out) return false;

    for (const wall of walls) {
      if (rectsOverlap(bullet, wall)) {
        wall.hp -= 1;
        createExplosion(bullet.x + 4, bullet.y + 4, "#f7c44a");
        return false;
      }
    }

    if (bullet.owner === "player") {
      const hitIndex = enemies.findIndex((enemy) => rectsOverlap(bullet, tankRect(enemy)));
      if (hitIndex >= 0) {
        const [enemy] = enemies.splice(hitIndex, 1);
        score += 100;
        createExplosion(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, "#f45f4c");
        if (score > 0 && score % 700 === 0) wave += 1;
        return false;
      }
    } else if (rectsOverlap(bullet, tankRect(player))) {
      damagePlayer();
      return false;
    }

    return true;
  });

  walls = walls.filter((wall) => wall.hp > 0);
}

function updateParticles(dt) {
  particles.forEach((particle) => {
    particle.x += particle.dx * dt;
    particle.y += particle.dy * dt;
    particle.life -= dt;
  });
  particles = particles.filter((particle) => particle.life > 0);
}

function update(dt) {
  if (!running) return;
  updatePlayer(dt);
  updateEnemies(dt);
  updateBullets(dt);
  updateParticles(dt);
  updateHud();
}

function drawGrid() {
  ctx.fillStyle = "#151a1d";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
  ctx.lineWidth = 1;

  for (let x = 0; x <= WIDTH; x += TILE) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, HEIGHT);
    ctx.stroke();
  }

  for (let y = 0; y <= HEIGHT; y += TILE) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WIDTH, y);
    ctx.stroke();
  }
}

function drawWalls() {
  walls.forEach((wall) => {
    ctx.fillStyle = wall.hp > 2 ? "#8d7861" : "#6c5948";
    ctx.fillRect(wall.x + 2, wall.y + 2, wall.w - 4, wall.h - 4);
    ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
    for (let y = wall.y + 8; y < wall.y + wall.h; y += 12) {
      ctx.fillRect(wall.x + 3, y, wall.w - 6, 3);
    }
  });
}

function drawTank(tank) {
  const cx = tank.x + tank.w / 2;
  const cy = tank.y + tank.h / 2;
  const dir = directions[tank.dir];

  ctx.fillStyle = "#111418";
  ctx.fillRect(tank.x + 2, tank.y + 4, tank.w - 4, tank.h - 8);
  ctx.fillStyle = tank.color;
  ctx.fillRect(tank.x + 6, tank.y + 3, tank.w - 12, tank.h - 6);
  ctx.fillStyle = "#f4f0e8";
  ctx.fillRect(cx - 6, cy - 6, 12, 12);
  ctx.strokeStyle = tank.color;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + dir.x * 24, cy + dir.y * 24);
  ctx.stroke();
}

function drawBullets() {
  bullets.forEach((bullet) => {
    ctx.fillStyle = bullet.owner === "player" ? "#f7c44a" : "#f45f4c";
    ctx.fillRect(bullet.x, bullet.y, bullet.w, bullet.h);
  });
}

function drawParticles() {
  particles.forEach((particle) => {
    ctx.globalAlpha = clamp(particle.life * 2.2, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
  });
  ctx.globalAlpha = 1;
}

function draw() {
  drawGrid();
  drawWalls();
  if (player) drawTank(player);
  enemies.forEach(drawTank);
  drawBullets();
  drawParticles();

  if (!running && !gameOver) {
    ctx.fillStyle = "rgba(247, 196, 74, 0.12)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
}

function loop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000 || 0, 0.033);
  lastTime = timestamp;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function setKey(key, pressed) {
  if (pressed) {
    keys.add(key);
  } else {
    keys.delete(key);
  }
}

window.addEventListener("keydown", (event) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) {
    event.preventDefault();
  }
  setKey(event.key.toLowerCase() === " " ? " " : event.key.toLowerCase(), true);
  if (event.key.startsWith("Arrow")) setKey(event.key, true);
});

window.addEventListener("keyup", (event) => {
  setKey(event.key.toLowerCase() === " " ? " " : event.key.toLowerCase(), false);
  if (event.key.startsWith("Arrow")) setKey(event.key, false);
});

document.querySelectorAll("[data-key]").forEach((button) => {
  const key = button.dataset.key;
  const press = (event) => {
    event.preventDefault();
    button.classList.add("is-pressed");
    setKey(key, true);
  };
  const release = (event) => {
    event.preventDefault();
    button.classList.remove("is-pressed");
    setKey(key, false);
  };

  button.addEventListener("pointerdown", press);
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("pointerleave", release);
});

startButton.addEventListener("click", resetGame);

buildMap();
player = makeTank(WIDTH / 2 - 17, HEIGHT - 58, "#70d68a");
updateHud();
draw();
requestAnimationFrame(loop);
