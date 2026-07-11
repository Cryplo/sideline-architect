import { describe, expect, it } from "vitest";
import { useGameStore } from "@/store/game-store";

describe("squad generation store", () => {
  it("creates different squads for a new seed and reproduces a fixed seed", () => {
    const store = useGameStore.getState();
    store.regenerate("generator-check-a");
    const first = useGameStore.getState();
    const firstIds = first.home.players.map((player) => player.id);
    expect(first.settings.seed).toBe("generator-check-a");
    expect(first.settingsOpen).toBe(false);

    first.regenerate("generator-check-b");
    const second = useGameStore.getState();
    expect(second.home.players.map((player) => player.id)).not.toEqual(firstIds);
    expect(second.settings.seed).toBe("generator-check-b");

    second.regenerate("generator-check-a");
    expect(useGameStore.getState().home.players.map((player) => player.id)).toEqual(firstIds);
  });
});
