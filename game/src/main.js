// Golden Hour Cup — the shell: the frame loop, the human's controls, the
// player-switching, the sounds, and the ?shot= scenes for screenshots.
// The match rules live in world.js; the brains in ai.js; the pictures in
// render.js. This file only wires them together.
import { PITCH, PLAYER } from './config.js';
import { clamp, distance } from './random.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import {
  EVENT_CORNER,
  EVENT_FULL_TIME,
  EVENT_GOAL,
  EVENT_GOAL_KICK,
  EVENT_POST,
  EVENT_SAVE,
  EVENT_TACKLE,
  EVENT_THROW_IN,
  STEP,
  bestPassTarget,
  createWorld,
  kickBall,
  passBall,
  restartMatch,
  stepWorld,
} from './world.js';
import { idleFace, steerPlayer } from './ai.js';
import { drawFrame, titleButtons } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const sounds = new SoundBank();
const input = new Input(canvas);

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') || '7', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 7;
const shotName = params.get('shot');
const difficultyParam = params.get('difficulty');
const DIFFICULTIES = ['friendly', 'league', 'cup'];

let difficulty = DIFFICULTIES.includes(difficultyParam) ? difficultyParam : 'league';
let world = shotName
  ? stageShot(shotName, seed, difficulty)
  : createWorld(seed, difficulty);
let frozen = Boolean(shotName);
let time = 0;
let lastFrame = performance.now();
let accumulator = 0;
let switchCooldown = 0;
let chargeStart = 0;
let charging = false;
let statusTimer = 0;

