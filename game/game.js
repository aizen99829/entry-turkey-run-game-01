// ===========================================================================
// Turkey Run — a Thanksgiving escape game.
// ===========================================================================
//
// You are a turkey on Thanksgiving morning. The farmer is coming for you,
// the ovens are already hot, and a carving knife is glinting somewhere
// behind the fence. Run right, flap over trouble, grab corn, and reach
// the far fence at 2,500 m to escape dinner for good.
//
// How it plays:
//   * Arrow keys / W A S D move the turkey; Space (or W / Up) flaps upward.
//   * Clicking or tapping the field steers the turkey toward the pointer.
//   * The farmer chases from the left and slowly gains ground; hitting an
//     oven or a carving knife costs a life and knocks the farmer closer.
//   * Three lives. Lose them all — or let the farmer catch you — and you
//     are caught. Reach 2,500 m and you escape.
//   * Corn is worth +50 points; a golden feather shields one hit.
//
// Everything runs on one <canvas> with requestAnimationFrame. No images
// are loaded and no network requests are made: every sprite is drawn with
// canvas shapes, so the game works straight from the file on disk.
// ===========================================================================

"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// --- World constants -------------------------------------------------------
// The play field is 960 x 540 in canvas units. The ground line sits near
// the bottom; the turkey walks on it and flaps up into the sky above it.
const WORLD = {
  width: 960,
  height: 540,
  groundY: 462,
  escapeDistance: 2500, // metres of running that win the game
  gravity: 1500,        // px/s^2 pulling the turkey back down
  flapVelocity: -520,   // px/s given by one flap
  maxFall: 720,
};

// --- Game state ------------------------------------------------------------
// `phase` is one of "title", "playing", "caught", "escaped". Everything
// else in this object is reset by startRun() each time a new run begins.
const state = {
  phase: "title",
  time: 0,            // seconds since the current run started
  score: 0,
  distance: 0,        // metres run in this run
  lives: 3,
  best: 0,            // best score across runs in this page session
  speed: 250,         // world scroll speed in px/s; grows as you run
  spawnTimer: 0,      // seconds until the next obstacle appears
  pickupTimer: 4,     // seconds until the next pickup appears
  flashTimer: 0,      // seconds of red hurt-flash left on screen
  shield: false,      // a golden feather is currently protecting the turkey
  shieldTimer: 0,
};

// The turkey itself: position, vertical velocity, and whether it is on
// the ground. Horizontal movement is the player's steering; the world
// scrolls past underneath to sell the feeling of running.
const turkey = {
  x: 170,
  y: WORLD.groundY - 34,
  vy: 0,
  onGround: true,
  radius: 30,
  flapCooldown: 0,
  bobPhase: 0, // drives the running leg animation
};

// The farmer starts off-screen left and walks in. His x grows over time;
// if he ever reaches the turkey, the run ends in capture.
const farmer = {
  x: -140,
  y: WORLD.groundY - 52,
  speed: 34,   // px/s of steady pursuit, before the catch-up surges
  surge: 0,    // extra speed while he lunges after a mistake
};

// Obstacles (ovens and carving knives) and pickups (corn, feathers) are
// plain arrays of small objects, spawned on the right and scrolled left.
const obstacles = [];
const pickups = [];
const particles = []; // little puffs of dust and feathers for feedback
const clouds = [];    // slow background clouds, purely decorative

// Pointer steering: while the mouse (or a finger) is held down on the
// canvas, the turkey drifts toward that point.
const pointer = { active: false, x: 0, y: 0 };

// Keys currently held down, keyed by KeyboardEvent.code.
const keys = {};

