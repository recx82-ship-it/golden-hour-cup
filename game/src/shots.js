// Golden Hour Cup — the screenshot scenes behind ?shot=kickoff|attack|goal|
// fulltime. Each one plays the real rules forward from a fresh world for a
// fixed number of steps, steered by the game's own AI (or a short scripted
// drive), so every frame is what a real match looks like and the same seed
// always gives the same frame.
import { PITCH } from './config.js';
import { EVENT_GOAL, STEP, createWorld, kickBall, placeForKickoff, stepWorld } from './world.js';
import { steerPlayer } from './ai.js';

const CENTRE_X = PITCH.x + PITCH.width / 2;
const CENTRE_Y = PITCH.y + PITCH.height / 2;
const SAMPLE = STEP;

/** Drive every player with the game's own AI (attract mode). */
function aiDrive(world) {
  return (player) => steerPlayer(world, player, world.time);
}

/** Step the world N fixed steps with the given driver. */
function playFor(world, seconds, drive) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, drive);
  }
}

/** Put a player somewhere and stop them, for a staged scene. */
function place(player, x, y) {
  player.x = x;
  player.y = y;
  player.vx = 0;
  player.vy = 0;
}

function byRole(world, teamIndex, role, slot = 0) {
  const found = world.players.filter((p) => p.team === teamIndex && p.role === role);
  return found[slot] || found[0];
}

/**
 * Stage the named scene on a fresh world and return the screen to show.
 * The world is left frozen at the staged moment: the shell renders one
 * frame of it for the screenshot.
 */
export function stageShot(name, seed, difficulty = 'league') {
  const world = createWorld(seed, difficulty);
  world.screen = 'play';

  if (name === 'attack') {
    // A Rovers forward has beaten the midfield and is driving at the
    // Harbour box; the defence is scrambling back. Freeze mid-dribble.
    placeForKickoff(world, 0);
    world.phase = 'play';
    world.phaseTimer = 0;
    world.time = 47.3;
    const striker = byRole(world, 0, 'forward', 1);
    const support = byRole(world, 0, 'forward', 0);
    const defender = byRole(world, 1, 'defender', 0);
    const defender2 = byRole(world, 1, 'defender', 1);
    const keeper = byRole(world, 1, 'goalkeeper');
    place(striker, PITCH.x + PITCH.width - 430, CENTRE_Y - 46);
    place(support, PITCH.x + PITCH.width - 560, CENTRE_Y + 120);
    place(defender, PITCH.x + PITCH.width - 330, CENTRE_Y + 40);
    place(defender2, PITCH.x + PITCH.width - 250, CENTRE_Y - 110);
    place(keeper, PITCH.x + PITCH.width - 24, CENTRE_Y + 34);
    place(byRole(world, 0, 'defender', 0), PITCH.x + PITCH.width * 0.45, CENTRE_Y - 150);
    place(byRole(world, 0, 'defender', 1), PITCH.x + PITCH.width * 0.45, CENTRE_Y + 150);
    place(byRole(world, 1, 'forward', 0), PITCH.x + PITCH.width * 0.55, CENTRE_Y - 90);
    place(byRole(world, 1, 'forward', 1), PITCH.x + PITCH.width * 0.52, CENTRE_Y + 110);
    world.ball.x = striker.x + 26;
    world.ball.y = striker.y + 8;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.carrier = striker;
    world.lastTouch = 0;
    world.score = [1, 0];
    world.scorers[0].push({ name: 'Dara Quinn', minute: 23 });
    // The striker dribbles at goal without shooting; everyone else plays
    // the real AI, so the defence genuinely closes in. Freeze early, while
    // the striker still has the ball at their feet.
    const drive = (player) => {
      if (player === striker) {
        return { x: 0.94, y: 0.34, sprint: false };
      }
      return steerPlayer(world, player, world.time);
    };
    playFor(world, 0.7, drive);
    return world;
  }

  if (name === 'goal') {
    // A penalty-box finish: the striker is 170px out, the keeper is drawn
    // a step toward the near post, and the shot goes to the far corner.
    placeForKickoff(world, 0);
    world.phase = 'play';
    world.phaseTimer = 0;
    world.time = 68.4;
    const striker = byRole(world, 0, 'forward', 1);
    const keeper = byRole(world, 1, 'goalkeeper');
    const defender = byRole(world, 1, 'defender', 0);
    place(striker, PITCH.x + PITCH.width - 190, CENTRE_Y - 26);
    place(keeper, PITCH.x + PITCH.width - 22, CENTRE_Y + 46);
    place(defender, PITCH.x + PITCH.width - 260, CENTRE_Y + 96);
    place(byRole(world, 0, 'forward', 0), PITCH.x + PITCH.width - 320, CENTRE_Y + 130);
    place(byRole(world, 1, 'forward', 0), PITCH.x + PITCH.width * 0.6, CENTRE_Y - 120);
    place(byRole(world, 1, 'forward', 1), PITCH.x + PITCH.width * 0.58, CENTRE_Y + 140);
    world.ball.x = striker.x + 24;
    world.ball.y = striker.y + 6;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.carrier = striker;
    world.lastTouch = 0;
    world.score = [1, 1];
    world.scorers[0].push({ name: 'Dara Quinn', minute: 23 });
    world.scorers[1].push({ name: 'Nadia Cole', minute: 41 });
    // One scripted strike at the far corner, then let the world run until
    // the goal is given and the banner is halfway through.
    const targetY = CENTRE_Y - PITCH.goalMouth / 2 + 14;
    kickBall(world, striker, PITCH.x + PITCH.width, targetY, 840, 60);
    world.stats.shots[0] += 1;
    world.stats.onTarget[0] += 1;
    const drive = aiDrive(world);
    let goalSeen = false;
    for (let i = 0; i < Math.round(3 / SAMPLE); i += 1) {
      const events = stepWorld(world, drive);
      if (events.some((e) => e.type === EVENT_GOAL)) {
        goalSeen = true;
        break;
      }
    }
    if (goalSeen) {
      playFor(world, 0.9, drive);
      // Hold the banner mid-flight for the screenshot.
      if (world.goalBanner) world.goalBanner.timer = 1.7;
    }
    return world;
  }

  if (name === 'fulltime') {
    // A 3–2 classic, settled in the last minute: run the clock out.
    placeForKickoff(world, 0);
    world.phase = 'play';
    world.phaseTimer = 0;
    world.time = MATCH_LENGTH_MINUS_HALF;
    world.score = [3, 2];
    world.scorers[0] = [
      { name: 'Dara Quinn', minute: 23 },
      { name: 'Ellis Vane', minute: 57 },
      { name: 'Dara Quinn', minute: 88 },
    ];
    world.scorers[1] = [
      { name: 'Nadia Cole', minute: 41 },
      { name: 'Owen Slate', minute: 74 },
    ];
    world.stats.shots = [14, 11];
    world.stats.onTarget = [7, 5];
    world.stats.corners = [5, 3];
    world.stats.possession = [68, 52];
    const drive = aiDrive(world);
    playFor(world, 1.2, drive);
    return world;
  }

  // Default: the kickoff scene — the title over a live, self-playing pitch.
  const drive = aiDrive(world);
  world.screen = 'play';
  playFor(world, 5, drive);
  world.screen = 'title';
  world.time = 0;
  return world;
}

// Half a second before the whistle, so the full-time scene ends the match.
const MATCH_LENGTH_MINUS_HALF = 119.5;
