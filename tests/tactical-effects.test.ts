import { describe, expect, it } from "vitest";
import { DEFAULT_GENERATION_SETTINGS, generateMatch } from "@/engine/generation";
import { MatchSimulation } from "@/engine/simulation";

function runWithPressing(pressing: number) {
  const generated = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "press-comparison" });
  const tactics = { ...generated.homeTactics, pressing };
  const simulation = new MatchSimulation(generated.home, generated.away, tactics, generated.awayTactics, "press-common");
  simulation.play();
  simulation.step(4000);
  return simulation.snapshot;
}

describe("tactical tradeoffs", () => {
  it("high pressing increases the home team's average fatigue", () => {
    const low = runWithPressing(25);
    const high = runWithPressing(85);
    const average = (snapshot: typeof low) => snapshot.players.filter((player) => player.team === "home").reduce((sum, player) => sum + player.fatigue, 0) / 11;
    expect(average(high)).toBeGreaterThan(average(low));
  });

  it("exposes tactical observations for extreme settings", () => {
    const generated = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "notes" });
    const simulation = new MatchSimulation(generated.home, generated.away, { ...generated.homeTactics, pressing: 90, defensiveLine: 80, width: 80 }, generated.awayTactics, "notes");
    simulation.play();
    simulation.step(300);
    expect(simulation.snapshot.tacticalNotes.some((note) => note.toLowerCase().includes("press"))).toBe(true);
    expect(simulation.snapshot.tacticalNotes.some((note) => note.toLowerCase().includes("high line"))).toBe(true);
  });
});