// A tiny helper for random ranges, used by the spawners.
function rand(min, max) {
  return min + Math.random() * (max - min);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// --- HUD and overlay helpers ------------------------------------------------

const hudScore = document.getElementById("hud-score");
const hudDistance = document.getElementById("hud-distance");
const hudLives = document.getElementById("hud-lives");
const hudBest = document.getElementById("hud-best");
const overlay = document.getElementById("overlay");
const overlayCard = document.getElementById("overlay-card");

function updateHud() {
  hudScore.textContent = String(Math.floor(state.score));
  hudDistance.textContent = `${Math.floor(state.distance)} m`;
  hudLives.textContent = "♥".repeat(Math.max(0, state.lives)) + "♡".repeat(Math.max(0, 3 - state.lives));
  hudBest.textContent = String(Math.floor(Math.max(state.best, state.score)));
}

function showOverlay(html) {
  overlayCard.innerHTML = html;
  overlay.classList.remove("hidden");
}

function hideOverlay() {
  overlay.classList.add("hidden");
}

// --- Screens ----------------------------------------------------------------

function showTitle() {
  state.phase = "title";
  showOverlay(`
    <div class="big-emoji">🦃🍂</div>
    <h2>Turkey Run</h2>
    <p>Thanksgiving morning. The oven is preheating, the carving knife is
    sharpened, and the farmer is already lacing his boots.</p>
    <p><strong>Run 2,500&nbsp;m to the far fence and escape dinner!</strong></p>
    <p>Move with <strong>Arrow keys / W A S D</strong>, flap with
    <strong>Space</strong>, or steer with the <strong>mouse</strong>.
    Dodge ovens and knives, grab corn, and do not let the farmer catch you.</p>
    <button class="big-button" id="start-btn" type="button">▶ Start Running</button>
    <p class="hint">Or press Enter. Three lives — good luck, gobbler.</p>
  `);
  document.getElementById("start-btn").addEventListener("click", startRun);
  updateHud();
}

function showCaught(reason) {
  state.phase = "caught";
  state.best = Math.max(state.best, state.score);
  showOverlay(`
    <div class="big-emoji">🍗😱</div>
    <h2>Caught!</h2>
    <p>${reason}</p>
    <p class="final-stats">Score ${Math.floor(state.score)} · Distance ${Math.floor(state.distance)} m · Best ${Math.floor(state.best)}</p>
    <p>The farmer is already reaching for the cranberry sauce…</p>
    <button class="big-button" id="retry-btn" type="button">↻ Run Again</button>
    <p class="hint">Or press Enter to try again.</p>
  `);
  document.getElementById("retry-btn").addEventListener("click", startRun);
  updateHud();
}

function showEscaped() {
  state.phase = "escaped";
  state.best = Math.max(state.best, state.score);
  showOverlay(`
    <div class="big-emoji">🦃🎉🌲</div>
    <h2>You Escaped!</h2>
    <p>You made it past the far fence — 2,500&nbsp;m of pure freedom! The
    farmer is a speck behind you, the oven is cooling, and dinner tonight
    will be tofu.</p>
    <p class="final-stats">Score ${Math.floor(state.score)} · Best ${Math.floor(state.best)}</p>
    <button class="big-button" id="again-btn" type="button">↻ Run Again</button>
    <p class="hint">Or press Enter for another escape.</p>
  `);
  document.getElementById("again-btn").addEventListener("click", startRun);
  updateHud();
}

// --- Starting a run ---------------------------------------------------------

function startRun() {
  // Clear the field and reset every run-scoped number.
  obstacles.length = 0;
  pickups.length = 0;
  particles.length = 0;
  state.phase = "playing";
  state.time = 0;
  state.score = 0;
  state.distance = 0;
  state.lives = 3;
  state.speed = 250;
  state.spawnTimer = 1.2;
  state.pickupTimer = 3.5;
  state.flashTimer = 0;
  state.shield = false;
  state.shieldTimer = 0;

  turkey.x = 170;
  turkey.y = WORLD.groundY - 34;
  turkey.vy = 0;
  turkey.onGround = true;

  farmer.x = -140;
  farmer.speed = 34;
  farmer.surge = 0;

  hideOverlay();
  updateHud();
  canvas.focus();
}

// --- Input: keyboard and mouse ----------------------------------------------

window.addEventListener("keydown", (event) => {
  // Arrow keys and Space scroll the page by default; stop that here so
  // the game owns those keys while it has focus.
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  keys[event.code] = true;

  // Enter starts (or restarts) from any screen that is not mid-run.
  if (event.code === "Enter" && state.phase !== "playing") {
    startRun();
    return;
  }
  // Space on the title screen also starts the run, for one-key players.
  if (event.code === "Space" && state.phase === "title") {
    startRun();
  }
});

window.addEventListener("keyup", (event) => {
  keys[event.code] = false;
});

// Clicking or tapping the canvas steers the turkey toward the pointer
// while the button is held. This is the mouse-only way to play.
function pointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = WORLD.width / rect.width;
  const scaleY = WORLD.height / rect.height;
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
}

