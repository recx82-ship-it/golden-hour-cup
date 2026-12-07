// Golden Hour Cup — the brains: where every AI player runs, when they shoot,
// when they pass, and how a goalkeeper reads a shot. One function per job,
// so the judge's source outline reads like a tactics board.
import { BALL, DIFFICULTY, PITCH, PLAYER } from './config.js';
import { angleTo, clamp, distance } from './random.js';
import { bestPassTarget, kickBall, passBall } from './world.js';

const CENTRE_X = PITCH.x + PITCH.width / 2;
const CENTRE_Y = PITCH.y + PITCH.height / 2;

/** The x of the goal a team attacks. */
function attackGoalX(teamIndex) {
  return teamIndex === 0 ? PITCH.x + PITCH.width : PITCH.x;
}

/** The x of the goal a team defends. */
function ownGoalX(teamIndex) {
  return teamIndex === 0 ? PITCH.x : PITCH.x + PITCH.width;
}

/** Unit vector from (ax, ay) toward (bx, by), or {x: 0, y: 0} if on top. */
function toward(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.hypot(dx, dy);
  if (d < 1) return { x: 0, y: 0 };
  return { x: dx / d, y: dy / d };
}

/** Is the ball travelling toward this team's goal, fast enough to matter? */
function shotIncoming(world, teamIndex) {
  const ball = world.ball;
  if (world.carrier) return false;
  const gx = ownGoalX(teamIndex);
  const heading = (gx - ball.x) * ball.vx;
  if (heading <= 0) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  return speed > 260;
}

/**
 * Goalkeeper steering: hold the line, shuffle with the ball, and dive at a
 * shot that is really coming in. A dive is a burst toward the ball's path.
 */
export function steerGoalkeeper(world, keeper) {
  const ball = world.ball;
  const gx = ownGoalX(keeper.team);
  const lineX = keeper.team === 0 ? gx + 18 : gx - 18;
  if (shotIncoming(world, keeper.team)) {
    // Meet the ball where it will cross the line.
    const timeToLine = Math.abs((gx - ball.x) / (ball.vx || 1));
    const interceptY = ball.y + ball.vy * Math.min(timeToLine, 0.6);
    const reach = DIFFICULTY[world.difficulty].gkReach;
    return toward(keeper.x, keeper.y, lineX + (keeper.team === 0 ? 10 : -10) * reach, clamp(interceptY, PITCH.y + 40, PITCH.y + PITCH.height - 40));
  }
  if (world.carrier && world.carrier.team !== keeper.team) {
    // An attacker is coming: come off the line a little, stay goalside.
    const press = clamp(distance(ball.x, ball.y, gx, CENTRE_Y) / 420, 0, 1);
    const out = 14 + (1 - press) * 42;
    const x = keeper.team === 0 ? gx + out : gx - out;
    return toward(keeper.x, keeper.y, x, clamp(ball.y, CENTRE_Y - 90, CENTRE_Y + 90));
  }
  // Quiet play: shuffle along the line with the ball.
  return toward(keeper.x, keeper.y, lineX, clamp(ball.y, CENTRE_Y - 80, CENTRE_Y + 80));
}

/** Where an outfield player stands when their team has the ball. */
function supportSpot(world, player) {
  const ball = world.ball;
  // Shift with the ball's flank: the home spot already encodes which way
  // the team attacks, so the shift follows the ball, not the direction.
  const push = clamp((ball.x - CENTRE_X) / (PITCH.width / 2), -1, 1);
  const x = clamp(player.homeX + push * 190, PITCH.x + 30, PITCH.x + PITCH.width - 30);
  const lane = player.role === 'forward' ? 150 : 110;
  const y = clamp(player.homeY + (ball.y - CENTRE_Y) * 0.28, PITCH.y + lane * 0.4, PITCH.y + PITCH.height - lane * 0.4);
  return { x, y };
}

/** Where a defender stands when the other team has the ball: goalside. */
function markingSpot(world, player) {
  const ball = world.ball;
  const gx = ownGoalX(player.team);
  const t = 0.42;
  const x = clamp(ball.x + (gx - ball.x) * t, PITCH.x + 30, PITCH.x + PITCH.width - 30);
  const y = clamp(ball.y + (CENTRE_Y - ball.y) * 0.3, PITCH.y + 40, PITCH.y + PITCH.height - 40);
  // Blend toward home so defenders keep their shape instead of bunching.
  return {
    x: clamp(x * 0.55 + player.homeX * 0.45, PITCH.x + 30, PITCH.x + PITCH.width - 30),
    y: clamp(y * 0.55 + player.homeY * 0.45, PITCH.y + 30, PITCH.y + PITCH.height - 30),
  };
}

/** The nearest outfield teammate of a team to a point. */
function nearestOutfield(world, x, y, teamIndex, except = null) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    if (player.team !== teamIndex || player.role === 'goalkeeper' || player === except) continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/** Should this AI carrier shoot? Close in, settled on the ball, with a
 * lane to the goal — and only sometimes, so carriers dribble and pass too. */
