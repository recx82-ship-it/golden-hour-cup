// Golden Hour Cup — the match itself: state, physics, and the rules of the
// game. Everything here is pure logic over numbers: no drawing, no sound,
// no input. A fixed 1/60s step keeps replays and screenshot scenes exact.
import { BALL, DIFFICULTY, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { clamp, distance, makeRandom } from './random.js';

export const STEP = 1 / 60;

// Event names world.step returns so the shell can play sounds and banners.
export const EVENT_GOAL = 'goal';
export const EVENT_KICKOFF = 'kickoff';
export const EVENT_THROW_IN = 'throw-in';
export const EVENT_CORNER = 'corner';
export const EVENT_GOAL_KICK = 'goal-kick';
export const EVENT_FULL_TIME = 'full-time';
export const EVENT_POST = 'post';
export const EVENT_SAVE = 'save';
export const EVENT_TACKLE = 'tackle';

const GOAL_TOP = PITCH.y + (PITCH.height - PITCH.goalMouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + PITCH.goalMouth;
const CENTRE_Y = PITCH.y + PITCH.height / 2;

/** Home spot for a role, as fractions of the pitch from the team's own goal. */
function homeSpot(team, role) {
  const attack = team.attackRight ? 1 : -1;
  const left = PITCH.x;
  const top = PITCH.y;
  const w = PITCH.width;
  const h = PITCH.height;
  const spots = {
    goalkeeper: [0.03, 0.5],
    defender: [0.2, 0.32],
    midfielder: [0.34, 0.5],
    forward: [0.42, 0.68],
  };
  // Second defender mirrors the first; second forward mirrors too.
  const [fx, fy] = spots[role] ?? spots.midfielder;
  const x = attack === 1 ? left + fx * w : left + (1 - fx) * w;
  const y = top + fy * h;
  return { x, y };
}

/** Build one player record. `slot` distinguishes the two defenders/forwards. */
function makePlayer(team, teamIndex, def, slot, rng) {
  const spot = homeSpot(team, def.role);
  const mirrored = slot === 1;
  const y = mirrored
    ? PITCH.y + PITCH.height - (spot.y - PITCH.y)
    : spot.y;
  return {
    team: teamIndex,
    name: def.name,
    number: def.number,
    role: def.role,
    x: spot.x,
    y,
    homeX: spot.x,
    homeY: y,
    vx: 0, vy: 0,
    face: team.attackRight ? 0 : Math.PI,
    stamina: PLAYER.staminaMax,
    kickCooldown: 0,
    tackleCooldown: 0,
    thinkAt: rng.range(0, 0.4),
    thinkX: 0,
    thinkY: 0,
    dive: 0,
    controlled: false,
  };
}

/** A fresh match, ready for kickoff. */
export function createWorld(seed = 7, difficulty = 'league') {
  const rng = makeRandom(seed);
  const players = [];
  TEAMS.forEach((team, teamIndex) => {
    const seen = {};
    team.players.forEach((def) => {
      const slot = seen[def.role] ? 1 : 0;
      seen[def.role] = true;
      players.push(makePlayer(team, teamIndex, def, slot, rng));
    });
  });
  const world = {
    seed,
    difficulty,
    rng,
    screen: 'title',
    paused: false,
    phase: 'kickoff',
    phaseTimer: MATCH.kickoffPauseSeconds,
    time: 0,
    score: [0, 0],
    players,
    ball: { x: PITCH.x + PITCH.width / 2, y: CENTRE_Y, vx: 0, vy: 0, z: 0, vz: 0 },
    carrier: null,
    lastTouch: 0,
    kickoffTeam: 0,
    deadball: null,
    goalBanner: null,
    scorers: [[], []],
    stats: { shots: [0, 0], onTarget: [0, 0], corners: [0, 0], possession: [0, 0] },
    events: [],
    log: [],
    controlled: null,
    charge: 0,
    winner: null,
  };
  placeForKickoff(world, 0);
  return world;
}

/** Put every player on their kickoff spot; the named team kicks off. */
export function placeForKickoff(world, teamIndex) {
  const { players } = world;
  for (const player of players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.dive = 0;
  }
  // The kickoff team's forwards start beside the ball; the other team's
  // forwards wait outside the centre circle.
  const kickers = players.filter((p) => p.team === teamIndex && p.role === 'forward');
  const cx = PITCH.x + PITCH.width / 2;
  if (kickers[0]) { kickers[0].x = cx - 22; kickers[0].y = CENTRE_Y - 6; }
  if (kickers[1]) { kickers[1].x = cx + 4; kickers[1].y = CENTRE_Y + 22; }
  world.ball.x = cx;
  world.ball.y = CENTRE_Y;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.carrier = null;
  world.kickoffTeam = teamIndex;
  world.phase = 'kickoff';
  world.phaseTimer = MATCH.kickoffPauseSeconds;
}

/** The minute shown on the clock: 0' to 90' across the two real minutes. */
export function matchMinute(world) {
  return Math.min(MATCH.fullMinutes, Math.floor((world.time / MATCH.lengthSeconds) * MATCH.fullMinutes) + 1);
}

/** Seconds left, for the small countdown beside the minute. */
export function timeLeft(world) {
  return Math.max(0, MATCH.lengthSeconds - world.time);
}

function teamOf(player) {
  return TEAMS[player.team];
}

function attackDirection(teamIndex) {
  return TEAMS[teamIndex].attackRight ? 1 : -1;
}

function goalX(teamIndex) {
  // The x of the goal line the team attacks.
  return TEAMS[teamIndex].attackRight ? PITCH.x + PITCH.width : PITCH.x;
}

function ownGoalX(teamIndex) {
  return TEAMS[teamIndex].attackRight ? PITCH.x : PITCH.x + PITCH.width;
}

function nearestPlayer(world, x, y, teamIndex, role = null) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    if (teamIndex !== undefined && player.team !== teamIndex) continue;
    if (role && player.role !== role) continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/** Give the ball to a player: it rides just ahead of them while they run. */
function trapBall(world, player) {
  world.carrier = player;
  player.heldAt = world.time;
  world.lastTouch = player.team;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.z = 0;
}

/** Boot the ball from `player` toward (tx, ty) with the given power. */
export function kickBall(world, player, tx, ty, power, lift = 0) {
  const angle = Math.atan2(ty - player.y, tx - player.x);
  const spread = world.rng.range(-0.03, 0.03);
  const a = angle + spread;
  world.ball.vx = Math.cos(a) * power;
  world.ball.vy = Math.sin(a) * power;
  world.ball.vz = lift;
  world.ball.z = Math.max(world.ball.z, 0);
  world.carrier = null;
  world.lastTouch = player.team;
  player.kickCooldown = PLAYER.kickCooldown;
  player.face = angle;
  // The ball leaves from the kicker's feet: give it a moment clear of them,
  // or a short pass back across their own body is trapped by the kicker.
  world.ball.noTrap = { player, until: world.time + 0.4 };
}

/** A pass to a teammate, led so the receiver runs onto it. */
export function passBall(world, player, receiver) {
  if (!receiver) return false;
  const leadX = receiver.x + receiver.vx * PLAYER.passLead;
  const leadY = receiver.y + receiver.vy * PLAYER.passLead;
  const dist = distance(player.x, player.y, leadX, leadY);
  const power = clamp(300 + dist * 1.15, 320, 640);
  kickBall(world, player, leadX, leadY, power);
  return true;
}

/** The best pass target: the most open teammate ahead of the passer. */
export function bestPassTarget(world, player) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate === player || mate.role === 'goalkeeper') continue;
    const forward = (mate.x - player.x) * attackDirection(player.team);
    const dist = distance(player.x, player.y, mate.x, mate.y);
    const nearestFoe = nearestPlayer(world, mate.x, mate.y, 1 - player.team);
    const foeDistance = nearestFoe ? distance(mate.x, mate.y, nearestFoe.x, nearestFoe.y) : 999;
    const score = forward * 0.6 + foeDistance * 1.4 - dist * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function goalScored(world, teamIndex, scorer) {
  world.score[teamIndex] += 1;
  const minute = matchMinute(world);
  world.scorers[teamIndex].push({ name: scorer ? scorer.name : 'Own goal', minute });
  world.goalBanner = { team: teamIndex, scorer: scorer ? scorer.name : 'Own goal', minute, timer: MATCH.goalCelebrationSeconds };
  world.phase = 'goal';
  world.phaseTimer = MATCH.goalCelebrationSeconds;
  world.carrier = null;
  world.events.push({ type: EVENT_GOAL, team: teamIndex });
  world.log.push(`${minute}' GOAL — ${TEAMS[teamIndex].name}`);
}

/** Resolve a ball that left the pitch: throw-in, corner or goal kick. */
function deadBall(world, kind, teamIndex, x, y) {
  world.phase = 'deadball';
  world.phaseTimer = kind === 'corner' ? MATCH.cornerPauseSeconds : MATCH.throwInPauseSeconds;
  world.deadball = { kind, team: teamIndex, x, y };
  world.ball.x = x;
  world.ball.y = y;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.z = 0;
  world.carrier = null;
  if (kind === 'throw-in') world.events.push({ type: EVENT_THROW_IN, team: teamIndex });
  if (kind === 'corner') {
    world.stats.corners[teamIndex] += 1;
    world.events.push({ type: EVENT_CORNER, team: teamIndex });
  }
  if (kind === 'goal-kick') world.events.push({ type: EVENT_GOAL_KICK, team: teamIndex });
}

/** Restart play from a dead ball: the taker taps it to the nearest mate. */
function restartDeadBall(world) {
  const { kind, team, x, y } = world.deadball;
  const taker = nearestPlayer(world, x, y, team);
  if (!taker) return;
  taker.x = clamp(x, PITCH.x + 20, PITCH.x + PITCH.width - 20);
  taker.y = clamp(y, PITCH.y + 20, PITCH.y + PITCH.height - 20);
  trapBall(world, taker);
  world.phase = 'play';
  world.deadball = null;
  if (kind === 'kickoff') return;
  const mate = bestPassTarget(world, taker);
  if (mate) passBall(world, taker, mate);
}

/** A goalkeeper parry: the shot is pushed wide and play goes on. */
function goalkeeperSave(world, keeper) {
  const ball = world.ball;
  // A really powerful shot can beat the keeper outright: the better the
  // keeper's difficulty, the more often they still get a hand to it. Once
  // beaten on a flight, the keeper cannot retry it mid-flight.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 700) {
    const saveChance = { friendly: 0.5, league: 0.65, cup: 0.8 }[world.difficulty] ?? 0.65;
    if (!world.rng.chance(saveChance)) {
      keeper.dive = 0.45;
      ball.noSave = { player: keeper, until: world.time + 0.5 };
      return false;
    }
  }
  const dir = attackDirection(1 - keeper.team);
  ball.vx = -dir * Math.abs(ball.vx) * 0.45 + world.rng.range(-90, 90);
  ball.vy = (ball.y < CENTRE_Y ? 1 : -1) * Math.abs(ball.vy) * 0.5 + world.rng.range(-120, 120);
  ball.vz = 120;
  keeper.dive = 0.45;
  keeper.tackleCooldown = 0.8;
  world.events.push({ type: EVENT_SAVE, team: keeper.team });
  world.log.push(`Save! ${keeper.name} turns it away`);
  return true;
}