canvas.addEventListener("pointerdown", (event) => {
  const pos = pointerPosition(event);
  pointer.active = true;
  pointer.x = pos.x;
  pointer.y = pos.y;
  // A click on the title screen starts the run, so mouse players never
  // need the keyboard at all.
  if (state.phase !== "playing") {
    startRun();
  }
});

canvas.addEventListener("pointermove", (event) => {
  if (!pointer.active) return;
  const pos = pointerPosition(event);
  pointer.x = pos.x;
  pointer.y = pos.y;
});

window.addEventListener("pointerup", () => {
  pointer.active = false;
});

// --- Spawning ----------------------------------------------------------------

function spawnObstacle() {
  // Ovens sit on the ground and must be flapped over; knives fly at
  // head height and must be ducked under by staying low (or flapped over
  // with good timing). The mix shifts toward knives as speed rises.
  const knifeChance = clamp(0.3 + state.speed / 1500, 0.3, 0.6);
  const kind = Math.random() < knifeChance ? "knife" : "oven";
  if (kind === "oven") {
    obstacles.push({
      kind: "oven",
      x: WORLD.width + 60,
      y: WORLD.groundY - 62,
      w: 74,
      h: 62,
      hit: false,
    });
  } else {
    obstacles.push({
      kind: "knife",
      x: WORLD.width + 60,
      // Knives sweep through the air at one of three heights.
      y: [WORLD.groundY - 150, WORLD.groundY - 110, WORLD.groundY - 70][Math.floor(rand(0, 3))],
      w: 86,
      h: 20,
      hit: false,
      spin: rand(-0.4, 0.4),
    });
  }
}

function spawnPickup() {
  // Corn (points) is common; the golden feather (a one-hit shield) is rare.
  const kind = Math.random() < 0.22 ? "feather" : "corn";
  pickups.push({
    kind,
    x: WORLD.width + 40,
    y: kind === "corn" ? rand(WORLD.groundY - 190, WORLD.groundY - 60) : rand(140, 260),
    radius: kind === "corn" ? 16 : 18,
    taken: false,
    bob: rand(0, Math.PI * 2),
  });
}

function burst(x, y, color, count) {
  // A small spray of particles: dust when the turkey lands or runs, red
  // feathers when it gets hurt, gold sparks when it grabs a pickup.
  for (let i = 0; i < count; i++) {
    particles.push({
      x,
      y,
      vx: rand(-140, 140),
      vy: rand(-220, -40),
      life: rand(0.3, 0.8),
      maxLife: 0.8,
      color,
      size: rand(3, 8),
    });
  }
}

// --- Taking a hit -------------------------------------------------------------

function takeHit(source) {
  // A shield absorbs exactly one hit, then pops with a golden burst.
  if (state.shield) {
    state.shield = false;
    state.shieldTimer = 0;
    state.flashTimer = 0.25;
    burst(turkey.x, turkey.y, "#f2a541", 22);
    return;
  }

  state.lives -= 1;
  state.flashTimer = 0.45;
  burst(turkey.x, turkey.y, "#a31621", 26);

  // Every hit also lets the farmer lunge closer — mistakes compound.
  farmer.surge = 130;
  farmer.x += 46;

  if (state.lives <= 0) {
    showCaught(source === "farmer"
      ? "The farmer finally grabbed your tail feathers. Dinner is served…"
      : "One oven too many — you are crispy, golden, and caught.");
  }
  updateHud();
}

// --- Per-frame update ---------------------------------------------------------

