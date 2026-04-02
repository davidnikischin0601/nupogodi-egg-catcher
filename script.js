/**
 * Eierfang! – Das Ei-Fang-Spiel
 * Vanilla JS / Canvas – keine Bibliotheken
 */

// ─────────────────────────────────────────────
// POLYFILL: roundRect für ältere Browser
// ─────────────────────────────────────────────
function fillRoundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
  c.fill();
}

// ─────────────────────────────────────────────
// AUDIO (Web Audio API – keine Dateien nötig)
// ─────────────────────────────────────────────
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

function ensureAudio() {
  if (!audioCtx) audioCtx = new AudioCtx();
}

function playTone(freq, type, duration, gainVal = 0.3) {
  try {
    ensureAudio();
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type      = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + duration);
  } catch (_) {}
}

function soundCatch() {
  // Fröhlicher Aufwärts-Sweep
  playTone(440, 'square', 0.06, 0.25);
  setTimeout(() => playTone(880, 'square', 0.08, 0.2), 60);
}

function soundBreak() {
  // Tiefes Krachen
  playTone(120, 'sawtooth', 0.12, 0.35);
  setTimeout(() => playTone(80, 'sawtooth', 0.1, 0.3), 50);
}

function soundGameOver() {
  [440, 330, 220, 110].forEach((f, i) => {
    setTimeout(() => playTone(f, 'square', 0.18, 0.3), i * 160);
  });
}

// ─────────────────────────────────────────────
// DOM-REFERENZEN
// ─────────────────────────────────────────────
const screenStart    = document.getElementById('screen-start');
const screenGame     = document.getElementById('screen-game');
const screenGameover = document.getElementById('screen-gameover');

const btnStart       = document.getElementById('btn-start');
const btnRestart     = document.getElementById('btn-restart');
const btnMenu        = document.getElementById('btn-menu');

const scoreEl        = document.getElementById('score');
const hiscoreEl      = document.getElementById('hiscore');
const livesEl        = document.getElementById('lives');
const finalScoreEl   = document.getElementById('final-score');
const newHsMsg       = document.getElementById('new-highscore-msg');
const pauseBanner    = document.getElementById('pause-banner');
const hiscoreDisplay = document.getElementById('highscore-display');

const canvas         = document.getElementById('game-canvas');
const ctx            = canvas.getContext('2d');

const henLeft        = document.getElementById('hen-left');
const henCenter      = document.getElementById('hen-center');
const henRight       = document.getElementById('hen-right');
const hens           = [henLeft, henCenter, henRight];
const hudDiff        = document.getElementById('hud-diff');
const diffBtns       = document.querySelectorAll('.diff-btn');

// ─────────────────────────────────────────────
// KONSTANTEN
// ─────────────────────────────────────────────
const COLS          = 3;         // linke / mittlere / rechte Spur
const ROWS          = 2;         // obere / untere Fangzone
const MAX_LIVES     = 3;
const CATCH_ZONE_H  = 64;        // Pixel-Höhe der Fangzone (je Reihe)
const EGG_RADIUS    = 14;
const BASE_SPEED    = 1.8;       // Pixel/Frame bei Score 0
const SPEED_STEP    = 0.0015;    // Geschwindigkeitszuwachs pro Punkt
const SPAWN_BASE    = 120;       // Frames zwischen Spawns (Basis)
const SPAWN_MIN     = 50;

// ─────────────────────────────────────────────
// SCHWIERIGKEITSGRADE
// ─────────────────────────────────────────────
const DIFFICULTIES = {
  easy:   { label: 'LEICHT', speedMul: 0.65, spawnMul: 1.5,  stepMul: 0.6,  doubleChance: 0    },
  medium: { label: 'MITTEL', speedMul: 1.0,  spawnMul: 1.0,  stepMul: 1.0,  doubleChance: 0    },
  hard:   { label: 'SCHWER', speedMul: 1.5,  spawnMul: 0.65, stepMul: 1.8,  doubleChance: 0.25 },
};

let currentDiff = 'medium'; // Standard

