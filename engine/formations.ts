import type { FormationId, Position, TeamTactics, Vector } from "./types";

export interface FormationSlot extends Vector {
  key: string;
  position: Position;
  side: "left" | "center" | "right";
}

export const FORMATIONS: Record<FormationId, FormationSlot[]> = {
  "4-3-3": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 },
    { key: "lb", position: "FB", side: "left", x: 23, y: 10 },
    { key: "lcb", position: "CB", side: "left", x: 19, y: 25 },
    { key: "rcb", position: "CB", side: "right", x: 19, y: 43 },
    { key: "rb", position: "FB", side: "right", x: 23, y: 58 },
    { key: "dm", position: "DM", side: "center", x: 38, y: 34 },
    { key: "lcm", position: "CM", side: "left", x: 51, y: 22 },
    { key: "rcm", position: "CM", side: "right", x: 51, y: 46 },
    { key: "lw", position: "W", side: "left", x: 73, y: 10 },
    { key: "st", position: "ST", side: "center", x: 78, y: 34 },
    { key: "rw", position: "W", side: "right", x: 73, y: 58 },
  ],
  "4-2-3-1": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 },
    { key: "lb", position: "FB", side: "left", x: 23, y: 10 },
    { key: "lcb", position: "CB", side: "left", x: 19, y: 25 },
    { key: "rcb", position: "CB", side: "right", x: 19, y: 43 },
    { key: "rb", position: "FB", side: "right", x: 23, y: 58 },
    { key: "ldm", position: "DM", side: "left", x: 40, y: 25 },
    { key: "rdm", position: "DM", side: "right", x: 40, y: 43 },
    { key: "lam", position: "W", side: "left", x: 63, y: 11 },
    { key: "am", position: "AM", side: "center", x: 62, y: 34 },
    { key: "ram", position: "W", side: "right", x: 63, y: 57 },
    { key: "st", position: "ST", side: "center", x: 79, y: 34 },
  ],
  "4-4-2": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 },
    { key: "lb", position: "FB", side: "left", x: 23, y: 10 },
    { key: "lcb", position: "CB", side: "left", x: 19, y: 25 },
    { key: "rcb", position: "CB", side: "right", x: 19, y: 43 },
    { key: "rb", position: "FB", side: "right", x: 23, y: 58 },
    { key: "lm", position: "W", side: "left", x: 50, y: 9 },
    { key: "lcm", position: "CM", side: "left", x: 47, y: 26 },
    { key: "rcm", position: "CM", side: "right", x: 47, y: 42 },
    { key: "rm", position: "W", side: "right", x: 50, y: 59 },
    { key: "lst", position: "ST", side: "left", x: 76, y: 26 },
    { key: "rst", position: "ST", side: "right", x: 76, y: 42 },
  ],
  "3-4-2-1": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 },
    { key: "lcb", position: "CB", side: "left", x: 20, y: 18 },
    { key: "cb", position: "CB", side: "center", x: 17, y: 34 },
    { key: "rcb", position: "CB", side: "right", x: 20, y: 50 },
    { key: "lwb", position: "FB", side: "left", x: 43, y: 7 },
    { key: "lcm", position: "CM", side: "left", x: 43, y: 26 },
    { key: "rcm", position: "CM", side: "right", x: 43, y: 42 },
    { key: "rwb", position: "FB", side: "right", x: 43, y: 61 },
    { key: "lam", position: "AM", side: "left", x: 65, y: 24 },
    { key: "ram", position: "AM", side: "right", x: 65, y: 44 },
    { key: "st", position: "ST", side: "center", x: 80, y: 34 },
  ],
  "4-1-4-1": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 }, { key: "lb", position: "FB", side: "left", x: 22, y: 9 }, { key: "lcb", position: "CB", side: "left", x: 19, y: 25 }, { key: "rcb", position: "CB", side: "right", x: 19, y: 43 }, { key: "rb", position: "FB", side: "right", x: 22, y: 59 },
    { key: "dm", position: "DM", side: "center", x: 38, y: 34 }, { key: "lm", position: "W", side: "left", x: 54, y: 9 }, { key: "lcm", position: "CM", side: "left", x: 52, y: 25 }, { key: "rcm", position: "CM", side: "right", x: 52, y: 43 }, { key: "rm", position: "W", side: "right", x: 54, y: 59 }, { key: "st", position: "ST", side: "center", x: 79, y: 34 },
  ],
  "4-3-2-1": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 }, { key: "lb", position: "FB", side: "left", x: 22, y: 10 }, { key: "lcb", position: "CB", side: "left", x: 19, y: 25 }, { key: "rcb", position: "CB", side: "right", x: 19, y: 43 }, { key: "rb", position: "FB", side: "right", x: 22, y: 58 },
    { key: "lcm", position: "CM", side: "left", x: 46, y: 20 }, { key: "dm", position: "DM", side: "center", x: 41, y: 34 }, { key: "rcm", position: "CM", side: "right", x: 46, y: 48 }, { key: "lam", position: "AM", side: "left", x: 65, y: 25 }, { key: "ram", position: "AM", side: "right", x: 65, y: 43 }, { key: "st", position: "ST", side: "center", x: 80, y: 34 },
  ],
  "4-2-2-2": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 }, { key: "lb", position: "FB", side: "left", x: 22, y: 9 }, { key: "lcb", position: "CB", side: "left", x: 19, y: 25 }, { key: "rcb", position: "CB", side: "right", x: 19, y: 43 }, { key: "rb", position: "FB", side: "right", x: 22, y: 59 },
    { key: "ldm", position: "DM", side: "left", x: 41, y: 26 }, { key: "rdm", position: "DM", side: "right", x: 41, y: 42 }, { key: "lam", position: "AM", side: "left", x: 61, y: 18 }, { key: "ram", position: "AM", side: "right", x: 61, y: 50 }, { key: "lst", position: "ST", side: "left", x: 77, y: 27 }, { key: "rst", position: "ST", side: "right", x: 77, y: 41 },
  ],
  "3-5-2": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 }, { key: "lcb", position: "CB", side: "left", x: 20, y: 18 }, { key: "cb", position: "CB", side: "center", x: 17, y: 34 }, { key: "rcb", position: "CB", side: "right", x: 20, y: 50 },
    { key: "lwb", position: "FB", side: "left", x: 45, y: 7 }, { key: "lcm", position: "CM", side: "left", x: 45, y: 23 }, { key: "dm", position: "DM", side: "center", x: 40, y: 34 }, { key: "rcm", position: "CM", side: "right", x: 45, y: 45 }, { key: "rwb", position: "FB", side: "right", x: 45, y: 61 }, { key: "lst", position: "ST", side: "left", x: 76, y: 27 }, { key: "rst", position: "ST", side: "right", x: 76, y: 41 },
  ],
  "3-4-3": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 }, { key: "lcb", position: "CB", side: "left", x: 20, y: 18 }, { key: "cb", position: "CB", side: "center", x: 17, y: 34 }, { key: "rcb", position: "CB", side: "right", x: 20, y: 50 },
    { key: "lwb", position: "FB", side: "left", x: 44, y: 8 }, { key: "lcm", position: "CM", side: "left", x: 44, y: 27 }, { key: "rcm", position: "CM", side: "right", x: 44, y: 41 }, { key: "rwb", position: "FB", side: "right", x: 44, y: 60 }, { key: "lw", position: "W", side: "left", x: 72, y: 12 }, { key: "st", position: "ST", side: "center", x: 79, y: 34 }, { key: "rw", position: "W", side: "right", x: 72, y: 56 },
  ],
  "5-3-2": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 }, { key: "lwb", position: "FB", side: "left", x: 27, y: 6 }, { key: "lcb", position: "CB", side: "left", x: 19, y: 20 }, { key: "cb", position: "CB", side: "center", x: 17, y: 34 }, { key: "rcb", position: "CB", side: "right", x: 19, y: 48 }, { key: "rwb", position: "FB", side: "right", x: 27, y: 62 },
    { key: "lcm", position: "CM", side: "left", x: 48, y: 22 }, { key: "dm", position: "DM", side: "center", x: 43, y: 34 }, { key: "rcm", position: "CM", side: "right", x: 48, y: 46 }, { key: "lst", position: "ST", side: "left", x: 75, y: 27 }, { key: "rst", position: "ST", side: "right", x: 75, y: 41 },
  ],
  "5-4-1": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 }, { key: "lwb", position: "FB", side: "left", x: 27, y: 6 }, { key: "lcb", position: "CB", side: "left", x: 19, y: 20 }, { key: "cb", position: "CB", side: "center", x: 17, y: 34 }, { key: "rcb", position: "CB", side: "right", x: 19, y: 48 }, { key: "rwb", position: "FB", side: "right", x: 27, y: 62 },
    { key: "lm", position: "W", side: "left", x: 50, y: 9 }, { key: "lcm", position: "CM", side: "left", x: 47, y: 27 }, { key: "rcm", position: "CM", side: "right", x: 47, y: 41 }, { key: "rm", position: "W", side: "right", x: 50, y: 59 }, { key: "st", position: "ST", side: "center", x: 76, y: 34 },
  ],
  "4-1-2-1-2": [
    { key: "gk", position: "GK", side: "center", x: 7, y: 34 }, { key: "lb", position: "FB", side: "left", x: 23, y: 9 }, { key: "lcb", position: "CB", side: "left", x: 19, y: 25 }, { key: "rcb", position: "CB", side: "right", x: 19, y: 43 }, { key: "rb", position: "FB", side: "right", x: 23, y: 59 },
    { key: "dm", position: "DM", side: "center", x: 39, y: 34 }, { key: "lcm", position: "CM", side: "left", x: 50, y: 22 }, { key: "rcm", position: "CM", side: "right", x: 50, y: 46 }, { key: "am", position: "AM", side: "center", x: 64, y: 34 }, { key: "lst", position: "ST", side: "left", x: 78, y: 27 }, { key: "rst", position: "ST", side: "right", x: 78, y: 41 },
  ],
};

export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];

export const DEFAULT_INSTRUCTION = {
  pressing: "normal" as const,
  risk: "normal" as const,
  movement: "normal" as const,
  forwardRuns: "normal" as const,
  tackling: "normal" as const,
};

export function createDefaultTactics(): TeamTactics {
  return {
    formation: "4-3-3",
    mentality: 50,
    width: 52,
    tempo: 55,
    directness: 42,
    defensiveLine: 54,
    engagementLine: 57,
    pressing: 58,
    compactness: 62,
    counter: true,
    counterPress: true,
    buildUp: "short",
    focus: "balanced",
    assignments: {},
  };
}
