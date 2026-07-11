import { FORMATIONS } from "./formations";
import { getRole } from "./roles";
import { clamp, SeededRandom } from "./rng";
import type {
  MatchEvent,
  MatchSnapshot,
  Player,
  SimPlayer,
  Squad,
  TeamSide,
  TeamStats,
  TeamTactics,
  Intention,
} from "./types";

const PITCH_LENGTH = 105;
const PITCH_WIDTH = 68;
// The match clock is compressed, while physical movement remains real-time at 20 Hz.
const CLOCK_STEP = 0.45;
const WORLD_STEP = 0.05;
const HEAT_COLS = 12;
const HEAT_ROWS = 8;

interface BallFlight {
  targetId?: string;
  targetX: number;
  targetY: number;
  fromTeam: TeamSide;
  passerId?: string;
  kind: "pass" | "cross" | "shot";
  apex: number;
  speed: number;
  totalDistance: number;
  xg: number;
  ticks: number;
  maxTicks: number;
  keeperAttempted?: boolean;
}

export function calculatePassBallSpeed(distanceInMetres: number, passing: number, longPassing: number, pressure = 0) {
  if (distanceInMetres < 10) return 10.5 + passing / 19 + Math.min(1.5, pressure * 0.35);
  if (distanceInMetres < 23) return 13 + passing / 13 + Math.min(2, pressure * 0.45);
  return 17 + longPassing / 10 + Math.min(2.5, pressure * 0.5);
}

export function calculateShotBallSpeed(distanceInMetres: number, finishing: number, technique: number, strength: number, header = false) {
  const techniquePower = finishing * 0.04 + technique * 0.025 + strength * 0.055;
  if (header) return 27 + techniquePower * 0.72;
  const drivenPower = clamp((distanceInMetres - 8) * 0.46, 0, 10.5);
  return 34 + techniquePower + drivenPower;
}

export function calculateShotAngleQuality(x: number, y: number, team: TeamSide) {
  const goalX = team === "home" ? 105 : 0;
  const nearPost = { x: goalX, y: 30.34 };
  const farPost = { x: goalX, y: 37.66 };
  const ax = nearPost.x - x;
  const ay = nearPost.y - y;
  const bx = farPost.x - x;
  const by = farPost.y - y;
  const denominator = Math.max(0.001, Math.hypot(ax, ay) * Math.hypot(bx, by));
  const angle = Math.acos(clamp((ax * bx + ay * by) / denominator, -1, 1));
  const centrality = clamp(1 - Math.abs(y - 34) / 30, 0.12, 1);
  return clamp(angle / 0.34, 0.04, 1) * centrality;
}

const emptyStats = (): TeamStats => ({
  possessionTicks: 0,
  shots: 0,
  shotsOnTarget: 0,
  xg: 0,
  passes: 0,
  completedPasses: 0,
  finalThirdEntries: 0,
  highRecoveries: 0,
  fouls: 0,
  corners: 0,
});

function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function normalizeAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function distanceToSegment(point: { x: number; y: number }, start: { x: number; y: number }, end: { x: number; y: number }) {
  const lengthSquared = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
  if (lengthSquared === 0) return distance(point, start);
  const t = clamp(((point.x - start.x) * (end.x - start.x) + (point.y - start.y) * (end.y - start.y)) / lengthSquared, 0, 1);
  return Math.hypot(point.x - (start.x + t * (end.x - start.x)), point.y - (start.y + t * (end.y - start.y)));
}

function projectionOnSegment(point: { x: number; y: number }, start: { x: number; y: number }, end: { x: number; y: number }) {
  const lengthSquared = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
  if (lengthSquared === 0) return 0;
  return ((point.x - start.x) * (end.x - start.x) + (point.y - start.y) * (end.y - start.y)) / lengthSquared;
}

function pitchBoundaryPenalty(point: { x: number; y: number }, wideRole = false) {
  const sidelineMargin = wideRole ? 3.5 : 7;
  const sidelineClearance = Math.min(point.y, PITCH_WIDTH - point.y);
  const endlineClearance = Math.min(point.x, PITCH_LENGTH - point.x);
  return Math.max(0, sidelineMargin - sidelineClearance) * (wideRole ? 2 : 4)
    + Math.max(0, 2.5 - endlineClearance) * 3;
}

function playerById(squad: Squad, id: string): Player {
  const player = squad.players.find((candidate) => candidate.id === id);
  if (!player) throw new Error(`Unknown player ${id}`);
  return player;
}

interface MovementSpeedInput {
  intention: Intention;
  pace: number;
  stamina: number;
  workRate: number;
  fatigue: number;
  distance: number;
  urgency?: number;
}

interface PassScoreInput {
  progress: number;
  passDistance: number;
  targetPressure: number;
  laneRisk: number;
  directness: number;
  carrierPressure: number;
  technicalFit: number;
}

/** Returns an intentional football movement speed in metres per second. */
export function calculateMovementSpeed(input: MovementSpeedInput) {
  const gaitSpeed: Record<Intention, number> = {
    hold: 0.9,
    support: 2.6,
    run: 5.7,
    press: 7,
    cover: 2.35,
    mark: 2.15,
    recover: 6.7,
    pass: 1.35,
    carry: 3.6,
    shoot: 2.1,
  };
  const intensity: Record<Intention, number> = {
    hold: 0.15,
    support: 0.42,
    run: 0.86,
    press: 1,
    cover: 0.38,
    mark: 0.34,
    recover: 0.95,
    pass: 0.2,
    carry: 0.62,
    shoot: 0.3,
  };
  const effort = intensity[input.intention];
  const athleticFactor = 0.72 + input.pace / 180;
  const workRateFactor = 0.9 + input.workRate / 500;
  const staminaExposure = 1.22 - input.stamina * 0.004;
  const fatigueLoss = input.fatigue * staminaExposure * (0.002 + effort * 0.0052);
  const fatigueFactor = clamp(1 - fatigueLoss, effort > 0.8 ? 0.48 : 0.62, 1);
  const urgencyFactor = 1 + clamp(input.urgency ?? 0, -1, 1) * 0.12 * effort;
  const brakingDistance = input.intention === "press" || input.intention === "recover" ? 1.5 : 2.6;
  const approachFactor = clamp(input.distance / brakingDistance, 0.12, 1);
  return gaitSpeed[input.intention] * athleticFactor * workRateFactor * fatigueFactor * urgencyFactor * approachFactor;
}

export function calculatePassScore(input: PassScoreInput) {
  const preferredDistance = input.directness > 60 ? 20 : 13;
  const distanceFit = -Math.abs(input.passDistance - preferredDistance) * 0.16;
  const laneClarity = clamp(1 - input.laneRisk / 3, 0, 1);
  const progression = Math.max(0, input.progress) * (0.32 + input.directness / 210) * laneClarity;
  const isRecycle = input.progress < -1.5;
  const safetyAdvantage = Math.max(0, 2.4 - input.targetPressure) + Math.max(0, 1.25 - input.laneRisk) * 1.8;
  const recycleValue = isRecycle ? 0.5 + safetyAdvantage * 0.65 + input.carrierPressure * 0.85 : 0;
  const pressureRelief = input.carrierPressure > 2.5 && input.progress < 4 ? 5.5 : 0;
  const targetPressureCost = input.progress > 3 ? 2.15 : 2.7;
  const laneRiskCost = input.progress > 3 ? 3.8 : 5.5;
  return 20 + progression + distanceFit + recycleValue + pressureRelief + input.technicalFit
    - input.targetPressure * targetPressureCost - input.laneRisk * laneRiskCost;
}

export function calculateAttackingPassAdjustment(progress: number, inwardGain: number, pressure: number, advancedPossession: boolean) {
  if (!advancedPossession) return 0;
  const pressureRelief = clamp(1 - pressure / 5, 0.25, 1);
  const backwardPenalty = progress < -1.5 ? (7 + Math.abs(progress) * 0.65) * pressureRelief : 0;
  return Math.max(0, progress) * 0.42 + Math.max(0, inwardGain) * 0.38 - backwardPenalty;
}

export function calculatePassingLaneRisk(
  start: { x: number; y: number },
  end: { x: number; y: number },
  defenders: Array<{ x: number; y: number; anticipation: number }>,
) {
  return defenders.reduce((risk, defender) => {
    const projection = projectionOnSegment(defender, start, end);
    if (projection < 0.08 || projection > 0.94) return risk;
    const laneDistance = distanceToSegment(defender, start, end);
    if (laneDistance >= 3.6) return risk;
    const anticipation = defender.anticipation / 100;
    if (laneDistance < 1.45) return risk + 9 + anticipation * 3;
    return risk + (3.6 - laneDistance) / 2.15 * (0.9 + anticipation * 1.2);
  }, 0);
}

export class MatchSimulation {
  readonly snapshot: MatchSnapshot;
  private rng: SeededRandom;
  private home: Squad;
  private away: Squad;
  private actionTimer = 0;
  private noteTimer = 0;
  private aiReviewAt = 600;
  private halftimeHold = 0;
  private setPieceTicks = 0;
  private ballFlight?: BallFlight;
  private lastPossession: TeamSide = "home";
  private transitionTicks: Record<TeamSide, number> = { home: 0, away: 0 };
  private sprintDribbleTicks = new Map<string, number>();
  private carryCooldownTicks = new Map<string, number>();
  private keeperHoldTicks = new Map<string, number>();
  private markAssignments = new Map<string, string>();
  private carrierTurnTargets = new Map<string, number>();

  constructor(home: Squad, away: Squad, homeTactics: TeamTactics, awayTactics: TeamTactics, seed: string) {
    this.home = structuredClone(home);
    this.away = structuredClone(away);
    this.rng = new SeededRandom(`${seed}:match`);
    const players = [
      ...this.makeTeamPlayers(this.home, homeTactics, "home"),
      ...this.makeTeamPlayers(this.away, awayTactics, "away"),
    ];
    const owner = players.find((player) => player.team === "home" && player.roleId !== "shot-stopper") ?? players[0];
    owner.hasBall = true;
    this.snapshot = {
      id: `match-${Date.now().toString(36)}`,
      seed,
      clock: 0,
      status: "ready",
      score: { home: 0, away: 0 },
      possession: "home",
      phase: { home: "possession", away: "defending" },
      players,
      ball: { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id },
      events: [{ id: "kickoff-ready", minute: 0, type: "kickoff", team: "home", text: "Teams are set. The tactical plan is loaded.", importance: 1 }],
      stats: { home: emptyStats(), away: emptyStats() },
      homeTactics: structuredClone(homeTactics),
      awayTactics: this.createAiTactics(awayTactics),
      tacticalNotes: ["Both teams are holding their starting structures."],
    };
    this.prepareKickoff("home", "Teams are set. The tactical plan is loaded.", false);
  }

  private makeTeamPlayers(squad: Squad, tactics: TeamTactics, team: TeamSide): SimPlayer[] {
    return FORMATIONS[tactics.formation].map((slot, index) => {
      const playerId = squad.startingIds[index];
      const assignment = Object.values(tactics.assignments).find((item) => item.playerId === playerId) ?? Object.values(tactics.assignments)[index];
      const x = team === "home" ? slot.x : PITCH_LENGTH - slot.x;
      return {
        id: playerId,
        team,
        x,
        y: slot.y,
        vx: 0,
        vy: 0,
        targetX: x,
        targetY: slot.y,
        facing: team === "home" ? 0 : Math.PI,
        fatigue: 0,
        confidence: 0,
        yellow: false,
        red: false,
        injured: false,
        hasBall: false,
        intention: "hold",
        roleId: assignment?.roleId ?? "box-to-box",
        duty: assignment?.duty ?? "support",
        rating: 6.5,
        touches: 0,
        passes: 0,
        completedPasses: 0,
        shots: 0,
        tackles: 0,
        heat: new Array(HEAT_COLS * HEAT_ROWS).fill(0),
      };
    });
  }

