// Golden Hour Cup — configuration: pitch, teams, timing, colours.
// Every number the game balances on lives here, so tuning is one file.
export const CANVAS = { width: 1280, height: 720 };

// The pitch sits inside the stands; the top strip holds the scoreboard.
export const PITCH = {
  x: 64, y: 96, width: 1152, height: 552,
  goalDepth: 26, goalMouth: 150,
  lineWidth: 3,
};

export const MATCH = {
  // A full match lasts two real minutes, shown as a 90-minute clock.
  lengthSeconds: 120,
  fullMinutes: 90,
  goalCelebrationSeconds: 2.6,
  kickoffPauseSeconds: 0.9,
  throwInPauseSeconds: 0.9,
  cornerPauseSeconds: 1.1,
};

export const BALL = {
  radius: 8,
  // Exponential damping per second: a hard shot still travels, a tap dies.
  friction: 0.62,
  maxSpeed: 920,
  dribbleGap: 15,
  // A player can trap the ball only while it is slower than this.
  trapSpeed: 430,
};

export const PLAYER = {
  radius: 13,
  humanSpeed: 252,
  sprintSpeed: 318,
  aiSpeed: 216,
  gkSpeed: 238,
  staminaMax: 100,
  sprintDrain: 34,
  staminaRegen: 22,
  kickCooldown: 0.35,
  tackleCooldown: 0.9,
  tackleRange: 30,
  // How far a pass leads its receiver.
  passLead: 0.32,
  shotMinPower: 420,
  shotMaxPower: 880,
  shotChargeSeconds: 0.85,
};

export const TEAMS = [
  {
    id: 'rovers',
    name: 'Sunset Rovers',
    short: 'SUN',
    colour: '#f2a33c',
    dark: '#b96a12',
    kit: '#f6b73c',
    trim: '#7a2d12',
    attackRight: true,
    players: [
      { name: 'Ada Okafor', number: 1, role: 'goalkeeper' },
      { name: 'Bram Hale', number: 4, role: 'defender' },
      { name: 'Cleo Marsh', number: 2, role: 'defender' },
      { name: 'Dara Quinn', number: 7, role: 'forward' },
      { name: 'Ellis Vane', number: 9, role: 'forward' },
    ],
  },
  {
    id: 'harbour',
    name: 'Harbour Athletic',
    short: 'HAR',
    colour: '#2ec4b6',
    dark: '#0f766e',
    kit: '#2ec4b6',
    trim: '#083344',
    attackRight: false,
    players: [
      { name: 'Kai Mercer', number: 1, role: 'goalkeeper' },
      { name: 'Lena Frost', number: 5, role: 'defender' },
      { name: 'Milo Trent', number: 3, role: 'defender' },
      { name: 'Nadia Cole', number: 10, role: 'forward' },
      { name: 'Owen Slate', number: 11, role: 'forward' },
    ],
  },
];

export const DIFFICULTY = {
  friendly: { label: 'Friendly', aiSpeed: 186, aiReact: 0.55, gkReach: 0.8, blurb: 'A gentle kickabout' },
  league: { label: 'League', aiSpeed: 216, aiReact: 0.35, gkReach: 1.0, blurb: 'A proper contest' },
  cup: { label: 'Cup Final', aiSpeed: 238, aiReact: 0.18, gkReach: 1.15, blurb: 'No mercy under the lights' },
};

// Sunset palette for the stadium around the pitch.
export const STADIUM = {
  skyTop: '#2b1055',
  skyMid: '#7597de',
  skyLow: '#f7b733',
  stand: '#1d2340',
  standRoof: '#141830',
  crowdDots: ['#f6d365', '#fda085', '#a8edea', '#fcb69f', '#e0c3fc', '#ffecd2'],
  floodlight: '#fff7cc',
};