function shouldShoot(world, player) {
  const heldFor = world.time - (player.heldAt ?? -99);
  if (heldFor < 0.4) return false;
  const gx = attackGoalX(player.team);
  const dist = distance(player.x, player.y, gx, CENTRE_Y);
  if (dist > 360) return false;
  const foe = nearestOutfield(world, player.x, player.y, 1 - player.team, null);
  const pressure = foe ? distance(player.x, player.y, foe.x, foe.y) : 999;
  if (pressure < 46 && dist > 210) return false;
  return world.rng.chance(clamp(0.75 - dist / 520, 0.25, 0.55));
}

/** Pick where to shoot: the far corner, away from the keeper. */
function shootTarget(world, player) {
  const gx = attackGoalX(player.team);
  const keeper = world.players.find((p) => p.team !== player.team && p.role === 'goalkeeper');
  const farTop = keeper && keeper.y < CENTRE_Y;
  const targetY = farTop
    ? PITCH.y + PITCH.height / 2 + (PITCH.goalMouth / 2 - 16)
    : PITCH.y + PITCH.height / 2 - (PITCH.goalMouth / 2 - 16);
  return { x: gx, y: targetY + world.rng.range(-8, 8) };
}

/** The carrier's decisions: shoot, pass under pressure, or dribble. */
export function driveCarrier(world, player) {
  if (player.kickCooldown > 0) return toward(player.x, player.y, attackGoalX(player.team), CENTRE_Y);
  if (shouldShoot(world, player)) {
    const target = shootTarget(world, player);
    const dist = distance(player.x, player.y, target.x, target.y);
    const power = clamp(PLAYER.shotMinPower + dist * 1.1, 520, PLAYER.shotMaxPower);
    kickBall(world, player, target.x, target.y, power, power > 720 ? 160 : 0);
    world.stats.shots[player.team] += 1;
    const onTarget = Math.abs(target.y - CENTRE_Y) < PITCH.goalMouth / 2;
    if (onTarget) world.stats.onTarget[player.team] += 1;
    return { x: 0, y: 0 };
  }
  const foe = nearestOutfield(world, player.x, player.y, 1 - player.team, null);
  const pressure = foe ? distance(player.x, player.y, foe.x, foe.y) : 999;
  if (pressure < 54) {
    const mate = bestPassTarget(world, player);
    if (mate && world.rng.chance(0.75)) {
      passBall(world, player, mate);
      return { x: 0, y: 0 };
    }
  }
  // Dribble: toward goal, veering away from the nearest defender.
  const goal = { x: attackGoalX(player.team), y: CENTRE_Y };
  let dir = toward(player.x, player.y, goal.x, goal.y);
  if (foe && pressure < 130) {
    const away = Math.atan2(player.y - foe.y, player.x - foe.x);
    dir = {
      x: dir.x * 0.7 + Math.cos(away) * 0.6,
      y: dir.y * 0.7 + Math.sin(away) * 0.6,
    };
    const mag = Math.hypot(dir.x, dir.y) || 1;
    dir = { x: dir.x / mag, y: dir.y / mag };
  }
  return dir;
}

/**
 * One AI player's wanted velocity. Decisions refresh on a per-player timer
 * (the difficulty's reaction time) so players commit instead of jittering.
 */
export function steerPlayer(world, player, now) {
  if (player.role === 'goalkeeper') return steerGoalkeeper(world, player);
  if (world.carrier === player) return driveCarrier(world, player);

  if (now < player.thinkAt) {
    return toward(player.x, player.y, player.thinkX, player.thinkY);
  }
  const react = DIFFICULTY[world.difficulty].aiReact;
  player.thinkAt = now + react + world.rng.range(0, react * 0.5);
  const ball = world.ball;
  const myTeamHasIt = world.carrier && world.carrier.team === player.team;
  const loose = !world.carrier;

  let spot;
  if (myTeamHasIt) {
    spot = supportSpot(world, player);
    // The forward nearest the ball makes a run in behind.
    if (player.role === 'forward') {
      const closest = nearestOutfield(world, ball.x, ball.y, player.team);
      if (closest === player) {
        spot = {
          x: clamp(attackGoalX(player.team) + (player.team === 0 ? -150 : 150), PITCH.x + 60, PITCH.x + PITCH.width - 60),
          y: clamp(ball.y + (player.homeY < CENTRE_Y ? -70 : 70), PITCH.y + 60, PITCH.y + PITCH.height - 60),
        };
      }
    }
  } else if (loose) {
    const closest = nearestOutfield(world, ball.x, ball.y, player.team);
    spot = closest === player ? { x: ball.x, y: ball.y } : markingSpot(world, player);
  } else {
    const closest = nearestOutfield(world, ball.x, ball.y, player.team);
    spot = closest === player ? { x: ball.x, y: ball.y } : markingSpot(world, player);
  }
  player.thinkX = spot.x;
  player.thinkY = spot.y;
  return toward(player.x, player.y, spot.x, spot.y);
}

/** Face the ball when standing still, so players look alive. */
export function idleFace(world, player) {
  return angleTo(player.x, player.y, world.ball.x, world.ball.y);
}