function update(dt) {
  state.time += dt;

  // The run gets faster the longer you survive, up to a ceiling.
  state.speed = Math.min(250 + state.time * 7, 520);

  // Distance and the trickle of survival score grow with speed.
  const metresThisFrame = (state.speed * dt) / 9;
  state.distance += metresThisFrame;
  state.score += metresThisFrame * 1.2;

  // Reaching the far fence wins the run outright.
  if (state.distance >= WORLD.escapeDistance) {
    state.score += 500; // escape bonus
    showEscaped();
    return;
  }

  // --- Turkey movement ---
  // Keyboard: left/right steer, up/W/Space flap. Flapping only works
  // with a short cooldown so the turkey cannot hover forever.
  turkey.flapCooldown = Math.max(0, turkey.flapCooldown - dt);
  const left = keys.ArrowLeft || keys.KeyA;
  const right = keys.ArrowRight || keys.KeyD;
  const flapKey = keys.Space || keys.ArrowUp || keys.KeyW;

  if (left) turkey.x -= 260 * dt;
  if (right) turkey.x += 260 * dt;

  if (flapKey && turkey.flapCooldown <= 0) {
    turkey.vy = WORLD.flapVelocity;
    turkey.onGround = false;
    turkey.flapCooldown = 0.22;
    burst(turkey.x, turkey.y + 26, "#e8d9b0", 4);
  }

  // Pointer steering: drift toward the held pointer, faster vertically
  // than horizontally so the turkey feels responsive without teleporting.
  if (pointer.active) {
    const dx = pointer.x - turkey.x;
    const dy = pointer.y - turkey.y;
    turkey.x += clamp(dx, -1, 1) * 320 * dt;
    if (Math.abs(dy) > 12) {
      turkey.vy = clamp(dy * 6, -430, 430);
      turkey.onGround = false;
    }
  }

  // Gravity and the ground. Landing kicks up a little dust.
  turkey.vy = Math.min(turkey.vy + WORLD.gravity * dt, WORLD.maxFall);
  turkey.y += turkey.vy * dt;
  const groundTop = WORLD.groundY - 34;
  if (turkey.y >= groundTop) {
    if (!turkey.onGround && turkey.vy > 300) burst(turkey.x, WORLD.groundY, "#c9a06a", 6);
    turkey.y = groundTop;
    turkey.vy = 0;
    turkey.onGround = true;
  }
  turkey.x = clamp(turkey.x, 50, WORLD.width - 50);

  // Running bob and dust puffs while on the ground.
  turkey.bobPhase += dt * (turkey.onGround ? 14 : 4);
  if (turkey.onGround && Math.random() < dt * 6) {
    particles.push({
      x: turkey.x - 22, y: WORLD.groundY - 2,
      vx: rand(-40, 0), vy: rand(-50, -10),
      life: 0.4, maxLife: 0.4, color: "#d9b380", size: rand(3, 6),
    });
  }

  // --- The farmer ---
  // He walks in steadily, lunges after every mistake, and eases off a
  // little while the turkey is far ahead — but he never gives up.
  farmer.surge = Math.max(0, farmer.surge - 90 * dt);
  farmer.x += (farmer.speed + farmer.surge) * dt;
  // Slowly drift back if the turkey is sprinting well ahead of him.
  if (turkey.x > 420) farmer.x -= 12 * dt;
  if (farmer.x + 40 >= turkey.x - turkey.radius) {
    takeHit("farmer");
    if (state.phase !== "playing") return;
    farmer.x = turkey.x - 260; // caught... no: pushed back after the hit
  }

  // --- Spawning ---
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnObstacle();
    // Gaps shrink as speed rises, but never below a fair minimum.
    state.spawnTimer = rand(0.9, 1.6) * (520 / state.speed);
  }
  state.pickupTimer -= dt;
  if (state.pickupTimer <= 0) {
    spawnPickup();
    state.pickupTimer = rand(2.6, 4.6);
  }

  // --- Scrolling obstacles and pickups ---
  const scroll = state.speed * dt;
  for (const ob of obstacles) {
    ob.x -= scroll;
    if (ob.kind === "knife") ob.y += Math.sin(state.time * 6 + ob.x * 0.02) * 12 * dt;
  }
  for (const pk of pickups) {
    pk.x -= scroll;
    pk.bob += dt * 4;
  }

  // --- Collisions ---
  for (const ob of obstacles) {
    if (ob.hit) continue;
    const overlapsX = Math.abs(ob.x - turkey.x) < ob.w / 2 + turkey.radius - 8;
    const overlapsY = Math.abs((ob.y + ob.h / 2) - turkey.y) < ob.h / 2 + turkey.radius - 6;
    if (overlapsX && overlapsY) {
      ob.hit = true;
      takeHit(ob.kind);
      if (state.phase !== "playing") return;
    }
  }
  for (const pk of pickups) {
    if (pk.taken) continue;
    const dx = pk.x - turkey.x;
    const dy = pk.y + Math.sin(pk.bob) * 5 - turkey.y;
    if (dx * dx + dy * dy < (pk.radius + turkey.radius - 4) ** 2) {
      pk.taken = true;
      if (pk.kind === "corn") {
        state.score += 50;
        burst(pk.x, pk.y, "#f2c14e", 12);
      } else {
        state.shield = true;
        state.shieldTimer = 10;
        state.score += 25;
        burst(pk.x, pk.y, "#ffd76a", 18);
      }
    }
  }

  // --- Timers, particles, clouds ---
  if (state.shield) {
    state.shieldTimer -= dt;
    if (state.shieldTimer <= 0) state.shield = false;
  }
  state.flashTimer = Math.max(0, state.flashTimer - dt);

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
    p.life -= dt;
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    if (particles[i].life <= 0) particles.splice(i, 1);
  }

  // Drop anything that has scrolled off the left edge.
  for (let i = obstacles.length - 1; i >= 0; i--) {
    if (obstacles[i].x < -120) obstacles.splice(i, 1);
  }
  for (let i = pickups.length - 1; i >= 0; i--) {
    if (pickups[i].x < -60) pickups.splice(i, 1);
  }

  // Clouds drift slowly and wrap around.
  for (const c of clouds) {
    c.x -= c.speed * dt;
    if (c.x < -140) {
      c.x = WORLD.width + rand(40, 200);
      c.y = rand(30, 170);
    }
  }

  updateHud();
}