/** The outfield Rover nearest the ball — the player the human controls. */
function nearestOutfieldRover() {
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    if (player.team !== 0 || player.role === 'goalkeeper') continue;
    const d = distance(player.x, player.y, world.ball.x, world.ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/** Choose who the human controls: the carrier when Rovers have it, else the
 * nearest outfield Rover to the ball, with a little hysteresis so control
 * does not flicker between two players. */
function chooseControlled() {
  if (world.screen !== 'play') return;
  if (world.carrier && world.carrier.team === 0) {
    setControlled(world.carrier);
    return;
  }
  if (switchCooldown > 0) return;
  const nearest = nearestOutfieldRover();
  if (!nearest || nearest === world.controlled) return;
  if (world.controlled) {
    const currentDistance = distance(world.controlled.x, world.controlled.y, world.ball.x, world.ball.y);
    const nearestDistance = distance(nearest.x, nearest.y, world.ball.x, world.ball.y);
    if (nearestDistance > currentDistance - 60) return;
  }
  setControlled(nearest);
  switchCooldown = 0.4;
}

function setControlled(player) {
  if (world.controlled === player) return;
  for (const p of world.players) p.controlled = false;
  world.controlled = player;
  if (player) player.controlled = true;
}

/** Human drive for the controlled player; AI for everyone else. */
function drive(player) {
  if (player.controlled && world.screen === 'play' && !world.paused) {
    const move = input.moveVector();
    return { x: move.x, y: move.y, sprint: move.sprint };
  }
  return steerPlayer(world, player, world.time);
}

/** Face the ball when a player is standing still. */
function settleFaces() {
  for (const player of world.players) {
    if (Math.hypot(player.vx, player.vy) < 1) player.face = idleFace(world, player);
  }
}

function announce(message) {
  if (statusLine) statusLine.textContent = message;
  statusTimer = 4;
}

function handleEvents(events) {
  for (const event of events) {
    if (event.type === EVENT_GOAL) {
      sounds.cheer();
      const team = event.team === 0 ? 'Sunset Rovers' : 'Harbour Athletic';
      announce(`Goal! ${team} score. ${world.score[0]} — ${world.score[1]}`);
    } else if (event.type === EVENT_FULL_TIME) {
      sounds.whistle(3);
      announce('Full time.');
    } else if (event.type === EVENT_POST) {
      sounds.post();
    } else if (event.type === EVENT_SAVE) {
      sounds.cheer();
    } else if (event.type === EVENT_TACKLE) {
      sounds.pass();
    } else if (event.type === EVENT_THROW_IN || event.type === EVENT_CORNER || event.type === EVENT_GOAL_KICK) {
      sounds.whistle(1);
    }
  }
}

/** A click on the title screen: a difficulty button, or Kick Off. */
function titleClick(click) {
  for (const button of titleButtons()) {
    if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
      if (button.id === 'kickoff') {
        startMatch();
      } else {
        difficulty = button.id;
        world.difficulty = difficulty;
        sounds.click();
      }
      return true;
    }
  }
  return false;
}

function startMatch() {
  sounds.unlock();
  sounds.whistle(1);
  world = createWorld(seed, difficulty);
  world.screen = 'play';
  setControlled(nearestOutfieldRover());
  announce('Kick off! Sunset Rovers get us going.');
}

/** Poll the human's input once per frame. */
function pollInput() {
  const click = input.takeClick();
  if (click) {
    sounds.unlock();
    if (world.screen === 'title') {
      if (titleClick(click)) return;
    } else if (world.screen === 'fulltime') {
      world = restartMatch(world);
      setControlled(nearestOutfieldRover());
      return;
    } else if (world.screen === 'play' && world.carrier && world.carrier.team === 0 && world.carrier.controlled) {
      // Click to shoot at the mouse: power grows with distance.
      const carrier = world.carrier;
      const dist = distance(carrier.x, carrier.y, click.x, click.y);
      const power = clamp(PLAYER.shotMinPower + dist * 0.9, 460, PLAYER.shotMaxPower);
      const goalX = carrier.team === 0 ? PITCH.x + PITCH.width : PITCH.x;
      const inShootingRange = Math.abs(click.x - goalX) < 260;
      kickBall(world, carrier, click.x, click.y, power, power > 720 ? 140 : 0);
      world.stats.shots[0] += 1;
      if (inShootingRange) world.stats.onTarget[0] += 1;
      sounds.kick(power / PLAYER.shotMaxPower);
      charging = false;
    }
  }

  if (input.wasPressed('Enter')) {
    if (world.screen === 'title') startMatch();
    else if (world.screen === 'fulltime') {
      world = restartMatch(world);
      setControlled(nearestOutfieldRover());
    }
  }
  if (input.wasPressed('KeyP') && world.screen === 'play') {
    world.paused = !world.paused;
    announce(world.paused ? 'Paused.' : 'Back underway.');
  }
  if (input.wasPressed('KeyM')) {
    sounds.setMuted(!sounds.muted);
  }
  if (input.wasPressed('Tab') && world.screen === 'play') {
    // Manual switch: control the next-nearest outfield Rover.
    const sorted = world.players
      .filter((p) => p.team === 0 && p.role !== 'goalkeeper')
      .sort((a, b) => distance(a.x, a.y, world.ball.x, world.ball.y) - distance(b.x, b.y, world.ball.x, world.ball.y));
    const current = sorted.indexOf(world.controlled);
    setControlled(sorted[(current + 1) % sorted.length]);
    switchCooldown = 0.6;
  }

  // Space to shoot: hold to charge, release to fire toward the mouse — or
  // toward the goal when the mouse is off the canvas.
  if (world.screen === 'play' && world.carrier && world.carrier.team === 0 && world.carrier.controlled) {
    const carrier = world.carrier;
    if (input.wasPressed('Space')) {
      charging = true;
      chargeStart = performance.now();
    }
    if (charging && input.wasReleased('Space')) {
      const held = (performance.now() - chargeStart) / 1000;
      const fraction = clamp(held / PLAYER.shotChargeSeconds, 0.15, 1);
      const power = PLAYER.shotMinPower + (PLAYER.shotMaxPower - PLAYER.shotMinPower) * fraction;
      const aimX = input.mouse.inside ? input.mouse.x : (carrier.team === 0 ? PITCH.x + PITCH.width : PITCH.x);
      const aimY = input.mouse.inside ? input.mouse.y : PITCH.y + PITCH.height / 2;
      kickBall(world, carrier, aimX, aimY, power, power > 720 ? 140 : 0);
      world.stats.shots[0] += 1;
      world.stats.onTarget[0] += 1;
      sounds.kick(fraction);
      charging = false;
    }
    if (input.wasPressed('KeyX')) {
      const mate = bestPassTarget(world, carrier);
      if (mate) {
        passBall(world, carrier, mate);
        sounds.pass();
        charging = false;
      }
    }
  } else if (input.wasReleased('Space')) {
    charging = false;
  }
}

/** One frame: poll input, step the match in fixed slices, draw it. */
function frame(now) {
  const elapsed = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  time += elapsed;

  if (!frozen) {
    pollInput();
    switchCooldown = Math.max(0, switchCooldown - elapsed);
    chooseControlled();
    if (!world.paused && world.screen === 'play') {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        const events = stepWorld(world, drive, STEP);
        handleEvents(events);
        accumulator -= STEP;
      }
      settleFaces();
    } else if (world.screen === 'title') {
      // Attract mode: the title pitch plays itself. stepWorld only runs a
      // match on the play screen, so borrow it for the step, then hand the
      // title back; if the demo match runs out, start a fresh one.
      accumulator += elapsed;
      while (accumulator >= STEP) {
        world.screen = 'play';
        stepWorld(world, (player) => steerPlayer(world, player, world.time), STEP);
        world.screen = 'title';
        accumulator -= STEP;
      }
      if (world.phase === 'over') {
        world = createWorld(seed, difficulty);
        world.screen = 'title';
      }
      settleFaces();
    }
    if (statusTimer > 0) {
      statusTimer -= elapsed;
      if (statusTimer <= 0 && statusLine) statusLine.textContent = '';
    }
  }

  const chargeFraction = charging
    ? clamp((performance.now() - chargeStart) / 1000 / PLAYER.shotChargeSeconds, 0, 1)
    : 0;
  drawFrame(ctx, world, {
    time,
    difficulty,
    mouse: input.mouse,
    chargeFraction,
    shooting: charging,
  });
  input.endFrame();
  requestAnimationFrame(frame);
}

// A small hook for play-testing: the state is readable from the console.
window.__goldenHour = {
  get world() {
    return world;
  },
  get difficulty() {
    return difficulty;
  },
  input,
  start: startMatch,
};

if (shotName) {
  // Screenshot mode: one frozen frame of the staged scene, no input, no
  // sound, no attract mode — the same seed always renders the same frame.
  document.title = `Golden Hour Cup — shot ${shotName}`;
} else {
  setControlled(nearestOutfieldRover());
}

requestAnimationFrame(frame);