  private createAiTactics(source: TeamTactics): TeamTactics {
    return {
      ...structuredClone(source),
      mentality: 47,
      width: 48,
      tempo: 51,
      directness: 53,
      defensiveLine: 49,
      pressing: 55,
      buildUp: "mixed",
    };
  }

  play() {
    if (this.snapshot.status === "finished") return;
    this.snapshot.status = "playing";
    if (this.snapshot.clock === 0) this.addEvent("kickoff", "home", undefined, "Kickoff. The match plan is now live.", 2);
  }

  pause() {
    if (this.snapshot.status === "playing") this.snapshot.status = "paused";
  }

  updateHomeTactics(tactics: TeamTactics) {
    this.snapshot.homeTactics = structuredClone(tactics);
    this.syncAssignments("home", tactics);
    this.addEvent("tactical", "home", undefined, "Sideline instructions changed.", 2);
    this.snapshot.tacticalNotes = this.analyzeTactics();
  }

  substitute(outId: string, inId: string) {
    const outgoing = this.snapshot.players.find((player) => player.id === outId && player.team === "home");
    if (!outgoing || outgoing.red) return;
    const incoming = this.home.players.find((player) => player.id === inId);
    if (!incoming || this.snapshot.players.some((player) => player.id === inId)) return;
    const index = this.snapshot.players.indexOf(outgoing);
    const replacement: SimPlayer = {
      ...outgoing,
      id: incoming.id,
      fatigue: 0,
      confidence: 0,
      yellow: false,
      injured: false,
      hasBall: false,
      rating: 6.5,
      touches: 0,
      passes: 0,
      completedPasses: 0,
      shots: 0,
      tackles: 0,
      heat: new Array(HEAT_COLS * HEAT_ROWS).fill(0),
    };
    this.snapshot.players[index] = replacement;
    this.addEvent("substitution", "home", incoming.id, `${incoming.lastName} replaces ${this.nameFor(outId)}.`, 2);
  }

  step(multiplier = 1): MatchSnapshot {
    if (this.snapshot.status !== "playing") return this.copySnapshot();
    for (let i = 0; i < multiplier; i += 1) this.singleStep();
    return this.copySnapshot();
  }

  private singleStep() {
    if (this.snapshot.status !== "playing") return;
    this.snapshot.clock += CLOCK_STEP;
    if (this.snapshot.clock >= 2700 && this.snapshot.clock < 2704 && this.halftimeHold === 0) {
      this.halftimeHold = 1;
      this.addEvent("tactical", undefined, undefined, "Half-time. Both managers reassess the match.", 2);
      this.snapshot.tacticalNotes = this.analyzeTactics();
    }
    if (this.halftimeHold > 0 && this.halftimeHold < 45) {
      this.halftimeHold += 1;
      return;
    }
    if (this.halftimeHold >= 45) {
      this.halftimeHold = -1;
      this.prepareKickoff("away", "Second-half kickoff.");
    }
    if (this.snapshot.clock >= 5400) {
      this.snapshot.clock = 5400;
      this.snapshot.status = "finished";
      this.addEvent("full-time", undefined, undefined, "Full-time. The tactical record is ready for review.", 3);
      this.snapshot.tacticalNotes = this.analyzeTactics();
      return;
    }

    this.snapshot.stats[this.snapshot.possession].possessionTicks += 1;
    const previousBallX = this.snapshot.ball.x;
    const previousPossession = this.snapshot.possession;
    for (const [playerId, ticks] of this.sprintDribbleTicks) {
      if (ticks <= 1) this.sprintDribbleTicks.delete(playerId);
      else this.sprintDribbleTicks.set(playerId, ticks - 1);
    }
    for (const [playerId, ticks] of this.carryCooldownTicks) {
      if (ticks <= 1) {
        this.carryCooldownTicks.delete(playerId);
      }
      else this.carryCooldownTicks.set(playerId, ticks - 1);
    }
    for (const [playerId, ticks] of this.keeperHoldTicks) {
      if (ticks <= 1) this.keeperHoldTicks.delete(playerId);
      else this.keeperHoldTicks.set(playerId, ticks - 1);
    }
    this.updatePhases();
    this.updateTargets();
    this.movePlayers();
    this.updateBall();
    this.applyPressureAndTackles();
    if (this.snapshot.possession === previousPossession) this.recordFinalThirdEntry(previousPossession, previousBallX, this.snapshot.ball.x);
    this.actionTimer -= WORLD_STEP;
    if (this.actionTimer <= 0 && this.snapshot.ball.ownerId && !this.carrierTurnTargets.has(this.snapshot.ball.ownerId)) this.chooseBallAction();
    this.updateFatigueAndHeat();
    this.reviewAi();
    this.noteTimer -= CLOCK_STEP;
    if (this.noteTimer <= 0) {
      this.snapshot.tacticalNotes = this.analyzeTactics();
      this.noteTimer = 120;
    }
  }

  private updatePhases() {
    if (this.setPieceTicks > 0) {
      this.snapshot.phase.home = "set-piece";
      this.snapshot.phase.away = "set-piece";
      this.setPieceTicks -= 1;
      return;
    }
    const side = this.snapshot.possession;
    const changed = side !== this.lastPossession;
    const defendingSide = side === "home" ? "away" : "home";
    if (changed) {
      const attackingTactics = side === "home" ? this.snapshot.homeTactics : this.snapshot.awayTactics;
      const defendingTactics = defendingSide === "home" ? this.snapshot.homeTactics : this.snapshot.awayTactics;
      this.transitionTicks[side] = attackingTactics.counter ? 105 : 38;
      this.transitionTicks[defendingSide] = defendingTactics.counterPress ? 105 : 42;
      this.assignDefensiveMarks(defendingSide);
    }
    this.snapshot.phase[side] = this.transitionTicks[side] > 0 ? "attacking-transition" : "possession";
    this.snapshot.phase[defendingSide] = this.transitionTicks[defendingSide] > 0 ? "defensive-transition" : "defending";
    this.transitionTicks.home = Math.max(0, this.transitionTicks.home - 1);
    this.transitionTicks.away = Math.max(0, this.transitionTicks.away - 1);
    this.lastPossession = side;
  }

  private recordFinalThirdEntry(team: TeamSide, previousX: number, currentX: number) {
    const entered = team === "home" ? previousX <= 70 && currentX > 70 : previousX >= 35 && currentX < 35;
    if (entered) this.snapshot.stats[team].finalThirdEntries += 1;
  }

