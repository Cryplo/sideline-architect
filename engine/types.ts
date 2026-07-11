export type TeamSide = "home" | "away";
export type Position = "GK" | "CB" | "FB" | "DM" | "CM" | "AM" | "W" | "ST";
export type Duty = "defend" | "support" | "attack";
export type MatchPhase = "defending" | "defensive-transition" | "possession" | "attacking-transition" | "set-piece";
export type FormationId = "4-3-3" | "4-2-3-1" | "4-4-2" | "3-4-2-1" | "4-1-4-1" | "4-3-2-1" | "4-2-2-2" | "3-5-2" | "3-4-3" | "5-3-2" | "5-4-1" | "4-1-2-1-2";

export interface Attributes {
  firstTouch: number;
  passing: number;
  longPassing: number;
  crossing: number;
  dribbling: number;
  finishing: number;
  heading: number;
  tackling: number;
  marking: number;
  technique: number;
  decisions: number;
  anticipation: number;
  composure: number;
  vision: number;
  concentration: number;
  offBall: number;
  positioning: number;
  teamwork: number;
  workRate: number;
  aggression: number;
  flair: number;
  acceleration: number;
  pace: number;
  agility: number;
  strength: number;
  stamina: number;
  jumping: number;
  shotStopping: number;
  handling: number;
  sweeping: number;
}

export interface Player {
  id: string;
  firstName: string;
  lastName: string;
  number: number;
  age: number;
  nationality: string;
  height: number;
  preferredFoot: "L" | "R";
  weakFoot: number;
  primaryPosition: Position;
  secondaryPositions: Position[];
  attributes: Attributes;
  overall: number;
  potential: number;
  roleSuitability: Record<string, number>;
  condition: number;
  morale: number;
}

export interface Squad {
  id: string;
  name: string;
  shortName: string;
  color: string;
  accent: string;
  players: Player[];
  startingIds: string[];
  benchIds: string[];
}

export interface GenerationSettings {
  seed: string;
  homeName: string;
  awayName: string;
  homeQuality: number;
  awayQuality: number;
  abilitySpread: number;
  ageProfile: "developing" | "balanced" | "experienced";
  identity: "balanced" | "possession" | "pressing" | "counter" | "direct";
  specialistRate: number;
  physicalTechnicalBias: number;
}

export interface PlayerInstruction {
  pressing: "less" | "normal" | "more";
  risk: "safer" | "normal" | "expressive";
  movement: "hold" | "normal" | "roam";
  forwardRuns: "less" | "normal" | "more";
  tackling: "stay-on-feet" | "normal" | "harder";
}

export interface PlayerAssignment {
  playerId: string;
  roleId: string;
  duty: Duty;
  instruction: PlayerInstruction;
}

export interface TeamTactics {
  formation: FormationId;
  mentality: number;
  width: number;
  tempo: number;
  directness: number;
  defensiveLine: number;
  engagementLine: number;
  pressing: number;
  compactness: number;
  counter: boolean;
  counterPress: boolean;
  buildUp: "short" | "mixed" | "direct";
  focus: "left" | "center" | "right" | "balanced";
  assignments: Record<string, PlayerAssignment>;
}

export interface Vector {
  x: number;
  y: number;
}

export type Intention =
  | "hold"
  | "support"
  | "run"
  | "press"
  | "cover"
  | "mark"
  | "recover"
  | "pass"
  | "carry"
  | "shoot";

export interface SimPlayer {
  id: string;
  team: TeamSide;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  facing: number;
  fatigue: number;
  confidence: number;
  yellow: boolean;
  red: boolean;
  injured: boolean;
  hasBall: boolean;
  intention: Intention;
  roleId: string;
  duty: Duty;
  rating: number;
  touches: number;
  passes: number;
  completedPasses: number;
  shots: number;
  tackles: number;
  heat: number[];
}

export interface MatchEvent {
  id: string;
  minute: number;
  type: "kickoff" | "goal" | "shot" | "save" | "corner" | "free-kick" | "offside" | "card" | "injury" | "substitution" | "tactical" | "turnover" | "full-time";
  team?: TeamSide;
  playerId?: string;
  text: string;
  importance: 1 | 2 | 3;
}

export interface TeamStats {
  possessionTicks: number;
  shots: number;
  shotsOnTarget: number;
  xg: number;
  passes: number;
  completedPasses: number;
  finalThirdEntries: number;
  highRecoveries: number;
  fouls: number;
  corners: number;
}

export interface MatchSnapshot {
  id: string;
  seed: string;
  clock: number;
  status: "ready" | "playing" | "paused" | "half-time" | "finished";
  score: { home: number; away: number };
  possession: TeamSide;
  phase: Record<TeamSide, MatchPhase>;
  players: SimPlayer[];
  ball: Vector & { z: number; vx: number; vy: number; ownerId?: string };
  events: MatchEvent[];
  stats: Record<TeamSide, TeamStats>;
  homeTactics: TeamTactics;
  awayTactics: TeamTactics;
  tacticalNotes: string[];
}

export interface RoleDefinition {
  id: string;
  name: string;
  positions: Position[];
  description: string;
  preferredDuty: Duty;
  width: number;
  depth: number;
  press: number;
  risk: number;
  attributeWeights: Partial<Record<keyof Attributes, number>>;
}

export type WorkerCommand =
  | { type: "INIT"; home: Squad; away: Squad; homeTactics: TeamTactics; awayTactics: TeamTactics; seed: string }
  | { type: "PLAY" }
  | { type: "PAUSE" }
  | { type: "SET_SPEED"; speed: number }
  | { type: "UPDATE_TACTICS"; tactics: TeamTactics }
  | { type: "SUBSTITUTE"; outId: string; inId: string }
  | { type: "RESET" };

export type WorkerMessage =
  | { type: "SNAPSHOT"; snapshot: MatchSnapshot }
  | { type: "ERROR"; message: string };