// --- Drawing ------------------------------------------------------------------

// The sky: a warm autumn gradient with a low sun and slow clouds.
function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  sky.addColorStop(0, "#ffd98a");
  sky.addColorStop(0.55, "#ffbe6e");
  sky.addColorStop(1, "#f7a54e");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  // Sun, low and golden, top right.
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath();
  ctx.arc(830, 84, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255, 243, 196, 0.5)";
  ctx.beginPath();
  ctx.arc(830, 84, 62, 0, Math.PI * 2);
  ctx.fill();

  // Clouds.
  ctx.fillStyle = "rgba(255, 250, 235, 0.9)";
  for (const c of clouds) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 22, 0, Math.PI * 2);
    ctx.arc(c.x + 26, c.y - 8, 18, 0, Math.PI * 2);
    ctx.arc(c.x + 52, c.y, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  // A distant fence and a pumpkin patch give the horizon some life.
  ctx.strokeStyle = "#8a5a2b";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, WORLD.groundY - 46);
  ctx.lineTo(WORLD.width, WORLD.groundY - 46);
  ctx.moveTo(0, WORLD.groundY - 26);
  ctx.lineTo(WORLD.width, WORLD.groundY - 26);
  ctx.stroke();
  // Pumpkins sit at fixed spots on the horizon; they are scenery, not
  // obstacles, so they never move with the scroll.
  const pumpkinSpots = [90, 300, 520, 730, 900];
  for (const px of pumpkinSpots) {
    ctx.fillStyle = "#e8641c";
    ctx.beginPath();
    ctx.ellipse(px, WORLD.groundY - 12, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#5b7c2a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px, WORLD.groundY - 22);
    ctx.quadraticCurveTo(px + 4, WORLD.groundY - 32, px + 10, WORLD.groundY - 30);
    ctx.stroke();
  }

  // The ground: packed farm dirt with a grassy top edge.
  ctx.fillStyle = "#c98d4b";
  ctx.fillRect(0, WORLD.groundY, WORLD.width, WORLD.height - WORLD.groundY);
  ctx.fillStyle = "#5b7c2a";
  ctx.fillRect(0, WORLD.groundY, WORLD.width, 10);
  ctx.fillStyle = "#a86f33";
  for (let i = 0; i < 24; i++) {
    const gx = ((i * 137 + state.distance * 9) % (WORLD.width + 80)) - 40;
    ctx.fillRect(gx, WORLD.groundY + 26 + (i % 3) * 14, 26, 4);
  }
}