// Farben
const C_EGG         = '#fffbe6';
const C_EGG_SHADOW  = '#c8b85a';
const C_BROKEN      = '#ff6633';
const C_WOLF_BODY   = '#888888';
const C_WOLF_SNOUT  = '#cc9966';
const C_WOLF_EYE    = '#ffff00';
const C_WOLF_SCARF  = '#cc0000';
const C_LANE_LINE   = '#1a3a1a';

// ─────────────────────────────────────────────
// SPIELZUSTAND
// ─────────────────────────────────────────────
let state = {};          // wird in resetGame() initialisiert
let animId    = null;
let paused    = false;
let gameEnding = false;  // true während Hase tanzt, bevor Game-Over-Screen
let endTimer   = null;   // setTimeout-Handle für verzögertes endGame()
let rabbit     = { mood: 'hidden', timer: 0 }; // 'hidden'|'happy'|'dancing'

function resetGame() {
  state = {
    score:       0,
    lives:       MAX_LIVES,
    wolfCol:     0,        // 0 = links, 1 = rechts
    wolfRow:     1,        // 0 = oben, 1 = unten
    eggs:        [],       // aktive Eier
    particles:   [],       // Bruchstück-Partikel
    spawnTimer:  0,
    frameCount:  0,
  };
  gameEnding = false;
  if (endTimer) { clearTimeout(endTimer); endTimer = null; }
  rabbit = { mood: 'hidden', timer: 0 };
}

// ─────────────────────────────────────────────
// CANVAS-GRÖßE
// ─────────────────────────────────────────────
function resizeCanvas() {
  const area = document.getElementById('game-area');
  const rect = area.getBoundingClientRect();
  // Canvas füllt den Bereich zwischen Hühnern und Boden
  canvas.width  = Math.round(rect.width);
  canvas.height = canvas.offsetHeight || 400;
}

// ─────────────────────────────────────────────
// HILFSFUNKTIONEN
// ─────────────────────────────────────────────
function getColX(col) {
  // Mittelpunkt der jeweiligen Spur (gleichmäßig verteilt)
  return canvas.width * (col + 0.5) / COLS;
}

function getRowY(row) {
  // row 0 = obere Fangzone, row 1 = untere Fangzone
  if (row === 0) return CATCH_ZONE_H * 0.5;
  return canvas.height - CATCH_ZONE_H * 0.5;
}

function eggSpeed() {
  const d = DIFFICULTIES[currentDiff];
  return (BASE_SPEED + state.score * SPEED_STEP * d.stepMul) * d.speedMul;
}

function spawnInterval() {
  const d = DIFFICULTIES[currentDiff];
  return Math.max(SPAWN_MIN, (SPAWN_BASE - Math.floor(state.score * 0.8)) * d.spawnMul);
}

// ─────────────────────────────────────────────
// HIGHSCORE
// ─────────────────────────────────────────────
function loadHighscore() {
  return parseInt(localStorage.getItem('eierfang_hs') || '0', 10);
}

function saveHighscore(s) {
  localStorage.setItem('eierfang_hs', String(s));
}

function updateHUD() {
  scoreEl.textContent   = state.score;
  hiscoreEl.textContent = Math.max(state.score, loadHighscore());
  const hearts = '❤️ '.repeat(state.lives).trim() || '–';
  livesEl.textContent   = hearts;
  hudDiff.textContent   = DIFFICULTIES[currentDiff].label;
  hudDiff.className     = currentDiff;
}

// ─────────────────────────────────────────────
// EI-VERWALTUNG
// ─────────────────────────────────────────────
function animateHen(col) {
  const hen = hens[col];
  hen.classList.remove('laying');
  void hen.offsetWidth;
  hen.classList.add('laying');
}

function spawnEgg() {
  const d   = DIFFICULTIES[currentDiff];
  const col = Math.floor(Math.random() * COLS); // 0, 1 oder 2

  state.eggs.push({ col, x: getColX(col), y: 0, broken: false, brokenT: 0 });
  animateHen(col);

  // Auf Schwer: zweites Ei aus einer anderen Spur – versetzt (nie gleiche Höhe)
  if (d.doubleChance > 0 && Math.random() < d.doubleChance) {
    const others = [0, 1, 2].filter(c => c !== col);
    const col2   = others[Math.floor(Math.random() * others.length)];
    const yStart = -(50 + Math.random() * 90);
    state.eggs.push({ col: col2, x: getColX(col2), y: yStart, broken: false, brokenT: 0 });
    animateHen(col2);
  }
}

