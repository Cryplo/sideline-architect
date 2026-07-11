import { describe, expect, it } from "vitest";
import { DEFAULT_GENERATION_SETTINGS, generateMatch } from "@/engine/generation";
import { MatchSimulation } from "@/engine/simulation";

describe("statistical balance smoke test", () => {
  it("keeps goals and shots inside broad soccer-like bands", () => {
    const results: { goals: number; shots: number; offsides: number; passes: number; completed: number; entries: number }[] = [];
    for (let matchIndex = 0; matchIndex < 12; matchIndex += 1) {
      const seed = `balance-${matchIndex}`;
      const generated = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed });
      const simulation = new MatchSimulation(generated.home, generated.away, generated.homeTactics, generated.awayTactics, seed);
      simulation.play();
      simulation.step(12500);
      results.push({
        goals: simulation.snapshot.score.home + simulation.snapshot.score.away,
        shots: simulation.snapshot.stats.home.shots + simulation.snapshot.stats.away.shots,
        offsides: simulation.snapshot.events.filter((event) => event.type === "offside").length,
        passes: simulation.snapshot.stats.home.passes + simulation.snapshot.stats.away.passes,
        completed: simulation.snapshot.stats.home.completedPasses + simulation.snapshot.stats.away.completedPasses,
        entries: simulation.snapshot.stats.home.finalThirdEntries + simulation.snapshot.stats.away.finalThirdEntries,
      });
    }
    const averageGoals = results.reduce((sum, match) => sum + match.goals, 0) / results.length;
    const averageShots = results.reduce((sum, match) => sum + match.shots, 0) / results.length;
    const averageOffsides = results.reduce((sum, match) => sum + match.offsides, 0) / results.length;
    const averagePasses = results.reduce((sum, match) => sum + match.passes, 0) / results.length;
    const passCompletion = results.reduce((sum, match) => sum + match.completed, 0) / results.reduce((sum, match) => sum + match.passes, 0);
    const averageEntries = results.reduce((sum, match) => sum + match.entries, 0) / results.length;
    const evidence = JSON.stringify({ averageGoals, averageShots, averagePasses, passCompletion, results });
    expect(averageGoals, evidence).toBeGreaterThan(0.8);
    expect(averageGoals, evidence).toBeLessThan(4);
    expect(averageShots, evidence).toBeGreaterThan(6);
    expect(averageShots, evidence).toBeLessThan(36);
    expect(averageOffsides, evidence).toBeLessThan(8);
    expect(averagePasses, evidence).toBeGreaterThan(140);
    expect(averagePasses, evidence).toBeLessThan(550);
    expect(passCompletion, evidence).toBeGreaterThan(0.72);
    expect(passCompletion, evidence).toBeLessThan(0.91);
    expect(averageEntries, evidence).toBeGreaterThan(10);
  }, 30_000);
});