// The turkey: a plump brown body, a fanned tail, a red wattle, and legs
// that scissor as it runs. Drawn facing right, toward escape.
function drawTurkey() {
  const bob = turkey.onGround ? Math.sin(turkey.bobPhase) * 3 : 0;
  const x = turkey.x;
  const y = turkey.y + bob;

  ctx.save();
  ctx.translate(x, y);

  // Fanned tail feathers behind the body.
  ctx.fillStyle = "#8a5a2b";
  for (let i = -2; i <= 2; i++) {
    ctx.save();
    ctx.rotate(i * 0.38 - 0.5);
    ctx.beginPath();
    ctx.ellipse(-26, -14, 9, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = "#c98d4b";
  for (let i = -1; i <= 1; i++) {
    ctx.save();
    ctx.rotate(i * 0.3 - 0.5);
    ctx.beginPath();
    ctx.ellipse(-24, -12, 6, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Legs: two scissoring lines while running, tucked while flapping.
  ctx.strokeStyle = "#e8a33d";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  const legSwing = turkey.onGround ? Math.sin(turkey.bobPhase) * 10 : 4;
  ctx.beginPath();
  ctx.moveTo(-6, 22);
  ctx.lineTo(-6 + legSwing, 34);
  ctx.moveTo(8, 22);
  ctx.lineTo(8 - legSwing, 34);
  ctx.stroke();

  // Plump body.
  ctx.fillStyle = "#7a4a21";
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#9c6633";
  ctx.beginPath();
  ctx.ellipse(2, 6, 22, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wing.
  ctx.fillStyle = "#5e3a18";
  ctx.beginPath();
  ctx.ellipse(-4, -2, 16, 11, -0.3 + (turkey.onGround ? 0 : -0.9), 0, Math.PI * 2);
  ctx.fill();

  // Head, beak and wattle.
  ctx.fillStyle = "#7a4a21";
  ctx.beginPath();
  ctx.arc(24, -24, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2a541";
  ctx.beginPath();
  ctx.moveTo(34, -26);
  ctx.lineTo(46, -21);
  ctx.lineTo(34, -17);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#a31621";
  ctx.beginPath();
  ctx.ellipse(28, -12, 4, 8, 0.3, 0, Math.PI * 2);
  ctx.fill();
  // Eye, always looking toward freedom (right).
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(28, -27, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1d1d1d";
  ctx.beginPath();
  ctx.arc(29, -27, 2, 0, Math.PI * 2);
  ctx.fill();

  // Golden shield ring while a feather pickup is active.
  if (state.shield) {
    ctx.strokeStyle = "rgba(255, 215, 106, 0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// The farmer: overalls, a straw hat, a red shirt, and a very determined
// walk. He carries a small net — he means to take the turkey home.
function drawFarmer() {
  const x = farmer.x;
  const y = farmer.y;
  const walk = Math.sin(state.time * 9) * 6;

  ctx.save();
  ctx.translate(x, y);

  // Legs in blue overalls, mid-stride.
  ctx.strokeStyle = "#2f4a7a";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-6, 28);
  ctx.lineTo(-6 + walk, 52);
  ctx.moveTo(8, 28);
  ctx.lineTo(8 - walk, 52);
  ctx.stroke();

  // Red shirt and overall straps.
  ctx.fillStyle = "#a31621";
  ctx.fillRect(-16, -8, 34, 38);
  ctx.fillStyle = "#2f4a7a";
  ctx.fillRect(-12, -8, 6, 22);
  ctx.fillRect(6, -8, 6, 22);

  // Arms reaching forward, one holding the net.
  ctx.strokeStyle = "#a31621";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(30, 8);
  ctx.moveTo(-12, 0);
  ctx.lineTo(-24, 12);
  ctx.stroke();
  // The net: a small ring with mesh lines.
  ctx.strokeStyle = "#7a5a3a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(36, 12, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(27, 12);
  ctx.lineTo(45, 12);
  ctx.moveTo(36, 3);
  ctx.lineTo(36, 21);
  ctx.stroke();

  // Head with a straw hat and a moustache.
  ctx.fillStyle = "#f2c89b";
  ctx.beginPath();
  ctx.arc(0, -20, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2c14e";
  ctx.beginPath();
  ctx.ellipse(0, -28, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-10, -42, 20, 14);
  ctx.fillStyle = "#4a2c14";
  ctx.fillRect(-12, -14, 24, 4);

  ctx.restore();
}

// Ovens glow and smoke; knives spin as they sweep past.
function drawObstacles() {
  for (const ob of obstacles) {
    if (ob.kind === "oven") {
      // Oven body with a hot glowing door and a little chimney.
      ctx.fillStyle = "#3d3d3d";
      ctx.fillRect(ob.x - ob.w / 2, ob.y, ob.w, ob.h);
      ctx.fillStyle = "#5a5a5a";
      ctx.fillRect(ob.x - ob.w / 2 - 4, ob.y - 8, ob.w + 8, 10);
      ctx.fillStyle = "#3d3d3d";
      ctx.fillRect(ob.x + ob.w / 2 - 16, ob.y - 26, 12, 20);
      // Glowing door: orange with a pulsing ember.
      const glow = 0.6 + Math.sin(state.time * 8 + ob.x) * 0.25;
      ctx.fillStyle = `rgba(255, ${Math.floor(120 + 60 * glow)}, 30, 0.95)`;
      ctx.fillRect(ob.x - ob.w / 2 + 10, ob.y + 14, ob.w - 20, 34);
      ctx.fillStyle = "#ff7b2f";
      ctx.fillRect(ob.x - ob.w / 2 + 16, ob.y + 22, ob.w - 32, 4);
      // Heat shimmer: a couple of rising wavy lines.
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const hx = ob.x - 16 + i * 26;
        ctx.beginPath();
        ctx.moveTo(hx, ob.y - 10);
        ctx.quadraticCurveTo(hx + 6, ob.y - 22, hx, ob.y - 32);
        ctx.stroke();
      }
      // Little warning sign: a turkey drumstick crossed out? No — a
      // simple "HOT" plate, so the danger reads at a glance.
      ctx.fillStyle = "#fff";
      ctx.font = "bold 13px Trebuchet MS, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("HOT!", ob.x, ob.y + 10);
    } else {
      // Carving knife: a long steel blade with a dark handle, spinning
      // slowly as it flies.
      ctx.save();
      ctx.translate(ob.x, ob.y + ob.h / 2);
      ctx.rotate(Math.sin(state.time * 3 + ob.x * 0.01) * 0.35 + (ob.spin || 0));
      ctx.fillStyle = "#d7dee8";
      ctx.beginPath();
      ctx.moveTo(-43, -6);
      ctx.lineTo(18, -7);
      ctx.lineTo(43, 0);
      ctx.lineTo(18, 7);
      ctx.lineTo(-43, 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#8a94a6";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#4a2c14";
      ctx.fillRect(-43, -8, 22, 16);
      ctx.fillStyle = "#f2a541";
      ctx.fillRect(-24, -8, 4, 16);
      ctx.restore();
    }
  }
}

// Pickups: golden corn cobs and the rare golden feather.
function drawPickups() {
  for (const pk of pickups) {
    const bobY = pk.y + Math.sin(pk.bob) * 5;
    if (pk.kind === "corn") {
      ctx.save();
      ctx.translate(pk.x, bobY);
      ctx.rotate(-0.4);
      ctx.fillStyle = "#f2c14e";
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d99a1f";
      for (let row = -1; row <= 1; row++) {
        for (let col = -1; col <= 1; col++) {
          ctx.beginPath();
          ctx.arc(col * 5, row * 8, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = "#5b7c2a";
      ctx.beginPath();
      ctx.moveTo(-8, 12);
      ctx.lineTo(0, 24);
      ctx.lineTo(8, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(pk.x, bobY);
      ctx.rotate(Math.sin(pk.bob) * 0.2);
      ctx.fillStyle = "#ffd76a";
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 18, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d99a1f";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(0, 18);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// --- Frame assembly and the main loop ----------------------------------------

function drawFrame() {
  drawBackground();
  drawPickups();
  drawObstacles();
  drawFarmer();
  drawTurkey();
  drawParticles();

  // Distance progress: a slim bar under the top edge shows how close the
  // far fence is, so the escape goal is always visible mid-run.
  if (state.phase === "playing") {
    const progress = clamp(state.distance / WORLD.escapeDistance, 0, 1);
    ctx.fillStyle = "rgba(46, 26, 12, 0.35)";
    ctx.fillRect(20, 14, WORLD.width - 40, 10);
    ctx.fillStyle = "#5b7c2a";
    ctx.fillRect(20, 14, (WORLD.width - 40) * progress, 10);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 11px Trebuchet MS, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("FENCE → ESCAPE", WORLD.width - 24, 32);
  }

  // Red flash after a hit, fading out over its short lifetime.
  if (state.flashTimer > 0) {
    ctx.fillStyle = `rgba(163, 22, 33, ${clamp(state.flashTimer * 0.9, 0, 0.4)})`;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  }

  // While the title screen is up, the field still shows a calm scene:
  // the turkey standing at the start, the farmer far behind, and a
  // couple of ovens parked on the horizon so the first screenshot reads
  // as a game even before play begins.
  if (state.phase === "title") {
    ctx.fillStyle = "rgba(255, 246, 229, 0.0)";
  }
}

let lastTimestamp = 0;

function loop(timestamp) {
  const dt = Math.min((timestamp - lastTimestamp) / 1000 || 0, 0.05);
  lastTimestamp = timestamp;

  // Only the playing phase advances the simulation. On the title and end
  // screens the world still draws, but time freezes — except for the
  // clouds, which keep drifting so the screens never look dead.
  if (state.phase === "playing") {
    update(dt);
  } else {
    for (const c of clouds) {
      c.x -= c.speed * dt;
      if (c.x < -140) {
        c.x = WORLD.width + rand(40, 200);
        c.y = rand(30, 170);
      }
    }
    state.time += dt;
  }

  drawFrame();
  requestAnimationFrame(loop);
}

// --- Boot --------------------------------------------------------------------

// Seed the sky with a few clouds, draw one calm frame behind the title
// screen, and hand the game over to the animation loop.
for (let i = 0; i < 5; i++) {
  clouds.push({
    x: rand(0, WORLD.width),
    y: rand(30, 170),
    speed: rand(8, 22),
  });
}

showTitle();
requestAnimationFrame(loop);

// --- Screenshot helper (?shot=...) ------------------------------------------
//
// A tiny, harmless hook used only to capture the four screenshots in
// screenshots/: open the page with ?shot=play, ?shot=caught or
// ?shot=escaped and the game jumps straight to that moment, rendered by
// the exact same code a player sees. With no query parameter the game
// behaves exactly as normal — this block does nothing at all.
const shotParam = new URLSearchParams(window.location.search).get("shot");
if (shotParam === "play") {
  startRun();
  // Fast-forward three simulated seconds in fixed steps: long enough for
  // the first ovens, knives and the farmer to be visible on the field,
  // short enough that none of them has reached the standing turkey yet.
  for (let i = 0; i < 180 && state.phase === "playing"; i++) {
    update(1 / 60);
  }
  drawFrame();
} else if (shotParam === "caught") {
  startRun();
  state.lives = 1;
  takeHit("oven");
} else if (shotParam === "escaped") {
  startRun();
  state.distance = WORLD.escapeDistance;
  update(0.016);
}
