import { describe, expect, it } from "vitest";
import { DEFAULT_GENERATION_SETTINGS, generateMatch, NAME_POOLS } from "@/engine/generation";
import { FORMATIONS } from "@/engine/formations";

describe("fictional squad generation", () => {
  it("generates two valid 26-player squads and legal elevens", () => {
    const generated = generateMatch(DEFAULT_GENERATION_SETTINGS);
    expect(generated.home.players).toHaveLength(26);
    expect(generated.away.players).toHaveLength(26);
    expect(new Set(generated.home.startingIds).size).toBe(11);
    expect(new Set(generated.away.startingIds).size).toBe(11);
    expect(generated.home.startingIds.every((id) => generated.home.players.some((player) => player.id === id))).toBe(true);
    expect(generated.home.players.filter((player) => player.primaryPosition === "GK")).toHaveLength(3);
  });

  it("gives number one to the highest-rated goalkeeper", () => {
    const { home, away } = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "keeper-numbers" });
    for (const squad of [home, away]) {
      const goalkeepers = squad.players.filter((player) => player.primaryPosition === "GK").sort((a, b) => b.overall - a.overall);
      expect(goalkeepers[0].number).toBe(1);
      expect(new Set(squad.players.map((player) => player.number)).size).toBe(26);
    }
  });

  it("assigns traditional numbers to the best players in each position", () => {
    const { home } = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "traditional-numbers" });
    const bestAt = (position: typeof home.players[number]["primaryPosition"]) => home.players
      .filter((player) => player.primaryPosition === position)
      .sort((a, b) => b.overall - a.overall)[0];
    expect(bestAt("FB").number).toBe(2);
    expect(bestAt("CB").number).toBe(4);
    expect(bestAt("DM").number).toBe(6);
    expect(bestAt("W").number).toBe(7);
    expect(bestAt("CM").number).toBe(8);
    expect(bestAt("ST").number).toBe(9);
    expect(bestAt("AM").number).toBe(10);
    expect(new Set(home.players.map((player) => player.number)).size).toBe(26);
  });

  it("is deterministic for the same settings and seed", () => {
    const first = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "repeatable" });
    const second = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "repeatable" });
    expect(first.home.players).toEqual(second.home.players);
    expect(first.away.players).toEqual(second.away.players);
    expect(first.homeTactics).toEqual(second.homeTactics);
  });

  it("creates correlated, bounded attributes and multiple role fits", () => {
    const { home } = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "attributes" });
    for (const player of home.players) {
      expect(Object.values(player.attributes).every((value) => value >= 18 && value <= 98)).toBe(true);
      expect(Object.keys(player.roleSuitability).length).toBeGreaterThan(15);
      expect(player.potential).toBeGreaterThanOrEqual(player.overall);
    }
  });

  it("generates names from the selected nationality's pool", () => {
    const { home, away } = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "national-name-pools" });
    for (const player of [...home.players, ...away.players]) {
      const pool = NAME_POOLS[player.nationality as keyof typeof NAME_POOLS];
      expect(pool).toBeDefined();
      expect((pool.first as readonly string[])).toContain(player.firstName);
      expect((pool.last as readonly string[])).toContain(player.lastName);
    }
    expect(Object.keys(NAME_POOLS)).toHaveLength(24);
    expect(Object.values(NAME_POOLS).reduce((sum, pool) => sum + pool.first.length + pool.last.length, 0)).toBeGreaterThanOrEqual(480);
  });

  it("defines eleven slots for every supported formation", () => {
    expect(Object.keys(FORMATIONS)).toHaveLength(12);
    for (const slots of Object.values(FORMATIONS)) {
      expect(slots).toHaveLength(11);
      expect(new Set(slots.map((slot) => slot.key)).size).toBe(11);
      expect(slots.filter((slot) => slot.position === "GK")).toHaveLength(1);
      expect(slots.every((slot) => slot.x >= 0 && slot.x <= 105 && slot.y >= 0 && slot.y <= 68)).toBe(true);
    }
  });
});