/**
 * One fixed step of the match. `drive` maps a player to its wanted velocity
 * ({x, y} in pixels per second); the shell supplies human input for the
 * controlled player and the AI for everyone else. Returns the events of this
 * step; world.events is reset each call.
 */
export function stepWorld(world, drive, dt = STEP) {
  world.events = [];
  if (world.screen !== 'play') return world.events;
  if (world.paused) return world.events;

  // The clock runs while the ball is live or waiting for a restart.
  if (world.phase === 'play' || world.phase === 'deadball' || world.phase === 'kickoff') {
    world.time += dt;
    if (world.time >= MATCH.lengthSeconds && world.phase !== 'goal') {
      endMatch(world);
      return world.events;
    }
  }

  if (world.phase === 'goal') {
    world.phaseTimer -= dt;
    if (world.goalBanner) world.goalBanner.timer -= dt;
    if (world.phaseTimer <= 0) {
      world.goalBanner = null;
      // The team that conceded kicks off.
      placeForKickoff(world, 1 - world.lastTouch);
      world.events.push({ type: EVENT_KICKOFF });
    }
    return world.events;
  }

  if (world.phase === 'kickoff') {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) {
      world.phase = 'play';
      // The kickoff is a short tap to the nearest non-forward teammate, so
      // the ball starts safe instead of straight into traffic.
      const kicker = nearestPlayer(world, world.ball.x, world.ball.y, world.kickoffTeam, 'forward')
        || nearestPlayer(world, world.ball.x, world.ball.y, world.kickoffTeam);
      if (kicker) {
        trapBall(world, kicker);
        const safe = world.players
          .filter((p) => p.team === world.kickoffTeam && p !== kicker && p.role !== 'forward')
          .sort((a, b) => distance(a.x, a.y, kicker.x, kicker.y) - distance(b.x, b.y, kicker.x, kicker.y))[0];
        if (safe) passBall(world, kicker, safe);
      }
      world.events.push({ type: EVENT_KICKOFF });
    }
    return world.events;
  }

  if (world.phase === 'deadball') {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) restartDeadBall(world);
    return world.events;
  }

  // ---- live play ----
  const ball = world.ball;
  const carrier = world.carrier;

  // Move every player toward where their driver points them.
  for (const player of world.players) {
    player.kickCooldown = Math.max(0, player.kickCooldown - dt);
    player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
    player.dive = Math.max(0, player.dive - dt);
    const want = drive(player) || { x: 0, y: 0 };
    const speed = playerSpeed(world, player, want);
    const mag = Math.hypot(want.x, want.y);
    if (mag > 0.01) {
      player.vx = (want.x / mag) * speed;
      player.vy = (want.y / mag) * speed;
      player.face = Math.atan2(want.y, want.x);
    } else {
      player.vx = 0;
      player.vy = 0;
    }
    // Sprinting drains stamina; standing still restores it.
    if (player.controlled && want.sprint && mag > 0.01 && player.stamina > 0) {
      player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    } else {
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    }
    player.x = clamp(player.x + player.vx * dt, PITCH.x - PITCH.goalDepth - 6, PITCH.x + PITCH.width + PITCH.goalDepth + 6);
    player.y = clamp(player.y + player.vy * dt, PITCH.y - 14, PITCH.y + PITCH.height + 14);
    // Keep outfield players out of the goal mouths; keepers may enter them.
    if (player.role !== 'goalkeeper') {
      if (player.x < PITCH.x && Math.abs(player.y - CENTRE_Y) < PITCH.goalMouth / 2) player.x = PITCH.x;
      if (player.x > PITCH.x + PITCH.width && Math.abs(player.y - CENTRE_Y) < PITCH.goalMouth / 2) player.x = PITCH.x + PITCH.width;
    }
  }

  // Separate overlapping players with a soft push.
  for (let i = 0; i < world.players.length; i += 1) {
    for (let j = i + 1; j < world.players.length; j += 1) {
      const a = world.players[i];
      const b = world.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  // The ball rides with its carrier, just ahead of their run.
  if (carrier) {
    ball.x = carrier.x + Math.cos(carrier.face) * (PLAYER.radius + BALL.dribbleGap);
    ball.y = carrier.y + Math.sin(carrier.face) * (PLAYER.radius + BALL.dribbleGap);
    ball.z = 0;
    world.stats.possession[carrier.team] += dt;
    // A defender who gets tight enough wins it back.
    for (const foe of world.players) {
      if (foe.team === carrier.team || foe.tackleCooldown > 0) continue;
      if (distance(foe.x, foe.y, carrier.x, carrier.y) < PLAYER.tackleRange) {
        foe.tackleCooldown = PLAYER.tackleCooldown;
        trapBall(world, foe);
        world.events.push({ type: EVENT_TACKLE, team: foe.team });
        world.log.push(`${foe.name} wins it back`);
        break;
      }
    }
    return world.events;
  }

  // Free ball: integrate, damp, bounce off the posts, mind the lines.
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= 1400 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
      ball.vx *= 0.55;
      ball.vy *= 0.55;
    }
  } else {
    ball.z = 0;
    // BALL.friction is the share of speed kept per second.
    const damp = Math.pow(BALL.friction, dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.hypot(ball.vx, ball.vy) < 4) {
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  const speed = Math.hypot(ball.vx, ball.vy);

  // Goal posts: four small circles the ball pings off.
  for (const postY of [GOAL_TOP, GOAL_BOTTOM]) {
    for (const postX of [PITCH.x, PITCH.x + PITCH.width]) {
      const d = distance(ball.x, ball.y, postX, postY);
      if (d < BALL.radius + 5 && speed > 60) {
        const nx = (ball.x - postX) / (d || 1);
        const ny = (ball.y - postY) / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dot * nx) * 0.72;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
        ball.x = postX + nx * (BALL.radius + 6);
        ball.y = postY + ny * (BALL.radius + 6);
        world.events.push({ type: EVENT_POST });
      }
    }
  }

  // Sidelines: throw-in to the team that did not touch it last.
  if (ball.y < PITCH.y - BALL.radius || ball.y > PITCH.y + PITCH.height + BALL.radius) {
    const x = clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.width - 30);
    const y = ball.y < PITCH.y ? PITCH.y + 2 : PITCH.y + PITCH.height - 2;
    deadBall(world, 'throw-in', 1 - world.lastTouch, x, y);
    return world.events;
  }

  // Goal lines.
  if (ball.x < PITCH.x - BALL.radius || ball.x > PITCH.x + PITCH.width + BALL.radius) {
    const attackingRight = ball.x > PITCH.x + PITCH.width;
    const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
    if (inMouth && ball.z < 26) {
      goalScored(world, attackingRight ? 0 : 1, nearestPlayer(world, ball.x, ball.y, world.lastTouch));
      return world.events;
    }
    // Not a goal: corner if the defence touched it last, goal kick otherwise.
    const defence = attackingRight ? 1 : 0;
    if (world.lastTouch === defence) {
      const cornerY = ball.y < CENTRE_Y ? PITCH.y + 14 : PITCH.y + PITCH.height - 14;
      const cornerX = attackingRight ? PITCH.x + PITCH.width - 14 : PITCH.x + 14;
      deadBall(world, 'corner', 1 - defence, cornerX, cornerY);
    } else {
      const kickX = attackingRight ? PITCH.x + PITCH.width - 130 : PITCH.x + 130;
      deadBall(world, 'goal-kick', defence, kickX, CENTRE_Y + (ball.y < CENTRE_Y ? -40 : 40));
    }
    return world.events;
  }

  // A player close to a slow ball traps it; a goalkeeper parries a fast one.
  // The kicker cannot trap their own kick until the grace has run out.
  const noTrap = world.ball.noTrap && world.time < world.ball.noTrap.until
    ? world.ball.noTrap.player
    : null;
  for (const player of world.players) {
    if (player === noTrap) continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    const reach = PLAYER.radius + BALL.radius + (player.role === 'goalkeeper' ? 12 : 4);
    if (d < reach && ball.z < 20) {
      if (speed < BALL.trapSpeed) {
        trapBall(world, player);
        break;
      }
      if (player.role === 'goalkeeper' && player.tackleCooldown <= 0) {
        const beaten = world.ball.noSave
          && world.ball.noSave.player === player
          && world.time < world.ball.noSave.until;
        if (!beaten) {
          // A parry ends the flight; a beaten keeper lets it fly on.
          if (goalkeeperSave(world, player)) break;
          continue;
        }
      }
      // A fast ball glances off an outfield player and loses pace.
      const nx = (ball.x - player.x) / (d || 1);
      const ny = (ball.y - player.y) / (d || 1);
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx = (ball.vx - 1.6 * dot * nx) * 0.55;
        ball.vy = (ball.vy - 1.6 * dot * ny) * 0.55;
        world.lastTouch = player.team;
      }
    }
  }
  return world.events;
}

function playerSpeed(world, player, want) {
  if (player.role === 'goalkeeper') return PLAYER.gkSpeed;
  if (player.controlled) {
    const sprinting = want.sprint && player.stamina > 1;
    return sprinting ? PLAYER.sprintSpeed : PLAYER.humanSpeed;
  }
  const diff = { friendly: 0.86, league: 1, cup: 1.1 }[world.difficulty] || 1;
  return PLAYER.aiSpeed * diff;
}

/** Full time: freeze the match, decide the winner, sound the whistle. */
function endMatch(world) {
  world.time = MATCH.lengthSeconds;
  world.phase = 'over';
  world.screen = 'fulltime';
  world.winner = world.score[0] === world.score[1] ? null : (world.score[0] > world.score[1] ? 0 : 1);
  world.carrier = null;
  world.events.push({ type: EVENT_FULL_TIME });
  const result = world.winner === null
    ? 'Full time — honours even'
    : `Full time — ${TEAMS[world.winner].name} win it`;
  world.log.push(result);
}

/** Start a fresh match with the same seed and difficulty. */
export function restartMatch(world) {
  const fresh = createWorld(world.seed, world.difficulty);
  fresh.screen = 'play';
  return fresh;
}