  private updateTargets() {
    for (const player of this.snapshot.players) if (!player.red) player.intention = "hold";
    const currentOwner = this.snapshot.players.find((player) => player.id === this.snapshot.ball.ownerId);
    const anticipatedCrashers = currentOwner ? this.crossCrashers(currentOwner) : [];
    for (const player of this.snapshot.players) {
      if (player.red) continue;
      const tactics = player.team === "home" ? this.snapshot.homeTactics : this.snapshot.awayTactics;
      const slotIndex = this.activeTeam(player.team).indexOf(player);
      const formationSlots = FORMATIONS[tactics.formation];
      const slot = formationSlots[Math.max(0, Math.min(slotIndex, formationSlots.length - 1))];
      const direction = player.team === "home" ? 1 : -1;
      const inPossession = this.snapshot.possession === player.team;
      const role = getRole(player.roleId);
      const ball = this.snapshot.ball;
      const position = this.dataFor(player).primaryPosition;
      const isGoalkeeper = position === "GK";
      const dutyDepth = player.duty === "attack" ? 3.5 : player.duty === "defend" ? -3 : 0;
      const longitudinal = clamp((slot.x - 19) / 61, 0, 1);
      const lateral = clamp((slot.y - 34) / 27, -1, 1);
      const ownGoalX = player.team === "home" ? 0 : PITCH_LENGTH;
      const dangerDistance = Math.hypot(ball.x - ownGoalX, ball.y - 34);
      const defendingBox = !inPossession && dangerDistance < 31;
      const blockLength = inPossession
        ? 30 + tactics.mentality * 0.065
        : defendingBox ? 21 + (100 - tactics.compactness) * 0.055 : 24 + (100 - tactics.compactness) * 0.08;
      const blockWidth = inPossession
        ? 44 + tactics.width * 0.16
        : defendingBox ? 29 + (100 - tactics.compactness) * 0.1 : 34 + (100 - tactics.compactness) * 0.12;
      const ballProgress = direction === 1 ? ball.x : PITCH_LENGTH - ball.x;
      const centerProgress = inPossession
        ? clamp(ballProgress - 1, 25, 82)
        : clamp(ballProgress - (9 + (55 - tactics.engagementLine) * 0.035), 20, 76);
      const blockCenterX = direction === 1 ? centerProgress : PITCH_LENGTH - centerProgress;
      const focusShift = tactics.focus === "left" ? -3.5 : tactics.focus === "right" ? 3.5 : 0;
      const blockCenterY = 34 + (ball.y - 34) * (inPossession ? 0.2 : 0.24) + focusShift;
      let targetX = blockCenterX + direction * ((longitudinal - 0.5) * blockLength + role.depth * 1.7 + dutyDepth);
      let targetY = blockCenterY + lateral * blockWidth * 0.5 + Math.sign(lateral) * role.width * 1.3;
      if (position === "DM" || position === "CM" || position === "AM") {
        const attackingStep = position === "DM" ? 3 : position === "CM" ? 5 : 4;
        const defensiveDrop = position === "DM" ? 4.5 : position === "CM" ? 5 : 3.5;
        targetX += direction * (inPossession ? attackingStep : -defensiveDrop);
      }
      if (inPossession && this.snapshot.phase[player.team] === "attacking-transition" && tactics.counter && !isGoalkeeper) {
        targetX += direction * (player.duty === "attack" ? 7 : player.duty === "support" ? 4.5 : 1.5);
      }
      const shapeTarget = { x: targetX, y: targetY };

      if (isGoalkeeper) {
        const facingShot = this.ballFlight?.kind === "shot" && this.ballFlight.fromTeam !== player.team;
        if (this.keeperHoldTicks.has(player.id)) {
          targetX = player.x;
          targetY = player.y;
          player.intention = "hold";
        } else if (facingShot) {
          targetX = player.team === "home" ? 1.1 : 103.9;
          targetY = this.ballFlight!.targetY;
          player.intention = "run";
        } else {
          const baseKeeperDepth = 3.5 + tactics.defensiveLine * 0.035;
          const possessionSweep = inPossession ? clamp((ballProgress - 45) * 0.24, 0, 10) : 0;
          const defensiveSweep = !inPossession && dangerDistance > 55 && player.roleId === "sweeper-keeper"
            ? clamp((dangerDistance - 55) * 0.08, 0, 2.5) : 0;
          const closeAttackDepth = clamp(1.15 + dangerDistance * 0.055, 1.5, 3.15);
          const keeperDepth = inPossession
            ? clamp(baseKeeperDepth + possessionSweep, 4.5, 18)
            : dangerDistance < 36 ? closeAttackDepth : clamp(baseKeeperDepth + defensiveSweep, 4.5, 8);
          targetX = player.team === "home" ? keeperDepth : PITCH_LENGTH - keeperDepth;
          targetY = 34 + (ball.y - 34) * 0.18;
          player.intention = "cover";
        }
      }

      if (!inPossession && !isGoalkeeper) {
        const pressDistance = distance(player, ball);
        const assignment = Object.values(tactics.assignments).find((item) => item.playerId === player.id);
        const individualPress = assignment?.instruction.pressing === "more" ? 1.25 : assignment?.instruction.pressing === "less" ? 0.7 : 1;
        const pressThreshold = 3.5 + tactics.pressing * 0.065 * role.press * individualPress;
        const zoneRadius = 7 + role.press * 2.5 + tactics.pressing * 0.025;
        const ballInZone = distance(shapeTarget, ball) < zoneRadius;
        const ballCarrier = this.snapshot.players.find((candidate) => candidate.id === this.snapshot.ball.ownerId);
        const defendersByBall = this.activeTeam(player.team)
          .filter((candidate) => this.dataFor(candidate).primaryPosition !== "GK")
          .sort((a, b) => ballCarrier ? this.interceptionTime(a, ballCarrier) - this.interceptionTime(b, ballCarrier) : distance(a, ball) - distance(b, ball));
        const dangerRank = defendersByBall.findIndex((candidate) => candidate.id === player.id);
        const emergencyPressure = defendingBox && dangerRank === 0 && pressDistance < 11;
        const responsibilityRange = assignment?.instruction.pressing === "less"
          ? 8 + tactics.pressing * 0.07
          : clamp(12 + tactics.pressing * 0.18 + (assignment?.instruction.pressing === "more" ? 3 : 0)
            + (this.snapshot.phase[player.team] === "defensive-transition" && tactics.counterPress ? 4 : 0), 12, PITCH_LENGTH / 4);
        const nearestResponsibility = dangerRank === 0 && pressDistance < responsibilityRange;
        const presserLimit = Math.ceil(1 + tactics.pressing / 45) + (this.snapshot.phase[player.team] === "defensive-transition" && tactics.counterPress ? 1 : 0);
        if ((nearestResponsibility || ballInZone && pressDistance < pressThreshold + 3 || emergencyPressure) && this.countPressers(player.team) < presserLimit) {
          const intercept = ballCarrier ? this.interceptionPoint(player, ballCarrier) : ball;
          targetX = intercept.x - direction * 0.35;
          targetY = intercept.y;
          player.intention = "press";
        } else {
          const assignedId = this.markAssignments.get(player.id);
          const assignedOpponent = this.snapshot.players.find((opponent) => opponent.id === assignedId && !opponent.red);
          const fallback = this.activeTeam(player.team === "home" ? "away" : "home")
            .filter((opponent) => this.dataFor(opponent).primaryPosition !== "GK")
            .map((opponent) => ({ opponent, gap: Math.hypot(opponent.x - targetX, opponent.y - targetY) }))
            .sort((a, b) => a.gap - b.gap)[0];
          const mark = assignedOpponent ? { opponent: assignedOpponent, gap: Math.hypot(assignedOpponent.x - targetX, assignedOpponent.y - targetY) } : fallback;
          if (mark && mark.gap < 17) {
            targetX = targetX * 0.46 + (mark.opponent.x - direction * 1.2) * 0.54;
            targetY = targetY * 0.46 + mark.opponent.y * 0.54;
            player.intention = "mark";
          } else player.intention = pressDistance < 14 ? "cover" : "hold";
        }
        if (defendingBox && dangerRank === 1 && player.intention !== "press") {
          const coverDepth = 4.3;
          targetX = ball.x - direction * coverDepth;
          targetY = ball.y * 0.58 + 34 * 0.42;
          player.intention = "cover";
        }
        const wrongSideOfBall = (player.x - ball.x) * direction > 4;
        const needsRetreat = (targetX - player.x) * direction < -2;
        if (this.snapshot.phase[player.team] === "defensive-transition" && (wrongSideOfBall || needsRetreat) && player.intention !== "press") {
          targetX = targetX * 0.45 + (ball.x - direction * (5 + longitudinal * 7)) * 0.55;
          targetY = targetY * 0.55 + ball.y * 0.45;
          player.intention = "recover";
        }
        const shapeError = distance(player, shapeTarget);
        const markHasBrokenShape = player.intention === "mark" && shapeError > 16;
        if ((shapeError > 8 && player.intention !== "press" && player.intention !== "mark" || markHasBrokenShape) && !(defendingBox && dangerRank === 1)) {
          targetX = shapeTarget.x;
          targetY = shapeTarget.y;
          player.intention = "recover";
        }
      } else if (player.hasBall) {
        if (this.carrierTurnTargets.has(player.id)) {
          targetX = player.x;
          targetY = player.y;
          player.intention = "hold";
        } else if (this.carryCooldownTicks.has(player.id)) {
          targetX = player.targetX;
          targetY = player.targetY;
        } else {
          targetX = clamp(player.x + direction * (3 + tactics.tempo * 0.025), 3, 102);
          targetY = player.y + (34 - player.y) * 0.05;
        }
        player.intention = this.sprintDribbleTicks.has(player.id) ? "run" : "carry";
      } else if (!isGoalkeeper) {
        const assignment = Object.values(tactics.assignments).find((item) => item.playerId === player.id);
        const runMore = assignment?.instruction.forwardRuns === "more" ? 4 : assignment?.instruction.forwardRuns === "less" ? -3 : 0;
        targetX += direction * runMore;
        if (assignment?.instruction.movement === "roam") targetY += Math.sin(this.snapshot.clock * 0.015 + slotIndex) * 3.5;
        player.intention = dutyDepth > 0 ? "run" : "support";
        if ((targetX - player.x) * direction > 3.5) player.intention = "run";

        const owner = currentOwner;
        if (owner?.team === player.team) {
          const support = this.activeTeam(player.team)
            .filter((candidate) => candidate.id !== owner.id && this.dataFor(candidate).primaryPosition !== "GK")
            .sort((a, b) => distance(a, owner) - distance(b, owner));
          const supportRank = support.findIndex((candidate) => candidate.id === player.id);
          if (supportRank >= 0 && (supportRank < 4 || supportRank >= 6)) {
            const supportPoint = this.bestSupportPosition(player, owner, { x: targetX, y: targetY });
            targetX = supportPoint.x;
            targetY = supportPoint.y;
            player.intention = supportPoint.progress > 4 ? "run" : "support";
          } else if (supportRank >= 4 && supportRank < 6 && player.duty !== "defend" && this.dataFor(player).attributes.offBall > 42) {
            const runPoint = this.bestOffBallRunPosition(player, owner, { x: targetX, y: targetY });
            if (runPoint.space > 5 && distance(runPoint, owner) > 12) {
              targetX = runPoint.x;
              targetY = runPoint.y;
              player.intention = "run";
            }
          }
          const crasherIndex = anticipatedCrashers.findIndex((candidate) => candidate.id === player.id);
          if (crasherIndex >= 0) {
            const direction = player.team === "home" ? 1 : -1;
            targetX = player.team === "home" ? [99, 97, 100.5][crasherIndex] ?? 99 : [6, 8, 4.5][crasherIndex] ?? 6;
            targetY = [34, 29, 39][crasherIndex] ?? 34;
            targetX += direction * (player.duty === "attack" ? 2 : 0);
            player.intention = "run";
          }
        }

        if (this.ballFlight?.targetId === player.id && this.ballFlight.kind !== "shot") {
          targetX = this.ballFlight.targetX;
          targetY = this.ballFlight.targetY;
          player.intention = "support";
        }
      }

      player.targetX = clamp(targetX, 1.5, 103.5);
      player.targetY = clamp(targetY, 1.5, 66.5);
    }
    this.separateOffBallTargets("home");
    this.separateOffBallTargets("away");
    if (!this.snapshot.ball.ownerId && !this.ballFlight) {
      this.snapshot.players.filter((player) => !player.red)
        .sort((a, b) => distance(a, this.snapshot.ball) - distance(b, this.snapshot.ball))
        .slice(0, 2)
        .forEach((player, index) => {
          player.targetX = this.snapshot.ball.x;
          player.targetY = this.snapshot.ball.y;
          player.intention = index === 0 ? "run" : "support";
        });
    }
  }

  private separateOffBallTargets(team: TeamSide) {
    if (this.snapshot.possession !== team) return;
    const ownerId = this.snapshot.ball.ownerId;
    const players = this.activeTeam(team).filter((player) => player.id !== ownerId && this.dataFor(player).primaryPosition !== "GK");
    for (let iteration = 0; iteration < 3; iteration += 1) {
      for (let firstIndex = 0; firstIndex < players.length; firstIndex += 1) {
        for (let secondIndex = firstIndex + 1; secondIndex < players.length; secondIndex += 1) {
          const first = players[firstIndex];
          const second = players[secondIndex];
          const gapX = first.targetX - second.targetX;
          const gapY = first.targetY - second.targetY;
          const gap = Math.hypot(gapX, gapY);
          if (gap >= 6.5) continue;
          const side = Math.abs(gapY) > 0.1 ? Math.sign(gapY) : first.y <= second.y ? -1 : 1;
          const adjustment = (6.5 - gap) * 0.55;
          first.targetY = clamp(first.targetY + side * adjustment, 1.5, 66.5);
          second.targetY = clamp(second.targetY - side * adjustment, 1.5, 66.5);
          if (Math.abs(gapY) < 1.5) {
            const direction = team === "home" ? 1 : -1;
            first.targetX = clamp(first.targetX + direction * adjustment * 0.25, 1.5, 103.5);
            second.targetX = clamp(second.targetX - direction * adjustment * 0.25, 1.5, 103.5);
          }
        }
      }
    }
  }

  private countPressers(team: TeamSide) {
    return this.snapshot.players.filter((player) => player.team === team && player.intention === "press").length;
  }

  private assignDefensiveMarks(team: TeamSide) {
    const opponents = this.activeTeam(team === "home" ? "away" : "home").filter((player) => this.dataFor(player).primaryPosition !== "GK");
    const available = new Set(opponents.map((player) => player.id));
    const defenders = this.activeTeam(team).filter((player) => this.dataFor(player).primaryPosition !== "GK")
      .sort((a, b) => this.dataFor(a).primaryPosition === "CB" ? -1 : this.dataFor(b).primaryPosition === "CB" ? 1 : 0);
    for (const defender of defenders) {
      const defenderPosition = this.dataFor(defender).primaryPosition;
      const defenderBand = ["CB", "FB"].includes(defenderPosition) ? 2 : ["DM", "CM"].includes(defenderPosition) ? 1 : 0;
      const candidate = opponents.filter((opponent) => available.has(opponent.id)).map((opponent) => {
        const opponentPosition = this.dataFor(opponent).primaryPosition;
        const opponentBand = ["ST", "W", "AM"].includes(opponentPosition) ? 2 : ["CM", "DM"].includes(opponentPosition) ? 1 : 0;
        const sideCost = Math.abs(defender.y - opponent.y) * 0.8;
        const bandCost = Math.abs(defenderBand - opponentBand) * 7;
        return { opponent, cost: distance(defender, opponent) + sideCost + bandCost };
      }).sort((a, b) => a.cost - b.cost)[0];
      if (!candidate) continue;
      this.markAssignments.set(defender.id, candidate.opponent.id);
      available.delete(candidate.opponent.id);
    }
  }

  private interceptionTime(defender: SimPlayer, carrier: SimPlayer) {
    const defenderData = this.dataFor(defender);
    const direction = carrier.team === "home" ? 1 : -1;
    const targetDx = carrier.targetX - carrier.x;
    const targetDy = carrier.targetY - carrier.y;
    const targetLength = Math.hypot(targetDx, targetDy);
    const runX = targetLength > 1 ? targetDx / targetLength : direction;
    const runY = targetLength > 1 ? targetDy / targetLength : 0;
    const carrierSpeed = Math.max(4.8, Math.hypot(carrier.vx, carrier.vy));
    const defenderSpeed = 4.8 + defenderData.attributes.pace / 42 + defenderData.attributes.acceleration / 75;
    for (const horizon of [0.6, 1.2, 1.8, 2.4, 3]) {
      const point = { x: carrier.x + runX * carrierSpeed * horizon, y: carrier.y + runY * carrierSpeed * horizon };
      const arrival = distance(defender, point) / defenderSpeed;
      if (arrival <= horizon + 0.25) return horizon + arrival * 0.15;
    }
    const finalPoint = { x: carrier.x + runX * carrierSpeed * 3, y: carrier.y + runY * carrierSpeed * 3 };
    return 3 + distance(defender, finalPoint) / defenderSpeed;
  }

