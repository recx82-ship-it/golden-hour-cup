// Golden Hour Cup — everything the eye sees: the sunset stadium, the
// striped pitch, the players, the ball, the scoreboard, and every screen
// from the title to full time. One canvas, drawn fresh every frame.
import { BALL, CANVAS, DIFFICULTY, MATCH, PITCH, PLAYER, STADIUM, TEAMS } from './config.js';
import { clamp, makeRandom } from './random.js';
import { matchMinute, timeLeft } from './world.js';

const CENTRE_X = PITCH.x + PITCH.width / 2;
const CENTRE_Y = PITCH.y + PITCH.height / 2;
const GOAL_TOP = PITCH.y + (PITCH.height - PITCH.goalMouth) / 2;
const GOAL_BOTTOM = GOAL_TOP + PITCH.goalMouth;

// Crowd dots are fixed for the life of the page, so the stands never flicker.
const crowdRandom = makeRandom(20261207);
const CROWD = [];
for (let i = 0; i < 900; i += 1) {
  const band = crowdRandom.pick(['top', 'left', 'right', 'bottom']);
  let x;
  let y;
  if (band === 'top') { x = crowdRandom.range(8, CANVAS.width - 8); y = crowdRandom.range(6, 62); }
  else if (band === 'bottom') { x = crowdRandom.range(8, CANVAS.width - 8); y = crowdRandom.range(656, 712); }
  else if (band === 'left') { x = crowdRandom.range(8, 56); y = crowdRandom.range(100, 644); }
  else { x = crowdRandom.range(1224, 1272); y = crowdRandom.range(100, 644); }
  CROWD.push({
    x, y,
    colour: crowdRandom.pick(STADIUM.crowdDots),
    size: crowdRandom.range(2.2, 4.2),
    phase: crowdRandom.range(0, Math.PI * 2),
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, colour, align = 'center', baseline = 'middle') {
  ctx.font = font;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}

/** The sunset sky and the stands that ring the pitch. */
export function drawStadium(ctx, time, cheer) {
  const sky = ctx.createLinearGradient(0, 0, 0, 96);
  sky.addColorStop(0, STADIUM.skyTop);
  sky.addColorStop(0.55, STADIUM.skyMid);
  sky.addColorStop(1, STADIUM.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);

  // Low sun, half-hidden behind the far stand.
  const sun = ctx.createRadialGradient(CANVAS.width / 2, 78, 4, CANVAS.width / 2, 78, 90);
  sun.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
  sun.addColorStop(0.4, 'rgba(255, 190, 90, 0.55)');
  sun.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(CANVAS.width / 2 - 100, 0, 200, 120);

  // Stands: dark bands with a roof line.
  ctx.fillStyle = STADIUM.stand;
  ctx.fillRect(0, 64, CANVAS.width, 32);
  ctx.fillRect(0, 648, CANVAS.width, 72);
  ctx.fillRect(0, 96, 64, 552);
  ctx.fillRect(1216, 96, 64, 552);
  ctx.fillStyle = STADIUM.standRoof;
  ctx.fillRect(0, 92, CANVAS.width, 4);
  ctx.fillRect(0, 648, CANVAS.width, 4);

  // The crowd: a speckle of dots, bouncing when a goal goes in.
  for (const dot of CROWD) {
    const bounce = cheer > 0 ? Math.abs(Math.sin(time * 9 + dot.phase)) * 5 * cheer : 0;
    ctx.fillStyle = dot.colour;
    ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(dot.phase));
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - bounce, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floodlights glow in the corners.
  for (const [lx, ly] of [[26, 22], [CANVAS.width - 26, 22], [26, 698], [CANVAS.width - 26, 698]]) {
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 46);
    glow.addColorStop(0, 'rgba(255, 247, 204, 0.9)');
    glow.addColorStop(1, 'rgba(255, 247, 204, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 48, ly - 48, 96, 96);
    ctx.fillStyle = '#fffbe8';
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The pitch: mowing stripes, lines, boxes, spots and the two goals. */
export function drawPitch(ctx) {
  const { x, y, width, height } = PITCH;
  // Mowing stripes.
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3da33d' : '#359436';
    ctx.fillRect(x + (width / 12) * i, y, width / 12 + 1, height);
  }
  // A soft vignette so the middle reads brighter than the edges.
  const shade = ctx.createRadialGradient(CENTRE_X, CENTRE_Y, 200, CENTRE_X, CENTRE_Y, 760);
  shade.addColorStop(0, 'rgba(255,255,255,0.06)');
  shade.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = shade;
  ctx.fillRect(x, y, width, height);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = PITCH.lineWidth;
  ctx.strokeRect(x, y, width, height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(CENTRE_X, y);
  ctx.lineTo(CENTRE_X, y + height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTRE_X, CENTRE_Y, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(CENTRE_X, CENTRE_Y, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(side === 0 ? x : x + width - 168, CENTRE_Y - 132, 168, 264);
    ctx.strokeRect(side === 0 ? x : x + width - 64, CENTRE_Y - 76, 64, 152);
    ctx.beginPath();
    ctx.arc(gx + dir * 118, CENTRE_Y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs: a quarter circle inside each corner of the pitch.
    const corners = [
      { x, y, from: 0, to: Math.PI / 2 },
      { x: x + width, y, from: Math.PI / 2, to: Math.PI },
      { x, y: y + height, from: -Math.PI / 2, to: 0 },
      { x: x + width, y: y + height, from: Math.PI, to: (Math.PI * 3) / 2 },
    ];
    for (const corner of corners) {
      ctx.beginPath();
      ctx.arc(corner.x, corner.y, 12, corner.from, corner.to);
      ctx.stroke();
    }
  }

  // Goals: white frames with a net behind the line.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + width;
    const depth = side === 0 ? -PITCH.goalDepth : PITCH.goalDepth;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(side === 0 ? gx + depth : gx, GOAL_TOP, PITCH.goalDepth, PITCH.goalMouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 4;
    ctx.strokeRect(side === 0 ? gx + depth : gx, GOAL_TOP, PITCH.goalDepth, PITCH.goalMouth);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      const ny = GOAL_TOP + (PITCH.goalMouth / 5) * i;
      ctx.beginPath();
      ctx.moveTo(side === 0 ? gx + depth : gx, ny);
      ctx.lineTo(gx, ny);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i += 1) {
      const nx = gx + (depth / 3) * i;
      ctx.beginPath();
      ctx.moveTo(nx, GOAL_TOP);
      ctx.lineTo(nx, GOAL_BOTTOM);
      ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    for (const py of [GOAL_TOP, GOAL_BOTTOM]) {
      ctx.beginPath();
      ctx.arc(gx, py, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** One player: shadow, kit circle, number, facing tick, control ring. */
function drawPlayer(ctx, player, time) {
  const team = TEAMS[player.team];
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + 9, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // A diving keeper stretches toward the ball.
  const stretch = player.dive > 0 ? 1.35 : 1;
  ctx.save();
  ctx.translate(player.x, player.y);
  if (player.dive > 0) ctx.rotate(player.face);
  ctx.scale(stretch, 1 / Math.sqrt(stretch));
  ctx.fillStyle = team.kit;
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(PLAYER.radius + 6, 0);
  ctx.stroke();
  ctx.restore();

  // Shirt number, upright whatever the dive.
  text(ctx, String(player.number), player.x, player.y + 0.5, '700 13px system-ui, sans-serif', team.trim);
  if (player.role === 'goalkeeper') {
    text(ctx, 'GK', player.x, player.y - PLAYER.radius - 9, '700 9px system-ui, sans-serif', 'rgba(255,255,255,0.85)');
  }

  if (player.controlled) {
    const pulse = 3 + Math.sin(time * 6) * 1.2;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER.radius + 6 + pulse * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    // Arrow above the controlled player.
    const bob = Math.sin(time * 6) * 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER.radius - 16 + bob);
    ctx.lineTo(player.x - 6, player.y - PLAYER.radius - 26 + bob);
    ctx.lineTo(player.x + 6, player.y - PLAYER.radius - 26 + bob);
    ctx.closePath();
    ctx.fill();
    text(ctx, player.name.split(' ')[0].toUpperCase(), player.x, player.y - PLAYER.radius - 32 + bob, '700 10px system-ui, sans-serif', '#ffffff');
  }
}

/** The ball: a white sphere with a spin, a shadow that lags when it lifts. */
function drawBall(ctx, ball, time) {
  const heightScale = 1 + ball.z / 260;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 6, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const x = ball.x;
  const y = ball.y - ball.z * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, BALL.radius * heightScale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Spinning patches.
  const spin = time * 4 + ball.x * 0.02;
  ctx.fillStyle = '#1f2937';
  for (let i = 0; i < 3; i += 1) {
    const a = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 4.5 * heightScale, y + Math.sin(a) * 4.5 * heightScale, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The scoreboard pill at the top: teams, score, minute, countdown. */
export function drawScoreboard(ctx, world) {
  const cx = CANVAS.width / 2;
  const w = 420;
  const x = cx - w / 2;
  ctx.fillStyle = 'rgba(10, 14, 34, 0.92)';
  roundRect(ctx, x, 12, w, 52, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, 12, w, 52, 14);
  ctx.stroke();

  text(ctx, 'GOLDEN HOUR CUP', cx, 24, '700 10px system-ui, sans-serif', '#f7b733');
  const minute = matchMinute(world);
  const left = timeLeft(world);
  const clock = `${String(Math.floor(left / 60))}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  text(ctx, TEAMS[0].short, cx - 128, 48, '700 22px system-ui, sans-serif', TEAMS[0].colour, 'right');
  text(ctx, `${world.score[0]} — ${world.score[1]}`, cx, 48, '700 26px system-ui, sans-serif', '#ffffff');
  text(ctx, TEAMS[1].short, cx + 128, 48, '700 22px system-ui, sans-serif', TEAMS[1].colour, 'left');
  text(ctx, `${minute}'`, cx - 62, 48, '700 15px system-ui, sans-serif', '#ffffff', 'right');
  text(ctx, clock, cx + 62, 48, '600 13px system-ui, sans-serif', '#cbd5e1', 'left');
}

/** Bottom strip: hints, stamina, and the shot-power meter while charging. */
function drawBottomBar(ctx, world, chargeFraction, shooting) {
  // The title and full-time panels carry their own instructions; the strip
  // belongs to live play.
  if (world.screen !== 'play') return;
  const y = 668;
  if (shooting && chargeFraction > 0.02) {
    const w = 260;
    const x = CANVAS.width / 2 - w / 2;
    text(ctx, 'SHOT POWER', CANVAS.width / 2, y - 16, '700 10px system-ui, sans-serif', '#fde68a');
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    roundRect(ctx, x, y - 8, w, 12, 6);
    ctx.fill();
    const fill = ctx.createLinearGradient(x, 0, x + w, 0);
    fill.addColorStop(0, '#fde68a');
    fill.addColorStop(1, '#ef4444');
    ctx.fillStyle = fill;
    roundRect(ctx, x, y - 8, w * clamp(chargeFraction, 0, 1), 12, 6);
    ctx.fill();
    return;
  }
  const controlled = world.controlled;
  const stamina = controlled ? controlled.stamina : 100;
  const hints = 'WASD / Arrows move · Shift sprint · Space hold to shoot, release to fire · X pass · Click to shoot at the mouse · P pause · M mute';
  text(ctx, hints, CANVAS.width / 2, y + 4, '600 12px system-ui, sans-serif', 'rgba(255,255,255,0.75)');
  if (world.screen === 'play' && controlled) {
    const w = 130;
    const x = CANVAS.width / 2 - w / 2;
    text(ctx, 'STAMINA', CANVAS.width / 2 - w / 2 - 44, y + 22, '700 9px system-ui, sans-serif', '#cbd5e1', 'right');
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    roundRect(ctx, x, y + 16, w, 8, 4);
    ctx.fill();
    ctx.fillStyle = stamina > 30 ? '#4ade80' : '#f87171';
    roundRect(ctx, x, y + 16, w * (stamina / 100), 8, 4);
    ctx.fill();
  }
}

/** The dead-ball notice: who takes the throw-in, corner or goal kick. */
function drawDeadBallNotice(ctx, world) {
  if (world.phase !== 'deadball' || !world.deadball) return;
  const labels = { 'throw-in': 'Throw-in', corner: 'Corner', 'goal-kick': 'Goal kick' };
  const label = labels[world.deadball.kind] || 'Dead ball';
  const team = TEAMS[world.deadball.team];
  ctx.fillStyle = 'rgba(10, 14, 34, 0.85)';
  const msg = `${label} — ${team.name}`;
  const w = ctx.measureText(msg).width + 90;
  roundRect(ctx, CANVAS.width / 2 - w / 2, 600, w, 34, 17);
  ctx.fill();
  text(ctx, msg, CANVAS.width / 2, 618, '700 15px system-ui, sans-serif', '#ffffff');
}

/** The goal banner: a full-width flash with the scorer and the minute. */
function drawGoalBanner(ctx, world) {
  const banner = world.goalBanner;
  if (!banner) return;
  const team = TEAMS[banner.team];
  const progress = 1 - banner.timer / MATCH.goalCelebrationSeconds;
  const slide = progress < 0.15 ? (progress / 0.15) * 40 - 40 : 0;
  ctx.save();
  ctx.globalAlpha = clamp(1 - Math.max(0, progress - 0.85) / 0.15, 0, 1);
  ctx.fillStyle = team.colour;
  ctx.fillRect(0, 250 + slide, CANVAS.width, 120);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 366 + slide, CANVAS.width, 4);
  text(ctx, 'GOAL!', CANVAS.width / 2, 292 + slide, '900 64px system-ui, sans-serif', '#ffffff');
  text(
    ctx,
    `${banner.scorer} · ${team.name} · ${banner.minute}'`,
    CANVAS.width / 2, 342 + slide, '700 18px system-ui, sans-serif', 'rgba(255,255,255,0.92)',
  );
  ctx.restore();
}

export function titleButtons() {
  const buttons = [];
  const labels = ['friendly', 'league', 'cup'];
  labels.forEach((id, i) => {
    buttons.push({ id, x: 400 + i * 170, y: 430, w: 150, h: 52 });
  });
  buttons.push({ id: 'kickoff', x: 490, y: 512, w: 300, h: 60 });
  return buttons;
}

/** The title screen over a live, self-playing pitch. */
export function drawTitle(ctx, world, difficulty) {
  ctx.fillStyle = 'rgba(8, 10, 30, 0.62)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  text(ctx, 'GOLDEN HOUR CUP', CANVAS.width / 2, 150, '900 72px system-ui, sans-serif', '#ffffff');
  text(ctx, 'Five-a-side under the floodlights — first to the final whistle wins', CANVAS.width / 2, 196, '600 18px system-ui, sans-serif', '#fde68a');
  text(ctx, `${TEAMS[0].name}  vs  ${TEAMS[1].name}`, CANVAS.width / 2, 250, '700 24px system-ui, sans-serif', '#ffffff');
  text(ctx, 'Golden Hour Ground · 2-minute match · first whistle at 90', CANVAS.width / 2, 282, '600 14px system-ui, sans-serif', '#cbd5e1');

  text(ctx, 'CHOOSE YOUR CHALLENGE', CANVAS.width / 2, 408, '700 12px system-ui, sans-serif', '#f7b733');
  for (const button of titleButtons().slice(0, 3)) {
    const active = difficulty === button.id;
    const def = DIFFICULTY[button.id];
    ctx.fillStyle = active ? '#f7b733' : 'rgba(255,255,255,0.12)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 12);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffffff' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = active ? 2.5 : 1.5;
    roundRect(ctx, button.x, button.y, button.w, button.h, 12);
    ctx.stroke();
    text(ctx, def.label, button.x + button.w / 2, button.y + 20, '700 17px system-ui, sans-serif', active ? '#1f2937' : '#ffffff');
    text(ctx, def.blurb, button.x + button.w / 2, button.y + 40, '600 11px system-ui, sans-serif', active ? '#3f3f46' : '#cbd5e1');
  }

  const kickoff = titleButtons()[3];
  ctx.fillStyle = '#f7b733';
  roundRect(ctx, kickoff.x, kickoff.y, kickoff.w, kickoff.h, 14);
  ctx.fill();
  text(ctx, 'KICK OFF  ▶', kickoff.x + kickoff.w / 2, kickoff.y + 31, '800 22px system-ui, sans-serif', '#1f2937');
  text(ctx, 'WASD move · Shift sprint · Space shoot · X pass · Click to shoot at the mouse · P pause', CANVAS.width / 2, 610, '600 13px system-ui, sans-serif', 'rgba(255,255,255,0.8)');
  text(ctx, 'Press Enter or click Kick Off', CANVAS.width / 2, 636, '600 13px system-ui, sans-serif', 'rgba(255,255,255,0.6)');
}

/** The full-time panel: result, scorers, and the match stats. */
export function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(8, 10, 30, 0.72)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  const panel = { x: 340, y: 110, w: 600, h: 500 };
  ctx.fillStyle = '#101736';
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 18);
  ctx.fill();
  ctx.strokeStyle = '#f7b733';
  ctx.lineWidth = 2;
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 18);
  ctx.stroke();

  const headline = world.winner === null
    ? 'FULL TIME — HONOURS EVEN'
    : `FULL TIME — ${TEAMS[world.winner].name.toUpperCase()} WIN`;
  text(ctx, headline, CANVAS.width / 2, panel.y + 44, '800 26px system-ui, sans-serif', '#f7b733');
  text(
    ctx,
    `${TEAMS[0].name}  ${world.score[0]} — ${world.score[1]}  ${TEAMS[1].name}`,
    CANVAS.width / 2, panel.y + 92, '700 24px system-ui, sans-serif', '#ffffff',
  );

  let y = panel.y + 138;
  text(ctx, 'GOALS', CANVAS.width / 2, y, '700 12px system-ui, sans-serif', '#94a3b8');
  y += 26;
  const lines = [];
  [0, 1].forEach((teamIndex) => {
    for (const goal of world.scorers[teamIndex]) lines.push({ minute: goal.minute, text: `${goal.minute}'  ${goal.name} (${TEAMS[teamIndex].short})` });
  });
  lines.sort((a, b) => a.minute - b.minute);
  if (lines.length === 0) {
    text(ctx, 'No goals — a goalless draw under the lights', CANVAS.width / 2, y, '600 15px system-ui, sans-serif', '#cbd5e1');
    y += 26;
  } else {
    for (const line of lines) {
      text(ctx, line.text, CANVAS.width / 2, y, '600 15px system-ui, sans-serif', '#e2e8f0');
      y += 24;
    }
  }

  y += 18;
  text(ctx, 'MATCH STATS', CANVAS.width / 2, y, '700 12px system-ui, sans-serif', '#94a3b8');
  y += 28;
  const totalPossession = Math.max(1, world.stats.possession[0] + world.stats.possession[1]);
  const poss0 = Math.round((world.stats.possession[0] / totalPossession) * 100);
  const rows = [
    ['Shots', world.stats.shots[0], world.stats.shots[1]],
    ['On target', world.stats.onTarget[0], world.stats.onTarget[1]],
    ['Corners', world.stats.corners[0], world.stats.corners[1]],
    ['Possession', `${poss0}%`, `${100 - poss0}%`],
  ];
  for (const [label, a, b] of rows) {
    text(ctx, label, CANVAS.width / 2, y, '600 14px system-ui, sans-serif', '#94a3b8');
    text(ctx, String(a), CANVAS.width / 2 - 130, y, '700 15px system-ui, sans-serif', TEAMS[0].colour, 'right');
    text(ctx, String(b), CANVAS.width / 2 + 130, y, '700 15px system-ui, sans-serif', TEAMS[1].colour, 'left');
    y += 26;
  }
  text(ctx, 'Press Enter or click to play again', CANVAS.width / 2, panel.y + panel.h - 30, '600 14px system-ui, sans-serif', '#fde68a');
}

/** Pause overlay. */
export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 10, 30, 0.6)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  text(ctx, 'PAUSED', CANVAS.width / 2, CANVAS.height / 2 - 10, '900 56px system-ui, sans-serif', '#ffffff');
  text(ctx, 'Press P to resume', CANVAS.width / 2, CANVAS.height / 2 + 40, '600 16px system-ui, sans-serif', '#cbd5e1');
}

/** Aim line from the carrier toward the mouse while a shot is charging. */
function drawAim(ctx, world, mouse) {
  const carrier = world.carrier;
  if (!carrier || carrier.team !== 0 || !mouse.inside) return;
  const angle = Math.atan2(mouse.y - carrier.y, mouse.x - carrier.x);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(carrier.x + Math.cos(angle) * 24, carrier.y + Math.sin(angle) * 24);
  ctx.lineTo(carrier.x + Math.cos(angle) * 90, carrier.y + Math.sin(angle) * 90);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(mouse.x, mouse.y, 5, 0, Math.PI * 2);
  ctx.stroke();
}

/** Draw one whole frame for the current screen. */
export function drawFrame(ctx, world, view) {
  const { time, difficulty, mouse, chargeFraction, shooting } = view;
  const cheer = world.goalBanner ? 1 : 0;
  drawStadium(ctx, time, cheer);
  drawPitch(ctx);
  for (const player of world.players) drawPlayer(ctx, player, time);
  drawBall(ctx, world.ball, time);
  drawScoreboard(ctx, world);
  if (world.screen === 'play' && world.carrier && world.carrier.team === 0) {
    drawAim(ctx, world, mouse);
  }
  drawDeadBallNotice(ctx, world);
  drawGoalBanner(ctx, world);
  if (world.screen === 'title') drawTitle(ctx, world, difficulty);
  if (world.screen === 'fulltime') drawFullTime(ctx, world);
  if (world.paused) drawPaused(ctx);
  drawBottomBar(ctx, world, chargeFraction, shooting);
}