function updateEggs() {
  const speed    = eggSpeed();
  const floorY   = canvas.height;          // Boden = untere Canvas-Kante
  const catchBot = canvas.height - CATCH_ZONE_H;
  const catchTop = CATCH_ZONE_H;

  for (let i = state.eggs.length - 1; i >= 0; i--) {
    const egg = state.eggs[i];

    if (egg.broken) {
      egg.brokenT++;
      if (egg.brokenT > 45) state.eggs.splice(i, 1);
      continue;
    }

    egg.y += speed;

    // ── Fangen prüfen ──
    // Untere Fangzone: Wolf ist unten (row 1) und selbe Spalte
    if (
      egg.y >= catchBot &&
      egg.y < catchBot + CATCH_ZONE_H * 0.55 &&
      state.wolfRow === 1 &&
      state.wolfCol === egg.col
    ) {
      caughtEgg(i);
      continue;
    }

    // Obere Fangzone: Wolf ist oben (row 0) und selbe Spalte
    if (
      egg.y >= catchTop - EGG_RADIUS &&
      egg.y < catchTop + CATCH_ZONE_H * 0.4 &&
      state.wolfRow === 0 &&
      state.wolfCol === egg.col
    ) {
      caughtEgg(i);
      continue;
    }

    // ── Boden erreicht → zerbricht ──
    if (egg.y >= floorY - EGG_RADIUS) {
      breakEgg(i, egg.x, floorY - EGG_RADIUS);
    }
  }
}

function caughtEgg(i) {
  const egg = state.eggs[i];
  state.eggs.splice(i, 1);
  state.score++;
  updateHUD();
  soundCatch();
  // Score-Pop-Animation
  scoreEl.classList.remove('score-pop');
  void scoreEl.offsetWidth;
  scoreEl.classList.add('score-pop');
}

function breakEgg(i, x, y) {
  const egg = state.eggs[i];
  egg.broken  = true;
  egg.brokenT = 0;
  egg.x       = x;
  egg.y       = y;

  // Partikel erzeugen
  for (let p = 0; p < 8; p++) {
    const angle = (Math.PI * 2 * p) / 8 + Math.random() * 0.4;
    state.particles.push({
      x,
      y,
      vx:   Math.cos(angle) * (1.5 + Math.random() * 2),
      vy:   Math.sin(angle) * (1.5 + Math.random() * 2) - 1,
      life: 30 + Math.random() * 20,
      maxLife: 50,
    });
  }

  state.lives--;
  updateHUD();
  soundBreak();

  // Rotes Flackern
  canvas.style.animation = 'none';
  canvas.style.background = 'rgba(255,50,50,.15)';
  setTimeout(() => { canvas.style.background = ''; }, 200);

  if (state.lives <= 0) {
    // Hase lacht und tanzt Lambada – dann erst Game Over
    gameEnding = true;
    rabbit = { mood: 'dancing', timer: 260 };
    endTimer = setTimeout(endGame, 4400);
  } else {
    // Hase freut sich kurz
    rabbit = { mood: 'happy', timer: 95 };
  }
}

// ─────────────────────────────────────────────
// PARTIKEL
// ─────────────────────────────────────────────
function updateParticles() {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x   += p.vx;
    p.y   += p.vy;
    p.vy  += 0.15; // Schwerkraft
    p.life--;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
}

// ─────────────────────────────────────────────
// ZEICHNEN
// ─────────────────────────────────────────────
function drawBackground() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Spurtrennlinien (2 Linien für 3 Spuren)
  ctx.strokeStyle = C_LANE_LINE;
  ctx.lineWidth   = 2;
  ctx.setLineDash([8, 8]);
  for (let i = 1; i < COLS; i++) {
    const lx = canvas.width * i / COLS;
    ctx.beginPath();
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx, canvas.height);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Fangzonen-Markierungen (je Spur)
  ctx.strokeStyle = 'rgba(57,255,20,.08)';
  ctx.lineWidth   = 1;
  const laneW = canvas.width / COLS;
  for (let i = 0; i < COLS; i++) {
    const lx = i * laneW;
    ctx.strokeRect(lx + 4, 0, laneW - 8, CATCH_ZONE_H);
    ctx.strokeRect(lx + 4, canvas.height - CATCH_ZONE_H, laneW - 8, CATCH_ZONE_H);
  }
}