  private interceptionPoint(defender: SimPlayer, carrier: SimPlayer) {
    const defenderData = this.dataFor(defender);
    const direction = carrier.team === "home" ? 1 : -1;
    const targetDx = carrier.targetX - carrier.x;
    const targetDy = carrier.targetY - carrier.y;
    const targetLength = Math.hypot(targetDx, targetDy);
    const runX = targetLength > 1 ? targetDx / targetLength : direction;
    const runY = targetLength > 1 ? targetDy / targetLength : 0;
    const carrierSpeed = Math.max(4.8, Math.hypot(carrier.vx, carrier.vy));
    const defenderSpeed = 4.8 + defenderData.attributes.pace / 42 + defenderData.attributes.acceleration / 75;
    for (const horizon of [0.6, 1.2, 1.8, 2.4, 3]) {
      const point = { x: clamp(carrier.x + runX * carrierSpeed * horizon, 1, 104), y: clamp(carrier.y + runY * carrierSpeed * horizon, 1, 67) };
      if (distance(defender, point) / defenderSpeed <= horizon + 0.25) return point;
    }
    return { x: clamp(carrier.x + runX * carrierSpeed * 3, 1, 104), y: clamp(carrier.y + runY * carrierSpeed * 3, 1, 67) };
  }

  private crossCrashers(owner: SimPlayer) {
    const direction = owner.team === "home" ? 1 : -1;
    const progress = owner.team === "home" ? owner.x : PITCH_LENGTH - owner.x;
    const ownerData = this.dataFor(owner);
    if (progress < 64 || (owner.y >= 18 && owner.y <= 50) || ownerData.attributes.crossing < 42) return [];
    const tactics = owner.team === "home" ? this.snapshot.homeTactics : this.snapshot.awayTactics;
    const count = clamp(1 + (tactics.mentality > 55 ? 1 : 0) + (tactics.directness > 66 ? 1 : 0), 1, 3);
    return this.activeTeam(owner.team)
      .filter((player) => {
        if (player.id === owner.id || player.duty === "defend") return false;
        return ["ST", "AM", "CM"].includes(this.dataFor(player).primaryPosition);
      })
      .sort((a, b) => {
        const aData = this.dataFor(a);
        const bData = this.dataFor(b);
        const aScore = aData.attributes.heading * 0.42 + aData.attributes.jumping * 0.28 + aData.attributes.offBall * 0.3 + (a.duty === "attack" ? 12 : 0) + a.x * direction * 0.04;
        const bScore = bData.attributes.heading * 0.42 + bData.attributes.jumping * 0.28 + bData.attributes.offBall * 0.3 + (b.duty === "attack" ? 12 : 0) + b.x * direction * 0.04;
        return bScore - aScore;
      })
      .slice(0, count);
  }

  private passLaneRisk(owner: SimPlayer, target: SimPlayer) {
    const defenders = this.activeTeam(owner.team === "home" ? "away" : "home").map((defender) => ({
      x: defender.x,
      y: defender.y,
      anticipation: this.dataFor(defender).attributes.anticipation,
    }));
    return calculatePassingLaneRisk(owner, target, defenders);
  }