function drawEggs() {
  for (const egg of state.eggs) {
    if (egg.broken) {
      // Zerbrochenes Ei (Kreuz-Form)
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - egg.brokenT / 45);
      ctx.strokeStyle = C_BROKEN;
      ctx.lineWidth   = 3;
      ctx.beginPath();
      ctx.moveTo(egg.x - 8, egg.y - 8);
      ctx.lineTo(egg.x + 8, egg.y + 8);
      ctx.moveTo(egg.x + 8, egg.y - 8);
      ctx.lineTo(egg.x - 8, egg.y + 8);
      ctx.stroke();
      // Dotter-Pfütze
      ctx.fillStyle = 'rgba(255,180,0,.5)';
      ctx.beginPath();
      ctx.ellipse(egg.x, egg.y + 6, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Intaktes Ei
      ctx.save();
      // Schatten
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath();
      ctx.ellipse(egg.x + 2, egg.y + 4, EGG_RADIUS * 0.8, EGG_RADIUS * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Ei-Körper (Oval)
      const grad = ctx.createRadialGradient(egg.x - 3, egg.y - 4, 2, egg.x, egg.y, EGG_RADIUS);
      grad.addColorStop(0, '#fff');
      grad.addColorStop(1, C_EGG_SHADOW);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(egg.x, egg.y, EGG_RADIUS * 0.75, EGG_RADIUS, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = C_EGG_SHADOW;
      ctx.lineWidth   = 1;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawParticles() {
  for (const p of state.particles) {
    const alpha = p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle   = `hsl(${30 + alpha * 20}, 100%, 60%)`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3 * alpha + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Rosa Schleife – gezeichnet bei (cx, cy) als Mittelpunkt des Knotens
 */
function drawBow(c, cx, cy) {
  const pink      = '#ff69b4';   // Hot Pink
  const pinkDark  = '#c2185b';   // dunklere Randfarbe
  const pinkLight = '#ffb3d9';   // Glanz-Highlight

  c.save();
  c.translate(cx, cy);

  // ── Linke Schlaufe ──
  c.fillStyle = pink;
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-14, -4,  -18, -16, -9, -18);
  c.bezierCurveTo(-4,  -19,  -2,  -10,  0,   0);
  c.closePath();
  c.fill();
  // Rand
  c.strokeStyle = pinkDark;
  c.lineWidth   = 1;
  c.stroke();
  // Glanz
  c.fillStyle = pinkLight;
  c.beginPath();
  c.ellipse(-10, -13, 3, 2, -0.5, 0, Math.PI * 2);
  c.fill();

  // ── Rechte Schlaufe ──
  c.fillStyle = pink;
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(14, -4,  18, -16,  9, -18);
  c.bezierCurveTo(4,  -19,  2,  -10,  0,   0);
  c.closePath();
  c.fill();
  c.strokeStyle = pinkDark;
  c.lineWidth   = 1;
  c.stroke();
  // Glanz
  c.fillStyle = pinkLight;
  c.beginPath();
  c.ellipse(10, -13, 3, 2, 0.5, 0, Math.PI * 2);
  c.fill();

  // ── Mittlerer Knoten ──
  c.fillStyle = pinkDark;
  c.beginPath();
  c.ellipse(0, -1, 4, 3.5, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = pinkLight;
  c.beginPath();
  c.ellipse(-1, -2, 1.5, 1, -0.3, 0, Math.PI * 2);
  c.fill();

  // ── Herabhängende Enden ──
  c.strokeStyle = pink;
  c.lineWidth   = 2.5;
  c.lineCap     = 'round';
  // links
  c.beginPath();
  c.moveTo(-2, 2);
  c.quadraticCurveTo(-7, 8, -5, 13);
  c.stroke();
  // rechts
  c.beginPath();
  c.moveTo(2, 2);
  c.quadraticCurveTo(7, 8, 5, 13);
  c.stroke();

  c.restore();
}

/**
 * Wolf – stilisierter ASCII-Pixel-Wolf auf Canvas
 * Position hängt von wolfCol und wolfRow ab.
 */
function drawWolf() {
  const wx = getColX(state.wolfCol);
  const wy = getRowY(state.wolfRow);

  ctx.save();
  ctx.translate(wx, wy);

  const W = 38, H = 46;

  // Körper
  ctx.fillStyle = C_WOLF_BODY;
  fillRoundRect(ctx, -W / 2, -H / 2 + 10, W, H - 10, 6);

  // Schal
  ctx.fillStyle = C_WOLF_SCARF;
  ctx.fillRect(-W / 2, -H / 2 + 18, W, 8);

  // Kopf
  ctx.fillStyle = C_WOLF_BODY;
  fillRoundRect(ctx, -14, -H / 2 - 8, 28, 26, 5);

  // Ohren (Spitzen)
  ctx.fillStyle = '#777';
  ctx.beginPath();
  ctx.moveTo(-14, -H / 2 - 8);
  ctx.lineTo(-18, -H / 2 - 22);
  ctx.lineTo(-6,  -H / 2 - 8);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(6,  -H / 2 - 8);
  ctx.lineTo(18, -H / 2 - 22);
  ctx.lineTo(14, -H / 2 - 8);
  ctx.fill();

  // ── Rosa Schleife (rechtes Ohr) ──
  drawBow(ctx, 12, -H / 2 - 17);

  // Schnauze
  ctx.fillStyle = C_WOLF_SNOUT;
  ctx.beginPath();
  ctx.ellipse(0, -H / 2 + 12, 9, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Nase
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.ellipse(0, -H / 2 + 7, 4, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Augen
  ctx.fillStyle = C_WOLF_EYE;
  ctx.beginPath();
  ctx.arc(-7, -H / 2 + 3, 4, 0, Math.PI * 2);
  ctx.arc(7,  -H / 2 + 3, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(-7, -H / 2 + 3, 2, 0, Math.PI * 2);
  ctx.arc(7,  -H / 2 + 3, 2, 0, Math.PI * 2);
  ctx.fill();

  // Arme / Fangposition-Geste (Hände nach oben in oberer Zeile)
  ctx.strokeStyle = C_WOLF_BODY;
  ctx.lineWidth   = 5;
  ctx.lineCap     = 'round';

  if (state.wolfRow === 0) {
    // Arme hoch – bereit oben zu fangen
    ctx.beginPath();
    ctx.moveTo(-W / 2, -H / 2 + 26);
    ctx.lineTo(-W / 2 - 10, -H / 2 + 10);
    ctx.moveTo(W / 2, -H / 2 + 26);
    ctx.lineTo(W / 2 + 10, -H / 2 + 10);
    ctx.stroke();
  } else {
    // Arme seitlich – bereit unten zu fangen
    ctx.beginPath();
    ctx.moveTo(-W / 2, -H / 2 + 30);
    ctx.lineTo(-W / 2 - 12, -H / 2 + 36);
    ctx.moveTo(W / 2, -H / 2 + 30);
    ctx.lineTo(W / 2 + 12, -H / 2 + 36);
    ctx.stroke();
  }

  // Beine
  ctx.strokeStyle = '#666';
  ctx.lineWidth   = 7;
  ctx.beginPath();
  ctx.moveTo(-10, H / 2 - 10);
  ctx.lineTo(-10, H / 2 + 6);
  ctx.moveTo(10, H / 2 - 10);
  ctx.lineTo(10, H / 2 + 6);
  ctx.stroke();

  ctx.restore();
}

// ─────────────────────────────────────────────
// HASE
// ─────────────────────────────────────────────
function updateRabbit() {
  if (rabbit.mood === 'happy') {
    rabbit.timer--;
    if (rabbit.timer <= 0) rabbit.mood = 'hidden';
  }
  // 'dancing' läuft bis endGame() aufgerufen wird
}

function drawRabbit() {
  if (rabbit.mood === 'hidden') return;

  const mood  = rabbit.mood;
  const frame = state.frameCount;

  // Position: untere Mitte des Canvas (zwischen den beiden Ei-Spuren)
  const rx = canvas.width / 2;
  const ry = canvas.height - 6;

  ctx.save();
  ctx.translate(rx, ry);

  // ── Animationswerte ──
  let hipX   = 0, tilt = 0, bounce = 0;
  let armUpL = false, armUpR = false;
  let legKickL = false, legKickR = false;

  if (mood === 'dancing') {
    // Schneller Lambada-Beat (8 Frames je Schritt)
    const beat = Math.floor(frame / 8) % 4;
    hipX    = (beat < 2) ? -9 : 9;
    tilt    = (beat < 2) ? -0.2 : 0.2;
    bounce  = Math.abs(Math.sin(frame * 0.35)) * 5;
    armUpL  = beat === 0 || beat === 2;
    armUpR  = beat === 1 || beat === 3;
    legKickL = beat === 2;
    legKickR = beat === 0;
  } else if (mood === 'happy') {
    bounce = Math.abs(Math.sin(frame * 0.28)) * 6;
    armUpL = true;
    armUpR = true;
  }

  ctx.translate(hipX, -bounce);
  ctx.rotate(tilt);

  const W = 30, H = 52;

  // Schatten
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 4, W / 2 + 2, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── Körper ──
  ctx.fillStyle = '#e8e8e8';
  fillRoundRect(ctx, -W / 2, -H / 2 + 18, W, H - 18, 8);

  // Gestreiftes Hemd (blau/weiß)
  ctx.save();
  ctx.beginPath();
  fillRoundRect(ctx, -W / 2, -H / 2 + 18, W, H - 18, 8);
  ctx.clip();
  for (let s = 0; s < 5; s++) {
    if (s % 2 === 0) {
      ctx.fillStyle = 'rgba(30,90,210,0.85)';
      ctx.fillRect(-W / 2, -H / 2 + 18 + s * 7, W, 7);
    }
  }
  ctx.restore();

  // ── Kopf ──
  ctx.fillStyle = '#f2f2f2';
  ctx.beginPath();
  ctx.ellipse(0, -H / 2 + 10, 14, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── Ohren ──
  // Linkes Ohr
  ctx.fillStyle = '#ddd';
  ctx.save();
  ctx.translate(-7, -H / 2 - 4);
  ctx.rotate(-0.12);
  ctx.beginPath();
  ctx.ellipse(0, -14, 5, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb3c6';
  ctx.beginPath();
  ctx.ellipse(0, -14, 2.5, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Rechtes Ohr
  ctx.fillStyle = '#ddd';
  ctx.save();
  ctx.translate(7, -H / 2 - 4);
  ctx.rotate(0.12);
  ctx.beginPath();
  ctx.ellipse(0, -14, 5, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb3c6';
  ctx.beginPath();
  ctx.ellipse(0, -14, 2.5, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ── Augen ──
  if (mood === 'dancing') {
    // Lach-Augen (Bögen nach oben = zugekniffen)
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-5, -H / 2 + 8, 4, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(5,  -H / 2 + 8, 4, Math.PI, 0); ctx.stroke();
  } else {
    // Große runde Augen
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(-5, -H / 2 + 8, 3.5, 0, Math.PI * 2);
    ctx.arc( 5, -H / 2 + 8, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-4, -H / 2 + 7, 1.2, 0, Math.PI * 2);
    ctx.arc( 6, -H / 2 + 7, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── Nase ──
  ctx.fillStyle = '#ff9999';
  ctx.beginPath();
  ctx.ellipse(0, -H / 2 + 13, 3, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── Mund ──
  ctx.strokeStyle = '#555';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  if (mood === 'dancing') {
    // Weit offener Lachmund
    ctx.fillStyle = '#993311';
    ctx.beginPath();
    ctx.ellipse(0, -H / 2 + 17, 5, 4, 0, 0, Math.PI);
    ctx.fill();
    // Zähne
    ctx.fillStyle = '#fff';
    ctx.fillRect(-4, -H / 2 + 14, 3, 3);
    ctx.fillRect(1,  -H / 2 + 14, 3, 3);
  } else {
    // Breites Grinsen
    ctx.beginPath();
    ctx.arc(0, -H / 2 + 14, 5, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }

  // ── Arme ──
  ctx.strokeStyle = '#ddd';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  // Links
  ctx.beginPath();
  ctx.moveTo(-W / 2, -H / 2 + 28);
  if (armUpL) ctx.lineTo(-W / 2 - 11, -H / 2 + 14);
  else        ctx.lineTo(-W / 2 - 9,  -H / 2 + 38);
  ctx.stroke();
  // Rechts
  ctx.beginPath();
  ctx.moveTo(W / 2, -H / 2 + 28);
  if (armUpR) ctx.lineTo(W / 2 + 11, -H / 2 + 14);
  else        ctx.lineTo(W / 2 + 9,  -H / 2 + 38);
  ctx.stroke();

  // ── Beine (Lambada-Kicks) ──
  ctx.strokeStyle = '#ccc';
  ctx.lineWidth = 6;
  // Links
  ctx.beginPath();
  ctx.moveTo(-8, H / 2 - 14);
  if (legKickL) ctx.lineTo(-18, H / 2 - 2);
  else          ctx.lineTo(-9,  H / 2 + 4);
  ctx.stroke();
  // Rechts
  ctx.beginPath();
  ctx.moveTo(8, H / 2 - 14);
  if (legKickR) ctx.lineTo(18, H / 2 - 2);
  else          ctx.lineTo(9,  H / 2 + 4);
  ctx.stroke();

  // ── Sprechblase / Text ──
  if (mood === 'happy') {
    const texts = ['ХА!', 'НЕТ!', '😄'];
    const t = Math.floor(frame / 20) % texts.length;
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#ffff55';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#000';
    ctx.shadowBlur  = 4;
    ctx.fillText(texts[t], 0, -H / 2 - 28);
    ctx.shadowBlur = 0;
  } else if (mood === 'dancing') {
    // Tanztext
    const texts = ['¡LAMBADA!', 'ХА-ХА-ХА!', '¡OLÉ!'];
    const t = Math.floor(frame / 36) % texts.length;
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#ff69b4';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#000';
    ctx.shadowBlur  = 5;
    ctx.fillText(texts[t], 0, -H / 2 - 44);
    ctx.shadowBlur = 0;
    // Schwebende Musiknoten
    ctx.font = '15px serif';
    ctx.fillStyle = '#ffdd55';
    ctx.fillText('♪', -28 + Math.sin(frame * 0.12) * 5, -H / 2 - 32 + Math.cos(frame * 0.08) * 3);
    ctx.fillText('♫',  28 + Math.cos(frame * 0.1)  * 5, -H / 2 - 26 + Math.sin(frame * 0.09) * 3);
  }

  ctx.restore();
}

// ─────────────────────────────────────────────
// GAME LOOP
// ─────────────────────────────────────────────
function gameLoop() {
  if (paused) {
    animId = requestAnimationFrame(gameLoop);
    return;
  }

  state.frameCount++;

  if (!gameEnding) {
    // Spawn
    state.spawnTimer++;
    if (state.spawnTimer >= spawnInterval()) {
      state.spawnTimer = 0;
      spawnEgg();
    }
    updateEggs();
    updateParticles();
  }

  updateRabbit();

  // Zeichnen
  drawBackground();
  drawParticles();
  drawEggs();
  drawWolf();
  drawRabbit();   // Hase liegt immer obendrauf

  animId = requestAnimationFrame(gameLoop);
}

// ─────────────────────────────────────────────
// STEUERUNG
// ─────────────────────────────────────────────
document.addEventListener('keydown', e => {
  // Steuerung nur aktiv wenn Spiel läuft
  if (!screenGame.classList.contains('active')) return;

  switch (e.key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
      e.preventDefault();
      state.wolfCol = Math.max(0, state.wolfCol - 1);
      break;
    case 'ArrowRight':
    case 'd':
    case 'D':
      e.preventDefault();
      state.wolfCol = Math.min(COLS - 1, state.wolfCol + 1);
      break;
    case 'ArrowUp':
    case 'w':
    case 'W':
      e.preventDefault();
      state.wolfRow = 0;
      break;
    case 'ArrowDown':
    case 's':
    case 'S':
      e.preventDefault();
      state.wolfRow = 1;
      break;
    case 'p':
    case 'P':
      togglePause();
      break;
  }
});

function togglePause() {
  paused = !paused;
  pauseBanner.classList.toggle('hidden', !paused);
}

// ─────────────────────────────────────────────
// BILDSCHIRM-WECHSEL
// ─────────────────────────────────────────────
function showScreen(screen) {
  [screenStart, screenGame, screenGameover].forEach(s => s.classList.remove('active'));
  screen.classList.add('active');
}

function startGame() {
  ensureAudio();
  resetGame();
  paused = false;
  pauseBanner.classList.add('hidden');

  showScreen(screenGame);

  // Canvas-Größe setzen (nach Einblenden)
  requestAnimationFrame(() => {
    resizeCanvas();
    updateHUD();
    if (animId) cancelAnimationFrame(animId);
    gameLoop();
  });
}

function endGame() {
  if (animId) cancelAnimationFrame(animId);
  soundGameOver();

  const hs   = loadHighscore();
  const isHs = state.score > hs;
  if (isHs) saveHighscore(state.score);

  finalScoreEl.textContent = state.score;
  newHsMsg.classList.toggle('hidden', !isHs);

  showScreen(screenGameover);
}

function goToMenu() {
  if (animId) cancelAnimationFrame(animId);
  const hs = loadHighscore();
  hiscoreDisplay.textContent = hs > 0 ? `Highscore: ${hs}` : '';
  showScreen(screenStart);
}

// ─────────────────────────────────────────────
// PASSWORT-SCHUTZ
// ─────────────────────────────────────────────
const pwGate  = document.getElementById('pw-gate');
const tvBody  = document.getElementById('tv-body');
const pwInput = document.getElementById('pw-input');
const pwBtn   = document.getElementById('pw-btn');
const pwError = document.getElementById('pw-error');

function unlockApp() {
  sessionStorage.setItem('ef_auth', '1');
  pwGate.style.display = 'none';
  tvBody.style.display = '';
  const hs = loadHighscore();
  hiscoreDisplay.textContent = hs > 0 ? `Highscore: ${hs}` : '';
}

function checkPassword() {
  if (pwInput.value.trim() === 'Davi0601') {
    unlockApp();
  } else {
    pwError.classList.remove('hidden');
    pwError.style.animation = 'none';
    void pwError.offsetWidth;
    pwError.style.animation = '';
    pwInput.value = '';
    pwInput.focus();
  }
}

pwBtn.addEventListener('click', checkPassword);
pwInput.addEventListener('keydown', e => { if (e.key === 'Enter') checkPassword(); });

// ─────────────────────────────────────────────
// EVENT LISTENER
// ─────────────────────────────────────────────
btnStart.addEventListener('click', startGame);
btnRestart.addEventListener('click', startGame);
btnMenu.addEventListener('click', goToMenu);
document.getElementById('btn-to-menu').addEventListener('click', goToMenu);

// ─────────────────────────────────────────────
// TOUCH D-PAD
// ─────────────────────────────────────────────
const dpadMap = {
  'dpad-left':  () => { state.wolfCol = Math.max(0, state.wolfCol - 1); },
  'dpad-right': () => { state.wolfCol = Math.min(COLS - 1, state.wolfCol + 1); },
  'dpad-up':    () => { state.wolfRow = 0; },
  'dpad-down':  () => { state.wolfRow = 1; },
};

Object.entries(dpadMap).forEach(([id, action]) => {
  const btn = document.getElementById(id);
  if (!btn) return;

  function trigger(e) {
    e.preventDefault();
    if (!screenGame.classList.contains('active')) return;
    action();
    btn.classList.add('pressed');
    setTimeout(() => btn.classList.remove('pressed'), 120);
  }

  btn.addEventListener('touchstart', trigger, { passive: false });
  btn.addEventListener('mousedown',  trigger);
});

// Schwierigkeitsgrad-Buttons
diffBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    currentDiff = btn.dataset.diff;
    diffBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

// Canvas-Größe bei Fensteränderung anpassen
window.addEventListener('resize', () => {
  if (screenGame.classList.contains('active')) resizeCanvas();
});

// ─────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────
(function init() {
  if (sessionStorage.getItem('ef_auth') === '1') {
    // Session noch gültig → direkt freischalten
    unlockApp();
  } else {
    // Passwort-Gate anzeigen, TV versteckt lassen
    setTimeout(() => pwInput.focus(), 100);
  }
})();