  private isInCarrierVision(owner: SimPlayer, target: { x: number; y: number }) {
    const dx = target.x - owner.x;
    const dy = target.y - owner.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.1) return true;
    return (dx / length) * Math.cos(owner.facing) + (dy / length) * Math.sin(owner.facing) >= 0;
  }

  private bestSupportPosition(player: SimPlayer, owner: SimPlayer, formationTarget: { x: number; y: number }) {
    const direction = player.team === "home" ? 1 : -1;
    const defenders = this.activeTeam(player.team === "home" ? "away" : "home");
    const defenderPoints = defenders.map((defender) => ({ x: defender.x, y: defender.y, anticipation: this.dataFor(defender).attributes.anticipation }));
    const teammates = this.activeTeam(player.team).filter((teammate) => teammate.id !== player.id && teammate.id !== owner.id);
    const wideRole = ["W", "FB"].includes(this.dataFor(player).primaryPosition);
    const formationXOptions = [-5, 0, 5, 9].map((offset) => formationTarget.x + direction * offset);
    const advancedXOptions = player.duty === "defend" ? [] : [12, 18, 24].map((advance) => owner.x + direction * advance);
    const longitudinalOptions = [...formationXOptions, ...advancedXOptions];
    const lateralOptions = [-9, 0, 9];
    const candidates = longitudinalOptions.flatMap((candidateX) => lateralOptions.map((lateral) => {
      const x = clamp(candidateX, 2, 103);
      const y = clamp(formationTarget.y + lateral, 2, 66);
      const point = { x, y };
      const laneRisk = calculatePassingLaneRisk(owner, point, defenderPoints);
      const runPathRisk = calculatePassingLaneRisk(player, point, defenderPoints);
      const nearestDefender = Math.min(...defenders.map((defender) => distance(defender, point)));
      const teammateSpace = Math.min(...teammates.map((teammate) => Math.min(distance(teammate, point), distance({ x: teammate.targetX, y: teammate.targetY }, point))));
      const progress = (x - owner.x) * direction;
      const formationCost = distance(point, formationTarget);
      const carrierDistance = distance(point, owner);
      const crowdingPenalty = Math.max(0, 9 - teammateSpace) * 7 + Math.max(0, 7 - nearestDefender) * 5;
      const carrierCrowdingPenalty = Math.max(0, 12 - carrierDistance) * 8;
      const usefulPassingDistance = -Math.abs(carrierDistance - (player.duty === "attack" ? 23 : 19)) * 0.22;
      const dutyProgress = player.duty === "attack" ? 1.6 : player.duty === "support" ? 1.15 : 0.12;
      const backwardPenalty = progress < 0 && player.duty !== "defend" ? Math.abs(progress) * 1.4 : 0;
      const score = nearestDefender * 1.8 + Math.min(teammateSpace, 15) * 1.7 - crowdingPenalty - carrierCrowdingPenalty
        - laneRisk * 8 - runPathRisk * 4.5 - pitchBoundaryPenalty(point, wideRole) - formationCost * 0.2
        + progress * dutyProgress + usefulPassingDistance - backwardPenalty;
      return { x, y, progress, score };
    }));
    return candidates.sort((a, b) => b.score - a.score)[0];
  }

  private bestOffBallRunPosition(player: SimPlayer, owner: SimPlayer, formationTarget: { x: number; y: number }) {
    const direction = player.team === "home" ? 1 : -1;
    const defenders = this.activeTeam(player.team === "home" ? "away" : "home");
    const defenderPoints = defenders.map((defender) => ({ x: defender.x, y: defender.y, anticipation: this.dataFor(defender).attributes.anticipation }));
    const position = this.dataFor(player).primaryPosition;
    const wideRole = position === "W" || position === "FB";
    const tactics = player.team === "home" ? this.snapshot.homeTactics : this.snapshot.awayTactics;
    const assignment = Object.values(tactics.assignments).find((item) => item.playerId === player.id);
    const overlapInstruction = position === "FB" && (player.roleId === "wingback" || player.duty === "attack" || assignment?.instruction.forwardRuns === "more");
    const sameFlankWinger = this.activeTeam(player.team).find((teammate) => {
      if (this.dataFor(teammate).primaryPosition !== "W") return false;
      return (teammate.y < 34) === (player.y < 34);
    });
    const teammates = this.activeTeam(player.team).filter((teammate) => teammate.id !== player.id && teammate.id !== owner.id);
    const lateralOptions = wideRole ? [0, player.y < 34 ? -5 : 5, player.y < 34 ? 4 : -4] : [-7, 0, 7];
    const candidates = [7, 11, 15].flatMap((advance) => lateralOptions.map((lateral) => {
      const x = clamp(formationTarget.x + direction * advance, 3, 102);
      const y = clamp(formationTarget.y + lateral, 3, 65);
      const point = { x, y };
      const space = Math.min(...defenders.map((defender) => distance(defender, point)));
      const teammateSpace = Math.min(...teammates.map((teammate) => Math.min(distance(teammate, point), distance({ x: teammate.targetX, y: teammate.targetY }, point))));
      const laneRisk = calculatePassingLaneRisk(owner, point, defenderPoints);
      const runPathRisk = calculatePassingLaneRisk(player, point, defenderPoints);
      const ownerDistance = distance(owner, point);
      const usefulDistance = -Math.abs(ownerDistance - 21) * 0.28 - Math.max(0, 11 - ownerDistance) * 4;
      const crowdingPenalty = Math.max(0, 8 - teammateSpace) * 6;
      const beyondWinger = sameFlankWinger ? (x - sameFlankWinger.x) * direction : 0;
      const overlapLane = position === "FB" && Math.abs(y - 34) > 18 && beyondWinger > 2;
      const overlapBonus = overlapInstruction && overlapLane ? 10 + Math.min(8, beyondWinger) : 0;
      const score = space * 1.75 + Math.min(teammateSpace, 14) * 1.6 - crowdingPenalty
        - laneRisk * 5 - runPathRisk * 4 - pitchBoundaryPenalty(point, wideRole)
        + advance * 0.32 + usefulDistance + overlapBonus;
      return { x, y, space: Math.min(space, teammateSpace), score };
    }));
    return candidates.sort((a, b) => b.score - a.score)[0];
  }

  private bestCarryOption(owner: SimPlayer, tactics: TeamTactics) {
    const data = this.dataFor(owner);
    const direction = owner.team === "home" ? 1 : -1;
    const baseAngle = direction === 1 ? 0 : Math.PI;
    const opponents = this.activeTeam(owner.team === "home" ? "away" : "home");
    const defenderPoints = opponents.map((defender) => ({ x: defender.x, y: defender.y, anticipation: this.dataFor(defender).attributes.anticipation }));
    const nearestDefender = [...opponents].sort((a, b) => distance(a, owner) - distance(b, owner))[0];
    const ownerPressure = this.localPressure(owner);
    const openSpace = this.forwardSpace(owner, (data.primaryPosition === "W" || data.primaryPosition === "FB") && (owner.y < 18 || owner.y > 50));
    return [-55, -32, -16, 0, 16, 32, 55].map((offset) => {
      const angle = baseAngle + offset * Math.PI / 180;
      const sprintExtension = ownerPressure < 1.4 ? clamp((openSpace - 9) * 0.72, 0, 9.5) : 0;
      const stride = 5.5 + data.attributes.dribbling / 45 + sprintExtension;
      const x = clamp(owner.x + Math.cos(angle) * stride, 2, 103);
      const y = clamp(owner.y + Math.sin(angle) * stride, 2, 66);
      const point = { x, y, team: owner.team };
      const nearestSpace = Math.min(...opponents.map((defender) => distance(defender, point)));
      const progress = (x - owner.x) * direction;
      const wideRole = data.primaryPosition === "W" || data.primaryPosition === "FB";
      const onFlank = owner.y < 18 || owner.y > 50;
      const holdsWideLane = Math.abs(y - 34) >= Math.abs(owner.y - 34) - 3;
      const attackingProgress = owner.team === "home" ? owner.x : PITCH_LENGTH - owner.x;
      const advancedUnpressured = attackingProgress > 76 && ownerPressure < 1.5;
      const instructedWide = owner.roleId === "winger" || owner.roleId === "wingback" || tactics.width > 66;
      const shouldDriveInside = wideRole && advancedUnpressured && tactics.width < 68;
      const lineDriveBonus = wideRole && instructedWide && !shouldDriveInside && onFlank && holdsWideLane && progress > 1 && nearestSpace > 6
        ? 11 + progress * 0.65 : 0;
      const movingInside = Math.abs(y - 34) < Math.abs(owner.y - 34) - 1;
      const halfSpaceBonus = wideRole && movingInside && progress > 1 && (!instructedWide || shouldDriveInside)
        ? (shouldDriveInside ? 10 : 4) + progress * (shouldDriveInside ? 0.55 : 0.35) : 0;
      const touchlinePenalty = y < 3 || y > 65 ? (wideRole ? 2 : 7) : 0;
      const sidelineClearance = Math.min(y, PITCH_WIDTH - y);
      const cornerPenalty = attackingProgress > 84 && sidelineClearance < 9
        ? (84 - Math.min(84, sidelineClearance * 4)) * 0.2 + (attackingProgress - 84) * (9 - sidelineClearance) * 0.16
        : 0;
      const defenderAvoidance = nearestDefender ? distance(nearestDefender, point) - distance(nearestDefender, owner) : 0;
      const lateralMovement = Math.abs(y - owner.y);
      const forwardDrive = progress * (ownerPressure < 1.5 ? 1.05 : 0.62);
      const lateralPenalty = lateralMovement * (ownerPressure < 1.5 ? 1.15 : 0.28);
      const carryPathRisk = calculatePassingLaneRisk(owner, point, defenderPoints);
      const centralGain = Math.max(0, Math.abs(owner.y - 34) - Math.abs(y - 34));
      const goalwardBonus = attackingProgress > 65 ? progress * 0.45 + centralGain * 0.7 : 0;
      const score = nearestSpace * 1.65 + forwardDrive + goalwardBonus + progress * tactics.mentality / 220 + defenderAvoidance * 1.4 + data.attributes.dribbling * 0.055 + data.attributes.agility * 0.035 + lineDriveBonus + halfSpaceBonus - cornerPenalty - lateralPenalty - carryPathRisk * 3.2 - pitchBoundaryPenalty(point, wideRole) - this.localPressure(point) * 2.5 - touchlinePenalty + this.rng.between(-1, 1);
      return { x, y, score };
    }).sort((a, b) => b.score - a.score)[0];
  }

  private forwardSpace(owner: SimPlayer, wideLane = false) {
    const direction = owner.team === "home" ? 1 : -1;
    const defenders = this.activeTeam(owner.team === "home" ? "away" : "home");
    const corridorThreats = defenders.map((defender) => ({
      forward: (defender.x - owner.x) * direction,
      lateral: Math.abs(defender.y - owner.y),
    })).filter(({ forward, lateral }) => forward > 0 && forward < 22 && lateral < (wideLane ? 3.2 + forward * 0.16 : 4 + forward * 0.3));
    if (corridorThreats.length === 0) return 22;
    return Math.min(...corridorThreats.map(({ forward }) => forward));
  }

  private movePlayers() {
    for (const sim of this.snapshot.players) {
      if (sim.red) continue;
      if (this.keeperHoldTicks.has(sim.id)) {
        sim.vx = 0;
        sim.vy = 0;
        sim.targetX = sim.x;
        sim.targetY = sim.y;
        sim.intention = "hold";
        if (sim.hasBall) {
          this.snapshot.ball.x = sim.x;
          this.snapshot.ball.y = sim.y;
        }
        continue;
      }
      const turnTarget = this.carrierTurnTargets.get(sim.id);
      if (sim.hasBall && turnTarget !== undefined) {
        sim.vx = 0;
        sim.vy = 0;
        const turn = normalizeAngle(turnTarget - sim.facing);
        sim.facing = normalizeAngle(sim.facing + clamp(turn, -0.12, 0.12));
        sim.intention = "hold";
        this.snapshot.ball.x = sim.x + Math.cos(sim.facing) * 0.78;
        this.snapshot.ball.y = sim.y + Math.sin(sim.facing) * 0.78;
        if (Math.abs(turn) < 0.08) {
          sim.facing = turnTarget;
          this.carrierTurnTargets.delete(sim.id);
          this.actionTimer = 0;
        }
        continue;
      }
      const data = this.dataFor(sim);
      const dx = sim.targetX - sim.x;
      const dy = sim.targetY - sim.y;
      const length = Math.max(0.01, Math.hypot(dx, dy));
      let speed = calculateMovementSpeed({
        intention: sim.intention,
        pace: data.attributes.pace,
        stamina: data.attributes.stamina,
        workRate: data.attributes.workRate,
        fatigue: sim.fatigue,
        distance: length,
        urgency: this.matchUrgency(sim.team),
      });
      const movingForward = (sim.targetX - sim.x) * (sim.team === "home" ? 1 : -1) > 3;
      if (sim.intention === "run" && this.snapshot.possession === sim.team && movingForward) {
        const position = data.primaryPosition;
        const openSpace = this.forwardSpace(sim);
        const wideRunner = position === "W" || position === "FB";
        if (openSpace > 13) speed *= wideRunner ? 1.24 : 1.14;
      }
      let desiredVx = (dx / length) * speed;
      let desiredVy = (dy / length) * speed;
      for (const teammate of this.snapshot.players) {
        if (teammate.id === sim.id || teammate.team !== sim.team || teammate.red) continue;
        const gapX = sim.x - teammate.x;
        const gapY = sim.y - teammate.y;
        const gap = Math.hypot(gapX, gapY);
        if (gap > 0.01 && gap < 2.2) {
          const repulsion = (2.2 - gap) * 1.4;
          desiredVx += gapX / gap * repulsion;
          desiredVy += gapY / gap * repulsion;
        }
      }
      const currentSpeed = Math.hypot(sim.vx, sim.vy);
      const accelerating = speed > currentSpeed;
      const response = accelerating
        ? 0.065 + data.attributes.acceleration / 850
        : 0.18 + data.attributes.agility / 600;
      sim.vx += (desiredVx - sim.vx) * response;
      sim.vy += (desiredVy - sim.vy) * response;
      if (length < 0.4) {
        sim.vx *= 0.65;
        sim.vy *= 0.65;
      }
      sim.x = clamp(sim.x + sim.vx * WORLD_STEP, 0, PITCH_LENGTH);
      sim.y = clamp(sim.y + sim.vy * WORLD_STEP, 0, PITCH_WIDTH);
      if (sim.hasBall) {
        if (Math.hypot(dx, dy) > 0.5) {
          const desiredFacing = Math.atan2(dy, dx);
          sim.facing = normalizeAngle(sim.facing + clamp(normalizeAngle(desiredFacing - sim.facing), -0.16, 0.16));
        }
        this.snapshot.ball.x = sim.x + Math.cos(sim.facing) * 0.78;
        this.snapshot.ball.y = sim.y + Math.sin(sim.facing) * 0.78;
      }
    }
  }

  private matchUrgency(team: TeamSide) {
    if (this.snapshot.clock < 3300) return 0;
    const opponent = team === "home" ? "away" : "home";
    const scoreDifference = this.snapshot.score[team] - this.snapshot.score[opponent];
    const lateFactor = clamp((this.snapshot.clock - 3300) / 2100, 0, 1);
    if (scoreDifference < 0) return lateFactor;
    if (scoreDifference > 0) return -lateFactor * 0.65;
    return lateFactor * 0.2;
  }

  private chooseBallAction() {
    const owner = this.snapshot.players.find((player) => player.id === this.snapshot.ball.ownerId);
    if (!owner || owner.red) return;
    const data = this.dataFor(owner);
    const direction = owner.team === "home" ? 1 : -1;
    const goalX = owner.team === "home" ? 105 : 0;
    const goalDistance = Math.hypot(goalX - owner.x, 34 - owner.y);
    const pressure = this.localPressure(owner);
    const shotPressure = this.shotPressure(owner);
    const angleQuality = calculateShotAngleQuality(owner.x, owner.y, owner.team);
    const shootThreshold = 22 + data.attributes.finishing * 0.1;
    const shootChance = clamp((0.18 + data.attributes.finishing / 450 - shotPressure * 0.02) * angleQuality, 0.006, 0.35);
    if (goalDistance < shootThreshold && this.rng.next() < shootChance) {
      this.shoot(owner, goalDistance, shotPressure);
      this.actionTimer = 0.6;
      return;
    }

    const teammates = this.activeTeam(owner.team).filter((player) => player.id !== owner.id && !player.red);
    const tactics = owner.team === "home" ? this.snapshot.homeTactics : this.snapshot.awayTactics;
    const progress = owner.team === "home" ? owner.x : PITCH_LENGTH - owner.x;
    const inCrossingLane = progress > 66 && (owner.y < 16 || owner.y > 52);
    const crossTarget = inCrossingLane ? teammates
      .filter((target) => {
        const targetProgress = owner.team === "home" ? target.x : PITCH_LENGTH - target.x;
        return targetProgress > 94 && Math.abs(target.y - 34) < 20 && this.isInCarrierVision(owner, target);
      })
      .sort((a, b) => {
        const aData = this.dataFor(a);
        const bData = this.dataFor(b);
        return bData.attributes.heading + bData.attributes.jumping + bData.attributes.offBall
          - aData.attributes.heading - aData.attributes.jumping - aData.attributes.offBall;
      })[0] : undefined;
    const crossChance = 0.05 + data.attributes.crossing / 380 + tactics.directness / 800;
    if (crossTarget && this.rng.next() < crossChance) {
      this.cross(owner, crossTarget);
      return;
    }
    const allCandidates = teammates.map((target) => {
      const progress = (target.x - owner.x) * direction;
      const passDistance = distance(owner, target);
      const targetPressure = this.localPressure(target);
      const laneRisk = this.passLaneRisk(owner, target);
      const technicalFit = (data.attributes.passing + data.attributes.vision + data.attributes.decisions - 180) * 0.045;
      const offsideRisk = this.isOffside(owner, target) ? 70 : 0;
      const passScore = calculatePassScore({ progress, passDistance, targetPressure, laneRisk, directness: tactics.directness, carrierPressure: pressure, technicalFit });
      const buildUpAdjustment = tactics.buildUp === "short"
        ? passDistance < 18 ? 5 : -Math.max(0, passDistance - 20) * 0.3
        : tactics.buildUp === "direct"
          ? Math.max(0, progress) * 0.22 + (passDistance > 20 ? 4 : -2)
          : 0;
      const ownerProgress = owner.team === "home" ? owner.x : PITCH_LENGTH - owner.x;
      const attackingRole = ["ST", "W", "AM"].includes(data.primaryPosition) || owner.duty === "attack";
      const advancedPossession = ownerProgress > 65 && attackingRole;
      const inwardGain = Math.max(0, Math.abs(owner.y - 34) - Math.abs(target.y - 34));
      const attackingAdjustment = calculateAttackingPassAdjustment(progress, inwardGain, pressure, advancedPossession);
      return { target, score: passScore + buildUpAdjustment + attackingAdjustment - offsideRisk + this.rng.between(-1.8, 1.8) };
    }).sort((a, b) => b.score - a.score);

    const candidates = allCandidates.filter(({ target }) => this.isInCarrierVision(owner, target));
    const visionScanWideLane = (data.primaryPosition === "W" || data.primaryPosition === "FB") && (owner.y < 18 || owner.y > 50);
    if (candidates.length === 0 && allCandidates[0] && this.forwardSpace(owner, visionScanWideLane) <= 12) {
      const hiddenTarget = allCandidates[0].target;
      this.carrierTurnTargets.set(owner.id, Math.atan2(hiddenTarget.y - owner.y, hiddenTarget.x - owner.x));
      owner.targetX = owner.x;
      owner.targetY = owner.y;
      owner.intention = "hold";
      return;
    }

    const bestPass = candidates[0];
    const carry = this.bestCarryOption(owner, tactics);
    const wideCarrier = data.primaryPosition === "W" || data.primaryPosition === "FB";
    const openForwardSpace = this.forwardSpace(owner, wideCarrier && (owner.y < 18 || owner.y > 50));
    const assignment = Object.values(tactics.assignments).find((item) => item.playerId === owner.id);
    const technicalCirculation = (data.attributes.passing + data.attributes.vision + data.attributes.decisions + data.attributes.teamwork - 240) * 0.16;
    const passBias = pressure * 2.8 + technicalCirculation + (assignment?.instruction.risk === "safer" ? 5 : assignment?.instruction.risk === "expressive" ? -2 : 0);
    const dribbleConfidence = data.attributes.dribbling * 0.55 + data.attributes.decisions * 0.25 + data.attributes.acceleration * 0.2;
    const largeOpenCorridor = openForwardSpace > (wideCarrier ? 15 : 19) && dribbleConfidence > (wideCarrier ? 52 : 76);
    const usefulOpenCorridor = openForwardSpace > (wideCarrier ? 10 : 13)
      && dribbleConfidence > (wideCarrier ? 50 : 80)
      && carry.score + (wideCarrier ? 2 : 5) > (bestPass?.score ?? 0);
    const continuingCarry = this.carryCooldownTicks.has(owner.id);
    const canKeepProgressing = continuingCarry
      && openForwardSpace > 5
      && pressure < 2.4;
    const shouldAttackSpace = (canKeepProgressing || (!continuingCarry && (largeOpenCorridor || usefulOpenCorridor)))
      && pressure < 1.8 && goalDistance > 14;
    if (!shouldAttackSpace && bestPass && bestPass.score + passBias + 24 >= carry.score) {
      this.pass(owner, bestPass.target);
      return;
    }

    owner.targetX = carry.x;
    owner.targetY = carry.y;
    this.carryCooldownTicks.set(owner.id, wideCarrier ? 40 : 28);
    if (openForwardSpace > (wideCarrier ? 12 : 17) && pressure < 1.4) {
      this.sprintDribbleTicks.set(owner.id, wideCarrier ? 52 : 42);
      owner.intention = "run";
    } else owner.intention = "carry";
    this.actionTimer = pressure > 2.5 ? 0.18 + this.rng.next() * 0.28 : wideCarrier ? 0.7 + this.rng.next() * 0.3 : 0.55 + this.rng.next() * 0.55;
  }

  private cross(owner: SimPlayer, target: SimPlayer) {
    const data = this.dataFor(owner);
    const direction = owner.team === "home" ? 1 : -1;
    const innerBoxX = owner.team === "home" ? clamp(Math.max(target.x + direction * 1.5, 99.2), 99.2, 103) : clamp(Math.min(target.x + direction * 1.5, 5.8), 2, 5.8);
    const targetX = innerBoxX;
    const targetY = clamp(target.y * 0.65 + 34 * 0.35, 25, 43);
    const crossDistance = Math.hypot(targetX - owner.x, targetY - owner.y);
    const crossSpeed = 17 + data.attributes.crossing / 10;
    const travelTime = crossDistance / crossSpeed;
    const error = Math.max(0.35, crossDistance * (105 - data.attributes.crossing) / 520);
    const landingX = clamp(targetX + this.rng.normal(0, error), 1, 104);
    const landingY = clamp(targetY + this.rng.normal(0, error), 1, 67);
    owner.hasBall = false;
    owner.passes += 1;
    owner.touches += 1;
    this.snapshot.stats[owner.team].passes += 1;
    this.snapshot.ball.ownerId = undefined;
    this.snapshot.ball.vx = (landingX - owner.x) / Math.max(0.5, travelTime);
    this.snapshot.ball.vy = (landingY - owner.y) / Math.max(0.5, travelTime);
    this.ballFlight = {
      targetId: target.id,
      targetX: landingX,
      targetY: landingY,
      fromTeam: owner.team,
      passerId: owner.id,
      kind: "cross",
      apex: 3.2 + data.attributes.crossing / 45,
      speed: crossSpeed,
      totalDistance: Math.hypot(landingX - owner.x, landingY - owner.y),
      xg: 0,
      ticks: 0,
      maxTicks: Math.ceil(travelTime / WORLD_STEP) + 14,
    };
    owner.intention = "pass";
    this.actionTimer = 0.8;
  }

  private shotPressure(owner: SimPlayer) {
    const goal = { x: owner.team === "home" ? 105 : 0, y: 34 };
    const defenders = this.activeTeam(owner.team === "home" ? "away" : "home");
    const closePressure = this.localPressure(owner);
    const laneBlocks = defenders.filter((defender) => {
      const inFront = distance(defender, goal) < distance(owner, goal);
      return inFront && distanceToSegment(defender, owner, goal) < 2.4;
    }).reduce((total, defender) => {
      const positioning = this.dataFor(defender).attributes.positioning / 100;
      return total + 0.7 + positioning * 0.6;
    }, 0);
    return closePressure + laneBlocks;
  }

  private pass(owner: SimPlayer, target: SimPlayer) {
    const data = this.dataFor(owner);
    const passDistance = distance(owner, target);
    const technique = (data.attributes.passing + data.attributes.technique + data.attributes.decisions) / 3;
    const passSpeed = calculatePassBallSpeed(passDistance, data.attributes.passing, data.attributes.longPassing, this.localPressure(owner));
    const travelTime = passDistance / passSpeed;
    const error = Math.max(0.18, passDistance * (105 - technique) / 560);
    if (this.isOffside(owner, target)) {
      owner.touches += 1;
      owner.passes += 1;
      this.snapshot.stats[owner.team].passes += 1;
      this.addEvent("offside", owner.team, target.id, `${this.nameFor(target.id)} moves beyond the defensive line too early.`, 1);
      this.setPieceTicks = 16;
      this.restart(owner.team === "home" ? "away" : "home");
      this.actionTimer = 4;
      return;
    }
    const targetX = clamp(target.x + target.vx * Math.min(1.5, travelTime * 0.65) + this.rng.normal(0, error), 0, 105);
    const targetY = clamp(target.y + target.vy * Math.min(1.5, travelTime * 0.65) + this.rng.normal(0, error), 0, 68);
    owner.hasBall = false;
    owner.passes += 1;
    owner.touches += 1;
    this.snapshot.stats[owner.team].passes += 1;
    this.snapshot.ball.ownerId = undefined;
    this.snapshot.ball.vx = (targetX - owner.x) / Math.max(0.4, travelTime);
    this.snapshot.ball.vy = (targetY - owner.y) / Math.max(0.4, travelTime);
    const lofted = passDistance > 23;
    this.ballFlight = { targetId: target.id, targetX, targetY, fromTeam: owner.team, passerId: owner.id, kind: "pass", apex: lofted ? 2.2 + passDistance / 18 : 0, speed: passSpeed, totalDistance: Math.hypot(targetX - owner.x, targetY - owner.y), xg: 0, ticks: 0, maxTicks: Math.ceil(travelTime / WORLD_STEP) + 18 };
    owner.intention = "pass";
  }

  private shoot(owner: SimPlayer, goalDistance: number, pressure: number) {
    const data = this.dataFor(owner);
    const angleQuality = calculateShotAngleQuality(owner.x, owner.y, owner.team);
    const rawXg = (0.42 - goalDistance / 85 - pressure * 0.012 + data.attributes.finishing / 650) * (0.4 + angleQuality * 0.6);
    const xg = clamp(rawXg * 0.85, 0.015, 0.52);
    owner.hasBall = false;
    owner.shots += 1;
    owner.touches += 1;
    this.snapshot.stats[owner.team].shots += 1;
    this.snapshot.stats[owner.team].xg += xg;
    this.snapshot.ball.ownerId = undefined;
    const targetY = clamp(34 + this.rng.normal(0, 4.6 - data.attributes.finishing / 28), 29, 39);
    const targetX = owner.team === "home" ? 105.5 : -0.5;
    this.snapshot.ball.vx = (targetX - owner.x) / 0.7;
    this.snapshot.ball.vy = (targetY - owner.y) / 0.7;
    const shotApex = goalDistance > 22 ? 1.1 + (goalDistance - 22) / 12 : 0.08;
    const shotSpeed = calculateShotBallSpeed(goalDistance, data.attributes.finishing, data.attributes.technique, data.attributes.strength);
    this.ballFlight = { targetX, targetY, fromTeam: owner.team, passerId: owner.id, kind: "shot", apex: shotApex, speed: shotSpeed, totalDistance: Math.hypot(targetX - owner.x, targetY - owner.y), xg, ticks: 0, maxTicks: Math.ceil(goalDistance / shotSpeed / WORLD_STEP) + 6 };
    const goalkeeper = this.activeTeam(owner.team === "home" ? "away" : "home").find((player) => this.dataFor(player).primaryPosition === "GK");
    if (goalkeeper) {
      goalkeeper.targetX = goalkeeper.team === "home" ? 1.2 : 103.8;
      goalkeeper.targetY = targetY;
      goalkeeper.intention = "run";
    }
    owner.intention = "shoot";
    this.addEvent("shot", owner.team, owner.id, `${this.nameFor(owner.id)} shoots from ${Math.round(goalDistance)}m.`, 1);
  }

  private updateBall() {
    if (!this.ballFlight) {
      if (!this.snapshot.ball.ownerId) this.updateLooseBall();
      return;
    }
    const flight = this.ballFlight;
    flight.ticks += 1;
    const previousBall = { x: this.snapshot.ball.x, y: this.snapshot.ball.y };
    const dx = flight.targetX - this.snapshot.ball.x;
    const dy = flight.targetY - this.snapshot.ball.y;
    const remaining = Math.hypot(dx, dy);
    const step = Math.min(remaining, flight.speed * WORLD_STEP);
    this.snapshot.ball.x += (dx / Math.max(0.01, remaining)) * step;
    this.snapshot.ball.y += (dy / Math.max(0.01, remaining)) * step;
    const remainingAfterStep = Math.max(0, remaining - step);
    const flightProgress = clamp(1 - remainingAfterStep / Math.max(0.01, flight.totalDistance), 0, 1);
    this.snapshot.ball.z = 4 * flight.apex * flightProgress * (1 - flightProgress);

    if (flight.kind === "shot" && !flight.keeperAttempted) {
      const defending: TeamSide = flight.fromTeam === "home" ? "away" : "home";
      const goalkeeper = this.activeTeam(defending).find((player) => this.dataFor(player).primaryPosition === "GK");
      if (goalkeeper) {
        const keeper = this.dataFor(goalkeeper);
        const reach = 1.6;
        const pathDistance = distanceToSegment(goalkeeper, previousBall, this.snapshot.ball);
        if (pathDistance < reach) {
          flight.keeperAttempted = true;
          const saveChance = clamp(0.34 + keeper.attributes.shotStopping / 520 + keeper.attributes.positioning / 1100 - flight.xg * 0.28, 0.42, 0.68);
          if (this.rng.next() < saveChance) {
            this.snapshot.stats[flight.fromTeam].shotsOnTarget += 1;
            goalkeeper.rating = clamp(goalkeeper.rating + 0.2, 4, 10);
            goalkeeper.targetX = goalkeeper.x;
            goalkeeper.targetY = goalkeeper.y;
            goalkeeper.vx = 0;
            goalkeeper.vy = 0;
            this.addEvent("save", defending, goalkeeper.id, `${this.nameFor(goalkeeper.id)} makes the save.`, 1);
            this.ballFlight = undefined;
            this.takePossession(goalkeeper, false);
            this.keeperHoldTicks.set(goalkeeper.id, 20);
            this.actionTimer = 1.05;
            goalkeeper.intention = "hold";
            return;
          }
        }
      }
    }

    if (flight.kind === "pass" && this.snapshot.ball.z < 0.02) {
      const interceptor = this.snapshot.players
        .filter((player) => player.team !== flight.fromTeam && !player.red && distance(player, this.snapshot.ball) < 1.4)
        .sort((a, b) => distance(a, this.snapshot.ball) - distance(b, this.snapshot.ball))[0];
      if (interceptor && this.rng.next() < 0.07 + this.dataFor(interceptor).attributes.anticipation / 650) {
        this.takePossession(interceptor, true);
        this.ballFlight = undefined;
        return;
      }
    }

    if (remainingAfterStep <= 0.01 || flight.ticks > flight.maxTicks) {
      this.ballFlight = undefined;
      this.snapshot.ball.z = 0;
      if (flight.kind === "shot") this.resolveShot(flight);
      else if (flight.kind === "cross") this.resolveCross(flight);
      else this.resolvePass(flight);
    }
  }

  private resolveCross(flight: BallFlight) {
    const contenders = this.snapshot.players.filter((player) => {
      if (player.red) return false;
      const contestDistance = distance(player, this.snapshot.ball);
      return this.dataFor(player).primaryPosition === "GK" ? contestDistance <= 1.6 : contestDistance <= 2.4;
    })
      .map((player) => {
        const data = this.dataFor(player);
        const goalkeeperBonus = data.primaryPosition === "GK" ? data.attributes.handling * 0.7 + 24 : 0;
        const aerial = data.attributes.heading * 0.48 + data.attributes.jumping * 0.34 + data.attributes.strength * 0.18
          + data.height * 0.12 + goalkeeperBonus + this.rng.between(-12, 12);
        return { player, data, aerial };
      }).sort((a, b) => b.aerial - a.aerial);
    const winner = contenders[0];
    if (!winner) {
      this.snapshot.ball.vx *= 0.12;
      this.snapshot.ball.vy *= 0.12;
      return;
    }
    const passer = this.snapshot.players.find((player) => player.id === flight.passerId);
    if (winner.player.team === flight.fromTeam) {
      if (passer) passer.completedPasses += 1;
      this.snapshot.stats[flight.fromTeam].completedPasses += 1;
    }
    if (winner.data.primaryPosition === "GK" && winner.player.team !== flight.fromTeam) {
      winner.player.rating = clamp(winner.player.rating + 0.12, 4, 10);
      this.addEvent("save", winner.player.team, winner.player.id, `${this.nameFor(winner.player.id)} claims the cross.`, 1);
      this.takePossession(winner.player, false);
      this.keeperHoldTicks.set(winner.player.id, 20);
      this.actionTimer = 1.05;
      winner.player.intention = "hold";
      return;
    }
    if (winner.player.team !== flight.fromTeam) {
      this.takePossession(winner.player, true);
      return;
    }
    const attackingProgress = winner.player.team === "home" ? winner.player.x : PITCH_LENGTH - winner.player.x;
    const inHeaderZone = attackingProgress >= 96 && winner.player.y >= 24 && winner.player.y <= 44;
    if (!inHeaderZone) {
      this.takePossession(winner.player, false);
      winner.player.intention = "carry";
      this.actionTimer = 0.08;
      return;
    }
    const goalX = winner.player.team === "home" ? 105 : 0;
    const goalDistance = Math.hypot(goalX - winner.player.x, 34 - winner.player.y);
    const headerXg = clamp(0.3 - goalDistance / 70 + winner.data.attributes.heading / 500 - this.localPressure(winner.player) * 0.015, 0.03, 0.38);
    winner.player.shots += 1;
    winner.player.touches += 1;
    this.snapshot.stats[winner.player.team].shots += 1;
    this.snapshot.stats[winner.player.team].xg += headerXg;
    const targetY = clamp(34 + this.rng.normal(0, 3.8 - winner.data.attributes.heading / 35), 29, 39);
    const targetX = winner.player.team === "home" ? 105.5 : -0.5;
    this.snapshot.ball.x = winner.player.x;
    this.snapshot.ball.y = winner.player.y;
    this.snapshot.ball.vx = (targetX - winner.player.x) / 0.65;
    this.snapshot.ball.vy = (targetY - winner.player.y) / 0.65;
    const headerSpeed = calculateShotBallSpeed(goalDistance, winner.data.attributes.heading, winner.data.attributes.technique, winner.data.attributes.strength, true);
    this.ballFlight = { targetX, targetY, fromTeam: winner.player.team, passerId: winner.player.id, kind: "shot", apex: 2.1, speed: headerSpeed, totalDistance: Math.hypot(targetX - winner.player.x, targetY - winner.player.y), xg: headerXg, ticks: 0, maxTicks: Math.ceil(goalDistance / headerSpeed / WORLD_STEP) + 5 };
    winner.player.intention = "shoot";
    const goalkeeper = this.activeTeam(winner.player.team === "home" ? "away" : "home").find((player) => this.dataFor(player).primaryPosition === "GK");
    if (goalkeeper) {
      goalkeeper.targetX = goalkeeper.team === "home" ? 1.2 : 103.8;
      goalkeeper.targetY = targetY;
      goalkeeper.intention = "run";
    }
    this.addEvent("shot", winner.player.team, winner.player.id, `${this.nameFor(winner.player.id)} meets the cross with a header.`, 2);
  }

  private updateLooseBall() {
    this.snapshot.ball.x = clamp(this.snapshot.ball.x + this.snapshot.ball.vx * WORLD_STEP, 0, PITCH_LENGTH);
    this.snapshot.ball.y = clamp(this.snapshot.ball.y + this.snapshot.ball.vy * WORLD_STEP, 0, PITCH_WIDTH);
    this.snapshot.ball.vx *= 0.86;
    this.snapshot.ball.vy *= 0.86;
    const collector = this.snapshot.players
      .filter((player) => !player.red && distance(player, this.snapshot.ball) < 1.6)
      .sort((a, b) => distance(a, this.snapshot.ball) - distance(b, this.snapshot.ball))[0];
    if (collector) this.takePossession(collector, collector.team !== this.snapshot.possession);
  }

  private resolvePass(flight: BallFlight) {
    const target = this.snapshot.players.find((player) => player.id === flight.targetId && !player.red);
    const targetData = target ? this.dataFor(target) : undefined;
    const controlRadius = targetData ? 1.9 + targetData.attributes.firstTouch / 80 : 0;
    const controlChance = targetData ? clamp(0.52 + targetData.attributes.firstTouch / 290 - this.localPressure(target!) * 0.06, 0.34, 0.88) : 0;
    const controlled = Boolean(target && distance(target, this.snapshot.ball) < controlRadius && this.rng.next() < controlChance);
    const nearest = this.snapshot.players
      .filter((player) => !player.red && distance(player, this.snapshot.ball) < 1.6)
      .sort((a, b) => distance(a, this.snapshot.ball) - distance(b, this.snapshot.ball))[0];
    const receiver = controlled ? target : nearest;
    if (!receiver) {
      this.snapshot.ball.vx *= 0.18;
      this.snapshot.ball.vy *= 0.18;
      return;
    }
    if (receiver.team === flight.fromTeam) {
      const passer = this.snapshot.players.find((player) => player.id === flight.passerId);
      if (passer) passer.completedPasses += 1;
      this.snapshot.stats[flight.fromTeam].completedPasses += 1;
    }
    this.takePossession(receiver, receiver.team !== flight.fromTeam);
  }

  private resolveShot(flight: BallFlight) {
    const defending: TeamSide = flight.fromTeam === "home" ? "away" : "home";
    const goalkeeper = this.activeTeam(defending).find((player) => this.dataFor(player).primaryPosition === "GK");
    const keeper = goalkeeper ? this.dataFor(goalkeeper) : undefined;
    const saveFactor = keeper ? (keeper.attributes.shotStopping + keeper.attributes.positioning + keeper.attributes.handling) / 360 : 0.45;
    const keeperGap = goalkeeper ? Math.abs(goalkeeper.y - flight.targetY) : 20;
    const keeperReach = keeper ? 1.8 + keeper.attributes.shotStopping / 40 + keeper.attributes.acceleration / 55 : 0;
    const physicalCoverage = clamp(1 - keeperGap / Math.max(0.1, keeperReach), 0, 1);
    const onTarget = this.rng.next() < clamp(0.56 + flight.xg * 0.7, 0.48, 0.88);
    if (onTarget) this.snapshot.stats[flight.fromTeam].shotsOnTarget += 1;
    const onTargetChance = clamp(0.56 + flight.xg * 0.7, 0.48, 0.88);
    const normalConversion = (flight.xg / onTargetChance) * 0.78 * (1 - saveFactor * (0.12 + physicalCoverage * 0.12));
    const conversionChance = flight.keeperAttempted
      ? clamp(0.24 + flight.xg * 0.25, 0.24, 0.48)
      : clamp(normalConversion, 0.01, 0.62);
    const goal = onTarget && this.rng.next() < conversionChance;
    if (goal) {
      this.snapshot.score[flight.fromTeam] += 1;
      const scorer = flight.passerId;
      const sim = this.snapshot.players.find((player) => player.id === scorer);
      if (sim) {
        sim.rating = clamp(sim.rating + 0.85, 4, 10);
        sim.confidence = clamp(sim.confidence + 15, -20, 20);
      }
      this.addEvent("goal", flight.fromTeam, scorer, `GOAL. ${scorer ? this.nameFor(scorer) : "The finish"} converts the chance.`, 3);
      this.prepareKickoff(defending, `${defending === "home" ? this.home.name : this.away.name} restart from the centre.`);
    } else {
      if (this.rng.next() < 0.08) this.cornerRestart(flight.fromTeam);
      else this.restart(defending);
    }
  }

  private applyPressureAndTackles() {
    if (!this.snapshot.ball.ownerId || this.ballFlight) return;
    const owner = this.snapshot.players.find((player) => player.id === this.snapshot.ball.ownerId);
    if (!owner) return;
    const tacklers = this.snapshot.players
      .filter((player) => player.team !== owner.team && !player.red && distance(player, owner) < 1.7)
      .sort((a, b) => distance(a, owner) - distance(b, owner));
    const tackler = tacklers[0];
    if (!tackler) return;
    const tacklerTactics = tackler.team === "home" ? this.snapshot.homeTactics : this.snapshot.awayTactics;
    const pressingAttemptBonus = tackler.intention === "press" ? 0.01 + tacklerTactics.pressing / 950 : 0;
    const tackleAttemptChance = 0.022 + pressingAttemptBonus;
    if (this.rng.next() > tackleAttemptChance) return;
    const tData = this.dataFor(tackler);
    const oData = this.dataFor(owner);
    const winChance = clamp(0.42 + (tData.attributes.tackling + tData.attributes.anticipation - oData.attributes.dribbling - oData.attributes.agility) / 220, 0.12, 0.78);
    if (this.rng.next() < winChance) {
      tackler.tackles += 1;
      tackler.rating = clamp(tackler.rating + 0.08, 4, 10);
      this.takePossession(tackler, true);
    } else if (this.rng.next() < 0.18 + tData.attributes.aggression / 400) {
      this.snapshot.stats[tackler.team].fouls += 1;
      const cardChance = 0.09 + tData.attributes.aggression / 700;
      if (this.rng.next() < cardChance) {
        if (tackler.yellow && this.rng.next() < 0.65) tackler.red = true;
        else tackler.yellow = true;
        this.addEvent("card", tackler.team, tackler.id, `${this.nameFor(tackler.id)} is ${tackler.red ? "sent off" : "booked"}.`, 2);
      }
      this.setPieceTicks = 20;
      this.addEvent("free-kick", owner.team, owner.id, `${this.nameFor(owner.id)} wins a free kick.`, 1);
      this.takePossession(owner, false);
      this.actionTimer = 4;
    }
  }

  private takePossession(player: SimPlayer, turnover: boolean) {
    this.carryCooldownTicks.delete(player.id);
    this.carrierTurnTargets.clear();
    this.snapshot.players.forEach((candidate) => { candidate.hasBall = false; });
    player.hasBall = true;
    player.touches += 1;
    this.snapshot.ball.ownerId = player.id;
    this.snapshot.ball.x = player.x;
    this.snapshot.ball.y = player.y;
    this.snapshot.ball.z = 0;
    if (Math.hypot(player.vx, player.vy) > 1) player.facing = Math.atan2(player.vy, player.vx);
    else player.facing = player.team === "home" ? 0 : Math.PI;
    const previous = this.snapshot.possession;
    this.snapshot.possession = player.team;
    if (turnover && previous !== player.team) {
      if ((player.team === "home" && player.x > 68) || (player.team === "away" && player.x < 37)) this.snapshot.stats[player.team].highRecoveries += 1;
      if (this.rng.next() < 0.055) this.addEvent("turnover", player.team, player.id, `${this.nameFor(player.id)} wins possession in a useful area.`, 1);
    }
    const pressure = this.localPressure(player);
    this.actionTimer = pressure > 2.5 ? 0.06 + this.rng.next() * 0.14 : 0.05 + this.rng.next() * 0.16;
  }

  private restart(team: TeamSide) {
    const goalkeeper = this.activeTeam(team).find((player) => this.dataFor(player).primaryPosition === "GK") ?? this.activeTeam(team)[0];
    if (goalkeeper) this.takePossession(goalkeeper, false);
  }

  private prepareKickoff(team: TeamSide, text: string, recordEvent = true) {
    for (const side of ["home", "away"] as TeamSide[]) {
      const tactics = side === "home" ? this.snapshot.homeTactics : this.snapshot.awayTactics;
      const teamPlayers = this.snapshot.players.filter((player) => player.team === side);
      FORMATIONS[tactics.formation].forEach((slot, index) => {
        const player = teamPlayers[index];
        if (!player || player.red) return;
        const ownHalfX = clamp(slot.x * 0.58, 4, 48);
        player.x = side === "home" ? ownHalfX : PITCH_LENGTH - ownHalfX;
        player.y = slot.y;
        player.targetX = player.x;
        player.targetY = player.y;
        player.vx = 0;
        player.vy = 0;
        player.hasBall = false;
        player.intention = "hold";
      });
    }
    const taker = this.activeTeam(team)
      .filter((player) => this.dataFor(player).primaryPosition !== "GK")
      .sort((a, b) => {
        const aData = this.dataFor(a);
        const bData = this.dataFor(b);
        const aForward = aData.primaryPosition === "ST" ? 20 : aData.primaryPosition === "AM" ? 10 : 0;
        const bForward = bData.primaryPosition === "ST" ? 20 : bData.primaryPosition === "AM" ? 10 : 0;
        return bForward + bData.attributes.passing - (aForward + aData.attributes.passing);
      })[0];
    if (!taker) return;
    const direction = team === "home" ? 1 : -1;
    taker.x = 52.5 - direction * 0.45;
    taker.y = 34;
    taker.targetX = taker.x;
    taker.targetY = taker.y;
    taker.facing = team === "home" ? 0 : Math.PI;
    taker.hasBall = true;
    for (const player of this.snapshot.players) {
      if (player.id === taker.id || player.red) continue;
      if (distance(player, { x: 52.5, y: 34 }) < 9.3) {
        player.x = player.team === "home" ? 43 : 62;
        player.targetX = player.x;
      }
    }
    this.snapshot.ball = { x: 52.5, y: 34, z: 0, vx: 0, vy: 0, ownerId: taker.id };
    this.snapshot.possession = team;
    this.lastPossession = team;
    this.ballFlight = undefined;
    this.setPieceTicks = 12;
    this.actionTimer = 0.8;
    if (recordEvent) this.addEvent("kickoff", team, taker.id, text, 2);
  }

  private cornerRestart(team: TeamSide) {
    this.snapshot.stats[team].corners += 1;
    this.setPieceTicks = 28;
    const candidates = this.activeTeam(team).filter((player) => this.dataFor(player).primaryPosition !== "GK").sort((a, b) => this.dataFor(b).attributes.crossing - this.dataFor(a).attributes.crossing);
    const taker = candidates[0];
    if (!taker) return this.restart(team);
    taker.x = team === "home" ? 103 : 2;
    taker.y = this.snapshot.ball.y < 34 ? 2 : 66;
    this.takePossession(taker, false);
    this.actionTimer = 3;
    this.addEvent("corner", team, taker.id, `${this.nameFor(taker.id)} prepares the corner.`, 1);
  }

  private isOffside(owner: SimPlayer, target: SimPlayer) {
    if (owner.team !== target.team) return false;
    const direction = owner.team === "home" ? 1 : -1;
    if ((target.x - 52.5) * direction <= 0 || (target.x - owner.x) * direction <= 0) return false;
    const defenders = this.activeTeam(owner.team === "home" ? "away" : "home").map((player) => player.x).sort((a, b) => owner.team === "home" ? b - a : a - b);
    const line = defenders[1] ?? defenders[0];
    return line !== undefined && (target.x - line) * direction > 0.6;
  }

  private updateFatigueAndHeat() {
    for (const player of this.snapshot.players) {
      if (player.red) continue;
      const data = this.dataFor(player);
      const tactics = player.team === "home" ? this.snapshot.homeTactics : this.snapshot.awayTactics;
      const defensiveLoad = this.snapshot.possession !== player.team ? 0.8 + tactics.pressing / 115 : 1;
      const workload = Math.hypot(player.vx, player.vy) * (player.intention === "press" ? 1.7 : 1) * defensiveLoad;
      player.fatigue = clamp(player.fatigue + workload * CLOCK_STEP * (115 - data.attributes.stamina) / 16000, 0, 100);
      const col = clamp(Math.floor(player.x / (PITCH_LENGTH / HEAT_COLS)), 0, HEAT_COLS - 1);
      const row = clamp(Math.floor(player.y / (PITCH_WIDTH / HEAT_ROWS)), 0, HEAT_ROWS - 1);
      player.heat[row * HEAT_COLS + col] += 1;
      if (!player.injured && player.fatigue > 72 && this.rng.next() < 0.000004 * (player.fatigue - 65)) {
        player.injured = true;
        this.addEvent("injury", player.team, player.id, `${this.nameFor(player.id)} is struggling with an injury.`, 2);
      }
      player.rating = clamp(player.rating - Math.max(0, player.fatigue - 85) * 0.00002, 4, 10);
    }
  }

  private reviewAi() {
    if (this.snapshot.clock < this.aiReviewAt) return;
    const losingBy = this.snapshot.score.home - this.snapshot.score.away;
    const late = this.snapshot.clock > 3600;
    if (losingBy > 0 && late) {
      this.snapshot.awayTactics.mentality = clamp(this.snapshot.awayTactics.mentality + 12, 0, 100);
      this.snapshot.awayTactics.pressing = clamp(this.snapshot.awayTactics.pressing + 10, 0, 100);
      this.snapshot.awayTactics.tempo = clamp(this.snapshot.awayTactics.tempo + 8, 0, 100);
      this.addEvent("tactical", "away", undefined, "The opposition raises its press and commits more runners.", 2);
    } else if (losingBy < 0 && late) {
      this.snapshot.awayTactics.mentality = clamp(this.snapshot.awayTactics.mentality - 8, 0, 100);
      this.snapshot.awayTactics.compactness = clamp(this.snapshot.awayTactics.compactness + 8, 0, 100);
      this.addEvent("tactical", "away", undefined, "The opposition narrows the block to protect its lead.", 2);
    } else if (this.snapshot.stats.home.possessionTicks > this.snapshot.stats.away.possessionTicks * 1.4) {
      this.snapshot.awayTactics.pressing = clamp(this.snapshot.awayTactics.pressing + 6, 0, 100);
      this.addEvent("tactical", "away", undefined, "The opposition adjusts its engagement to disrupt buildup.", 1);
    }
    this.makeAiSubstitution();
    this.aiReviewAt += 600 + this.rng.between(0, 240);
  }

  private makeAiSubstitution() {
    if (this.snapshot.clock < 3300) return;
    const tired = this.activeTeam("away").filter((player) => player.fatigue > 55 || player.injured).sort((a, b) => b.fatigue - a.fatigue)[0];
    if (!tired) return;
    const available = this.away.players.filter((player) => !this.snapshot.players.some((sim) => sim.id === player.id)).sort((a, b) => b.overall - a.overall)[0];
    if (!available) return;
    const index = this.snapshot.players.indexOf(tired);
    this.snapshot.players[index] = { ...tired, id: available.id, fatigue: 0, injured: false, yellow: false, rating: 6.5, heat: new Array(HEAT_COLS * HEAT_ROWS).fill(0) };
    this.addEvent("substitution", "away", available.id, `${available.lastName} enters for ${this.nameFor(tired.id)}.`, 1);
  }

  private analyzeTactics(): string[] {
    const notes: string[] = [];
    const home = this.snapshot.homeTactics;
    const away = this.snapshot.awayTactics;
    if (home.pressing > 70) notes.push("Your press is forcing earlier decisions, but the front line is accumulating fatigue.");
    if (home.defensiveLine > 68) notes.push("The high line is compressing midfield. Direct runs behind remain the main exposure.");
    if (home.width > 68) notes.push("Wide occupation is stretching the block and opening larger central distances in transition.");
    if (home.directness > 68) notes.push("Possession is moving forward quickly, with a lower completion rate and more second balls.");
    if (away.compactness > 67) notes.push("The opposition is protecting the center; wide progression is currently less crowded.");
    const total = this.snapshot.stats.home.possessionTicks + this.snapshot.stats.away.possessionTicks;
    if (total > 100) {
      const share = this.snapshot.stats.home.possessionTicks / total;
      if (share > 0.58) notes.push("You are controlling possession, though territory and chance quality still decide its value.");
      if (share < 0.42) notes.push("The opponent has more of the ball. Your transition structure is carrying more of the threat.");
    }
    return notes.slice(0, 3).length ? notes.slice(0, 3) : ["The structures are balanced. No clear tactical fault has emerged yet."];
  }

  private syncAssignments(team: TeamSide, tactics: TeamTactics) {
    const active = this.activeTeam(team);
    Object.values(tactics.assignments).forEach((assignment) => {
      const player = active.find((candidate) => candidate.id === assignment.playerId);
      if (player) {
        player.roleId = assignment.roleId;
        player.duty = assignment.duty;
      }
    });
  }

  private activeTeam(side: TeamSide) {
    return this.snapshot.players.filter((player) => player.team === side && !player.red);
  }

  private localPressure(subject: { x: number; y: number; team: TeamSide }) {
    return this.snapshot.players.filter((player) => player.team !== subject.team && !player.red && distance(player, subject) < 9).reduce((total, player) => total + (9 - distance(player, subject)) / 3, 0);
  }

  private dataFor(sim: SimPlayer) {
    return playerById(sim.team === "home" ? this.home : this.away, sim.id);
  }

  private nameFor(id: string) {
    const player = [...this.home.players, ...this.away.players].find((candidate) => candidate.id === id);
    return player ? player.lastName : "Player";
  }

  private addEvent(type: MatchEvent["type"], team: TeamSide | undefined, playerId: string | undefined, text: string, importance: 1 | 2 | 3) {
    this.snapshot.events.unshift({ id: `${Math.round(this.snapshot.clock * 10)}-${this.snapshot.events.length}`, minute: Math.floor(this.snapshot.clock / 60), type, team, playerId, text, importance });
    this.snapshot.events = this.snapshot.events.slice(0, 80);
  }

  private copySnapshot(): MatchSnapshot {
    return structuredClone(this.snapshot);
  }
}
