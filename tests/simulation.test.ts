import { describe, expect, it } from "vitest";
import { DEFAULT_GENERATION_SETTINGS, generateMatch } from "@/engine/generation";
import { calculateAttackingPassAdjustment, calculateMovementSpeed, calculatePassBallSpeed, calculatePassingLaneRisk, calculatePassScore, calculateShotAngleQuality, calculateShotBallSpeed, MatchSimulation } from "@/engine/simulation";

function createSimulation(seed = "sim-test") {
  const generated = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed });
  return {
    generated,
    simulation: new MatchSimulation(generated.home, generated.away, generated.homeTactics, generated.awayTactics, seed),
  };
}

describe("deterministic match simulation", () => {
  it("starts with 22 legal players and a single ball owner", () => {
    const { simulation } = createSimulation();
    expect(simulation.snapshot.players).toHaveLength(22);
    expect(simulation.snapshot.players.filter((player) => player.hasBall)).toHaveLength(1);
    expect(simulation.snapshot.ball.ownerId).toBeTruthy();
    expect(simulation.snapshot.ball.x).toBe(52.5);
    expect(simulation.snapshot.ball.y).toBe(34);
  });

  it("prepares centre-circle kickoffs for match and phase restarts", () => {
    const { simulation } = createSimulation("kickoff-restarts");
    (simulation as unknown as { prepareKickoff: (team: "home" | "away", text: string) => void }).prepareKickoff("away", "Restart from the centre.");
    const owner = simulation.snapshot.players.find((player) => player.id === simulation.snapshot.ball.ownerId)!;
    expect(simulation.snapshot.possession).toBe("away");
    expect(simulation.snapshot.ball.x).toBe(52.5);
    expect(simulation.snapshot.ball.y).toBe(34);
    expect(owner.team).toBe("away");
    expect(Math.abs(owner.x - 52.5)).toBeLessThan(1);
    expect(simulation.snapshot.players.filter((player) => player.team === "home").every((player) => player.x <= 52.5)).toBe(true);
    expect(simulation.snapshot.players.filter((player) => player.team === "away").every((player) => player.x >= 52.5)).toBe(true);
    expect(simulation.snapshot.players.filter((player) => player.id !== owner.id).every((player) => Math.hypot(player.x - 52.5, player.y - 34) >= 9.15)).toBe(true);
    expect(simulation.snapshot.events.at(-1)?.type).toBe("kickoff");
  });

  it("produces identical match state from identical inputs", () => {
    const first = createSimulation("same-match").simulation;
    const second = createSimulation("same-match").simulation;
    first.play();
    second.play();
    for (let tick = 0; tick < 1200; tick += 1) {
      first.step();
      second.step();
    }
    expect(first.snapshot.score).toEqual(second.snapshot.score);
    expect(first.snapshot.events).toEqual(second.snapshot.events);
    expect(first.snapshot.players.map(({ x, y, fatigue, touches }) => ({ x, y, fatigue, touches }))).toEqual(second.snapshot.players.map(({ x, y, fatigue, touches }) => ({ x, y, fatigue, touches })));
  });

  it("keeps all active entities inside the pitch", () => {
    const { simulation } = createSimulation("bounds");
    simulation.play();
    simulation.step(3000);
    for (const player of simulation.snapshot.players.filter((candidate) => !candidate.red)) {
      expect(player.x).toBeGreaterThanOrEqual(0);
      expect(player.x).toBeLessThanOrEqual(105);
      expect(player.y).toBeGreaterThanOrEqual(0);
      expect(player.y).toBeLessThanOrEqual(68);
    }
  });

  it("compresses the match clock without accelerating 1x physical movement", () => {
    const { simulation } = createSimulation("real-time-motion");
    const start = new Map(simulation.snapshot.players.map((player) => [player.id, { x: player.x, y: player.y }]));
    simulation.play();
    simulation.step(20);
    const maxDisplacement = Math.max(...simulation.snapshot.players.map((player) => {
      const origin = start.get(player.id)!;
      return Math.hypot(player.x - origin.x, player.y - origin.y);
    }));
    expect(simulation.snapshot.clock).toBeCloseTo(9, 5);
    expect(maxDisplacement).toBeGreaterThan(1);
    expect(maxDisplacement).toBeLessThan(9);
  });

  it("records final-third entries only when the ball crosses the boundary", () => {
    const { simulation } = createSimulation("final-third-entry");
    const tracker = simulation as unknown as { recordFinalThirdEntry: (team: "home" | "away", previousX: number, currentX: number) => void };
    tracker.recordFinalThirdEntry("home", 69.5, 71);
    tracker.recordFinalThirdEntry("home", 72, 74);
    tracker.recordFinalThirdEntry("away", 36, 34);
    tracker.recordFinalThirdEntry("away", 33, 31);
    expect(simulation.snapshot.stats.home.finalThirdEntries).toBe(1);
    expect(simulation.snapshot.stats.away.finalThirdEntries).toBe(1);
  });

  it("keeps both teams in compact, ball-relative structures", () => {
    const { generated, simulation } = createSimulation("compact-shapes");
    simulation.play();
    simulation.step(700);
    for (const side of ["home", "away"] as const) {
      const squad = generated[side];
      const players = simulation.snapshot.players.filter((player) => player.team === side && !player.red && squad.players.find((data) => data.id === player.id)?.primaryPosition !== "GK");
      const x = players.map((player) => player.x);
      const y = players.map((player) => player.y);
      const nearestTeammate = players.map((player) => Math.min(...players.filter((other) => other.id !== player.id).map((other) => Math.hypot(player.x - other.x, player.y - other.y))));
      const nearestOpponent = players.map((player) => Math.min(...simulation.snapshot.players.filter((other) => other.team !== side && !other.red).map((other) => Math.hypot(player.x - other.x, player.y - other.y))));
      expect(Math.max(...x) - Math.min(...x)).toBeLessThan(70);
      expect(Math.max(...y) - Math.min(...y)).toBeLessThan(60);
      expect(nearestTeammate.reduce((sum, value) => sum + value, 0) / nearestTeammate.length).toBeLessThan(17);
      expect(nearestOpponent.reduce((sum, value) => sum + value, 0) / nearestOpponent.length).toBeLessThan(15);
    }
  });

  it("moves the majority of the possession team forward with an advanced attack", () => {
    const { generated, simulation } = createSimulation("collective-attack");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    owner.x = 72;
    owner.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step();
    const outfield = simulation.snapshot.players.filter((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK");
    expect(outfield.filter((player) => player.targetX > player.x + 1).length).toBeGreaterThanOrEqual(7);
    expect(outfield.filter((player) => player.intention === "run").length).toBeGreaterThanOrEqual(5);
    const targetWidth = Math.max(...outfield.map((player) => player.targetY)) - Math.min(...outfield.map((player) => player.targetY));
    expect(targetWidth).toBeGreaterThan(50);
  });

  it("retreats collectively and protects the shooting lane near its own box", () => {
    const { generated, simulation } = createSimulation("box-defense");
    const owner = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "ST")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    owner.x = 24;
    owner.y = 32;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "away";
    simulation.play();
    simulation.step();
    const defenders = simulation.snapshot.players.filter((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK");
    expect(defenders.filter((player) => player.targetX < player.x - 1).length).toBeGreaterThanOrEqual(7);
    expect(defenders.filter((player) => player.targetX < owner.x && Math.abs(player.targetY - 34) < 8).length).toBeGreaterThanOrEqual(3);
    expect(defenders.some((player) => player.intention === "press")).toBe(true);
  });

  it("shifts as a formation without swarming across the pitch after a flank switch", () => {
    const { generated, simulation } = createSimulation("flank-switch-shape");
    const owner = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "W")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    owner.x = 52;
    owner.y = 60;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "away";
    simulation.play();
    simulation.step();
    const firstTargets = new Map(simulation.snapshot.players.filter((player) => player.team === "home").map((player) => [player.id, player.targetY]));
    owner.y = 8;
    simulation.snapshot.ball.y = 8;
    simulation.step();
    const defenders = simulation.snapshot.players.filter((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK");
    const averageShift = defenders.reduce((sum, player) => sum + Math.abs(player.targetY - firstTargets.get(player.id)!), 0) / defenders.length;
    expect(averageShift).toBeLessThan(16);
    expect(defenders.filter((player) => player.intention === "press").length).toBeLessThanOrEqual(2);
  });

  it("urgently returns a displaced defender to their formation zone", () => {
    const { generated, simulation } = createSimulation("shape-recovery");
    const defender = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "CB")!;
    const owner = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "W")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    defender.x = 70;
    defender.y = 64;
    owner.x = 58;
    owner.y = 6;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "away";
    simulation.play();
    simulation.step();
    expect(defender.intention).toBe("recover");
    expect(defender.targetX).toBeLessThan(defender.x - 10);
    expect(defender.targetY).toBeLessThan(defender.y - 15);
  });

  it("prefers a safe backward recycle over a crowded forward pass", () => {
    const base = { passDistance: 13, directness: 50, carrierPressure: 2, technicalFit: 0 };
    const backward = calculatePassScore({ ...base, progress: -6, targetPressure: 0.5, laneRisk: 0.2 });
    const crowdedForward = calculatePassScore({ ...base, progress: 7, targetPressure: 3.2, laneRisk: 1.8 });
    expect(backward).toBeGreaterThan(crowdedForward + 8);
  });

  it("treats an opponent directly between passer and receiver as a blocked lane", () => {
    const directBlock = calculatePassingLaneRisk({ x: 20, y: 30 }, { x: 45, y: 30 }, [{ x: 32, y: 30.5, anticipation: 70 }]);
    const offsetDefender = calculatePassingLaneRisk({ x: 20, y: 30 }, { x: 45, y: 30 }, [{ x: 32, y: 35, anticipation: 70 }]);
    expect(directBlock).toBeGreaterThan(10);
    expect(directBlock).toBeGreaterThan(offsetDefender * 5);
  });

  it("prioritizes a clear advancing pass over a safe lateral option", () => {
    const base = { passDistance: 14, targetPressure: 0.7, directness: 50, carrierPressure: 0.5, technicalFit: 0 };
    const advancing = calculatePassScore({ ...base, progress: 10, laneRisk: 0.15 });
    const lateral = calculatePassScore({ ...base, progress: 0, laneRisk: 0.15 });
    expect(advancing).toBeGreaterThan(lateral + 4);
  });

  it("uses pace ratings to create measurably different movement", () => {
    const slowData = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "pace-effect" });
    const fastData = generateMatch({ ...DEFAULT_GENERATION_SETTINGS, seed: "pace-effect" });
    slowData.home.players.forEach((player) => { player.attributes.pace = 20; player.attributes.acceleration = 20; });
    fastData.home.players.forEach((player) => { player.attributes.pace = 98; player.attributes.acceleration = 98; });
    const slow = new MatchSimulation(slowData.home, slowData.away, slowData.homeTactics, slowData.awayTactics, "pace-effect");
    const fast = new MatchSimulation(fastData.home, fastData.away, fastData.homeTactics, fastData.awayTactics, "pace-effect");
    const slowStart = new Map(slow.snapshot.players.map((player) => [player.id, { x: player.x, y: player.y }]));
    const fastStart = new Map(fast.snapshot.players.map((player) => [player.id, { x: player.x, y: player.y }]));
    slow.play();
    fast.play();
    slow.step(20);
    fast.step(20);
    const averageHomeDisplacement = (simulation: MatchSimulation, origins: Map<string, { x: number; y: number }>) => simulation.snapshot.players.filter((player) => player.team === "home").reduce((sum, player) => {
      const origin = origins.get(player.id)!;
      return sum + Math.hypot(player.x - origin.x, player.y - origin.y);
    }, 0) / 11;
    expect(averageHomeDisplacement(fast, fastStart)).toBeGreaterThan(averageHomeDisplacement(slow, slowStart) * 1.35);
  });

  it("selects meaningfully different speeds for positioning, support, and sprints", () => {
    const speed = (intention: Parameters<typeof calculateMovementSpeed>[0]["intention"]) => calculateMovementSpeed({
      intention,
      pace: 72,
      stamina: 72,
      workRate: 72,
      fatigue: 10,
      distance: 12,
    });
    expect(speed("support")).toBeGreaterThan(speed("hold") * 2);
    expect(speed("press")).toBeGreaterThan(speed("support") * 1.65);
    expect(speed("recover")).toBeGreaterThan(5);
  });

  it("separates realistic walking and elite sprinting speeds", () => {
    const walk = calculateMovementSpeed({ intention: "hold", pace: 70, stamina: 75, workRate: 70, fatigue: 5, distance: 10 });
    const sprint = calculateMovementSpeed({ intention: "press", pace: 95, stamina: 90, workRate: 85, fatigue: 5, distance: 18 });
    expect(walk).toBeLessThan(1.4);
    expect(sprint).toBeGreaterThan(8);
    expect(sprint).toBeGreaterThan(walk * 7);
  });

  it("makes pace and accumulated fatigue materially affect high-intensity running", () => {
    const sprint = (pace: number, stamina: number, fatigue: number) => calculateMovementSpeed({
      intention: "press",
      pace,
      stamina,
      workRate: 75,
      fatigue,
      distance: 15,
    });
    expect(sprint(95, 80, 5)).toBeGreaterThan(sprint(35, 80, 5) * 1.3);
    expect(sprint(75, 80, 75)).toBeLessThan(sprint(75, 80, 5) * 0.65);
    expect(sprint(75, 35, 75)).toBeLessThan(sprint(75, 95, 75));
  });

  it("produces several simultaneous movement bands during open play", () => {
    const { simulation } = createSimulation("movement-bands");
    simulation.play();
    simulation.step(400);
    const speeds: number[] = [];
    for (let tick = 0; tick < 200; tick += 1) {
      simulation.step();
      speeds.push(...simulation.snapshot.players.map((player) => Math.hypot(player.vx, player.vy)));
    }
    expect(speeds.filter((value) => value < 2.2).length).toBeGreaterThan(0);
    expect(speeds.filter((value) => value >= 2.2 && value < 4.5).length).toBeGreaterThan(0);
    expect(speeds.filter((value) => value >= 4.5).length).toBeGreaterThan(0);
  });

  it("moves teammates into separated passing lanes rather than crowding the carrier", () => {
    const { simulation } = createSimulation("support-rotations");
    const owner = simulation.snapshot.players.find((player) => player.id === simulation.snapshot.ball.ownerId)!;
    simulation.play();
    simulation.step(1);
    const supportTargets = simulation.snapshot.players
      .filter((player) => player.team === owner.team && player.id !== owner.id && !player.red)
      .map((player) => Math.hypot(player.targetX - owner.x, player.targetY - owner.y))
      .sort((a, b) => a - b);
    expect(supportTargets.filter((gap) => gap > 11).length).toBeGreaterThanOrEqual(7);
    expect(supportTargets[2]).toBeGreaterThan(10);
    expect(simulation.snapshot.players.filter((player) => player.team === owner.team && player.id !== owner.id && player.targetX > owner.x + 8).length).toBeGreaterThanOrEqual(2);
  });

  it("moves a support player away from a blocked lane to offer a clear angle", () => {
    const { generated, simulation } = createSimulation("support-clear-lane");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
    const support = simulation.snapshot.players.find((player) => player.team === "home" && player.id !== owner.id && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "DM")!;
    const blocker = simulation.snapshot.players.find((player) => player.team === "away")!;
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === owner.id;
      if (player.team === "home" && ![owner.id, support.id].includes(player.id)) { player.x = 15; player.y = 3; }
      if (player.team === "away") { player.x = 90; player.y = 60; }
    });
    owner.x = 50;
    owner.y = 34;
    support.x = 42;
    support.y = 34;
    blocker.x = 46;
    blocker.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step(1);
    expect(Math.abs(support.targetY - owner.y)).toBeGreaterThan(3.5);
    const targetRisk = calculatePassingLaneRisk(owner, { x: support.targetX, y: support.targetY }, [{ x: blocker.x, y: blocker.y, anticipation: 75 }]);
    expect(targetRisk).toBeLessThan(3);
  });

  it("spreads support targets into gaps away from teammates as well as opponents", () => {
    const { generated, simulation } = createSimulation("support-team-spacing");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
    const support = simulation.snapshot.players.find((player) => player.team === "home" && player.id !== owner.id && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
    const teammate = simulation.snapshot.players.find((player) => player.team === "home" && ![owner.id, support.id].includes(player.id) && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === owner.id;
      if (player.team === "away") { player.x = 88; player.y = player.y < 34 ? 4 : 64; }
    });
    owner.x = 50;
    owner.y = 34;
    support.x = 44;
    support.y = 34;
    teammate.x = 43;
    teammate.y = 25;
    teammate.targetX = 43;
    teammate.targetY = 25;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step();
    expect(Math.hypot(support.targetX - teammate.targetX, support.targetY - teammate.targetY)).toBeGreaterThan(7);
    expect(Math.hypot(support.targetX - owner.x, support.targetY - owner.y)).toBeGreaterThan(9);
  });

  it("deconflicts the possession team's final off-ball targets", () => {
    const { generated, simulation } = createSimulation("team-target-separation");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    owner.x = 52;
    owner.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step();
    const targets = simulation.snapshot.players.filter((player) => player.team === "home" && player.id !== owner.id && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK");
    const nearestTargetGaps = targets.map((player) => Math.min(...targets.filter((other) => other.id !== player.id).map((other) => Math.hypot(player.targetX - other.targetX, player.targetY - other.targetY))));
    expect(Math.min(...nearestTargetGaps)).toBeGreaterThan(5.5);
  });

  it("sends distant attackers into open channels away from the carrier", () => {
    const { generated, simulation } = createSimulation("distant-channel-run");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
    const runner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "W")!;
    const closeSupport = simulation.snapshot.players.filter((player) => player.team === "home" && ![owner.id, runner.id].includes(player.id)).slice(0, 4);
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === owner.id;
      if (player.team === "away") { player.x = 20; player.y = player.y < 34 ? 4 : 64; }
    });
    owner.x = 48;
    owner.y = 34;
    runner.x = 44;
    runner.y = 8;
    closeSupport.forEach((player, index) => { player.x = 45 + index; player.y = 30 + index * 4; });
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step();
    expect(runner.intention).toBe("run");
    expect(runner.targetX).toBeGreaterThan(runner.x + 8);
    expect(Math.hypot(runner.targetX - owner.x, runner.targetY - owner.y)).toBeGreaterThan(12);
  });

  it("steers a forced dribble away from a defender in the direct lane", () => {
    const { generated, simulation } = createSimulation("dribble-steering");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "ST")!;
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === owner.id;
      if (player.team === "home" && player.id !== owner.id) player.red = true;
      if (player.team === "away") { player.x = 82; player.y = 60; }
    });
    const defender = simulation.snapshot.players.find((player) => player.team === "away")!;
    owner.x = 50;
    owner.y = 34;
    defender.x = 54;
    defender.y = 34;
    simulation.snapshot.ball.ownerId = owner.id;
    simulation.snapshot.ball.x = owner.x;
    simulation.snapshot.ball.y = owner.y;
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step(20);
    expect(owner.intention).toBe("carry");
    expect(Math.abs(owner.targetY - 34)).toBeGreaterThan(2);
  });

  it("dribbles and sprints forward when the carrier has a large open corridor", () => {
    const { generated, simulation } = createSimulation("open-space-sprint");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === owner.id;
      if (player.team === "away") {
        player.x = 18;
        player.y = player.y < 34 ? 3 : 65;
      }
    });
    owner.x = 48;
    owner.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step(20);
    expect(owner.intention).toBe("run");
    expect(owner.targetX).toBeGreaterThan(owner.x + 10);
  });

  it("assigns the closest defender to press from a reasonable engagement distance", () => {
    const { generated, simulation } = createSimulation("nearest-defender-press");
    const owner = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
    const defenders = simulation.snapshot.players.filter((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK");
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === owner.id;
      if (player.team === "home") { player.x = 15; player.y = 5 + defenders.indexOf(player) * 5; }
    });
    owner.x = 52;
    owner.y = 34;
    const nearest = defenders[0];
    nearest.x = 33;
    nearest.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "away";
    simulation.play();
    simulation.step();
    expect(nearest.intention).toBe("press");
    expect(nearest.targetX).toBeGreaterThan(nearest.x);
    expect(defenders.filter((player) => player.intention === "press")).toHaveLength(1);
  });

  it("selects the defender with the earliest interception instead of the shortest raw distance", () => {
    const { generated, simulation } = createSimulation("interception-angle-press");
    const carrier = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
    const defenders = simulation.snapshot.players.filter((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK");
    const chasing = defenders[0];
    const intercepting = defenders[1];
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === carrier.id;
      if (player.team === "home") { player.x = 12; player.y = 6; }
    });
    carrier.x = 50;
    carrier.y = 34;
    carrier.targetX = 28;
    carrier.targetY = 34;
    carrier.vx = -6;
    chasing.x = 55;
    chasing.y = 34;
    intercepting.x = 38;
    intercepting.y = 34;
    simulation.snapshot.ball = { x: carrier.x, y: carrier.y, z: 0, vx: 0, vy: 0, ownerId: carrier.id };
    simulation.snapshot.possession = "away";
    simulation.play();
    simulation.step();
    expect(intercepting.intention).toBe("press");
    expect(chasing.intention).not.toBe("press");
    expect(intercepting.targetX).toBeLessThan(carrier.x - 2);
  });

  it("keeps positionally aligned marks after possession is lost and defends the width", () => {
    const { generated, simulation } = createSimulation("persistent-wide-marks");
    const owner = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
    const awayOutfield = simulation.snapshot.players.filter((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition !== "GK");
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    awayOutfield[0].y = 4;
    awayOutfield[1].y = 64;
    owner.x = 55;
    owner.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "away";
    simulation.play();
    simulation.step(13);
    const assignments = new Map((simulation as unknown as { markAssignments: Map<string, string> }).markAssignments);
    expect(assignments.size).toBeGreaterThanOrEqual(8);
    const homeTargets = simulation.snapshot.players.filter((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK");
    expect(Math.max(...homeTargets.map((player) => player.targetY)) - Math.min(...homeTargets.map((player) => player.targetY))).toBeGreaterThan(30);
    simulation.step(5);
    expect([...((simulation as unknown as { markAssignments: Map<string, string> }).markAssignments.entries())]).toEqual([...assignments.entries()]);
  });

  it("sends central aerial threats into the box before a likely cross", () => {
    const { generated, simulation } = createSimulation("crash-box-for-cross");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "W")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    owner.x = 76;
    owner.y = 7;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step();
    const boxRuns = simulation.snapshot.players.filter((player) => player.team === "home" && player.id !== owner.id && player.intention === "run" && player.targetX > 90 && player.targetY >= 28 && player.targetY <= 40);
    expect(boxRuns.length).toBeGreaterThanOrEqual(1);
  });

  it("encourages wide players to carry forward along the touchline", () => {
    const { generated, simulation } = createSimulation("wing-dribble-line");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "W")!;
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === owner.id;
      if (player.team === "home" && player.id !== owner.id) player.red = true;
      if (player.team === "away") { player.x = 75; player.y = 34; }
    });
    owner.x = 52;
    owner.y = 7;
    const startX = owner.x;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step(20);
    expect(["carry", "run"]).toContain(owner.intention);
    expect(owner.targetX).toBeGreaterThan(startX + 4);
    expect(owner.targetY).toBeLessThan(13);
  });

  it("steers an unpressured winger inward instead of toward the attacking corner", () => {
    const { generated, simulation } = createSimulation("winger-final-third-inside");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "W")!;
    owner.x = 82;
    owner.y = 6;
    owner.roleId = "winger";
    simulation.snapshot.homeTactics.width = 52;
    simulation.snapshot.players.filter((player) => player.team === "away").forEach((player) => { player.x = 45; player.y = player.y < 34 ? 28 : 48; });
    const carry = (simulation as unknown as { bestCarryOption: (player: typeof owner, tactics: typeof simulation.snapshot.homeTactics) => { x: number; y: number } }).bestCarryOption(owner, simulation.snapshot.homeTactics);
    expect(carry.x).toBeGreaterThan(owner.x);
    expect(carry.y).toBeGreaterThan(owner.y + 2);
    expect(carry.y).toBeGreaterThan(8);
  });

  it("keeps an unpressured wide carrier progressing until a defender engages", () => {
    const { generated, simulation } = createSimulation("sustained-wide-carry");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "W")!;
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === owner.id;
      if (player.team === "away") { player.x = 92; player.y = player.y < 34 ? 30 : 58; }
    });
    owner.x = 38;
    owner.y = 8;
    const startX = owner.x;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step(70);
    expect(owner.hasBall).toBe(true);
    expect(["carry", "run"]).toContain(owner.intention);
    expect(owner.x).toBeGreaterThan(startX + 7);
    expect(owner.targetX).toBeGreaterThan(owner.x);
  });

  it("leaves an unreachable pass loose instead of teleporting it to a distant player", () => {
    const { simulation } = createSimulation("no-remote-pickup");
    const owner = simulation.snapshot.players.find((player) => player.id === simulation.snapshot.ball.ownerId)!;
    const target = simulation.snapshot.players.find((player) => player.team === owner.team && player.id !== owner.id)!;
    owner.x = 10;
    owner.y = 34;
    target.x = 40;
    target.y = 34;
    simulation.snapshot.ball.x = owner.x;
    simulation.snapshot.ball.y = owner.y;
    (simulation as unknown as { pass: (passer: typeof owner, receiver: typeof target) => void }).pass(owner, target);
    simulation.snapshot.players.forEach((player) => {
      player.x = 100;
      player.y = player.team === "home" ? 5 : 63;
      player.vx = 0;
      player.vy = 0;
    });
    simulation.play();
    simulation.step(90);
    expect(simulation.snapshot.ball.ownerId).toBeUndefined();
    expect(simulation.snapshot.ball.x).toBeLessThan(50);
    expect(Math.min(...simulation.snapshot.players.map((player) => Math.hypot(player.x - simulation.snapshot.ball.x, player.y - simulation.snapshot.ball.y)))).toBeGreaterThan(1.35);
  });

  it("gives crosses visible height before an aerial contest", () => {
    const { generated, simulation } = createSimulation("aerial-cross");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "W")!;
    const target = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "ST")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    owner.x = 76;
    owner.y = 7;
    target.x = 88;
    target.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    (simulation as unknown as { cross: (passer: typeof owner, receiver: typeof target) => void }).cross(owner, target);
    const flight = (simulation as unknown as { ballFlight: { targetX: number; targetY: number } }).ballFlight;
    expect(flight.targetX).toBeGreaterThanOrEqual(99.2);
    expect(flight.targetY).toBeGreaterThanOrEqual(25);
    expect(flight.targetY).toBeLessThanOrEqual(43);
    simulation.play();
    simulation.step(14);
    expect(simulation.snapshot.ball.ownerId).toBeUndefined();
    expect(simulation.snapshot.ball.z).toBeGreaterThan(2);
    expect(simulation.snapshot.ball.x).toBeGreaterThan(owner.x);
    expect(simulation.snapshot.ball.y).toBeGreaterThan(owner.y);
  });

  it("turns an aerial win outside the inner box into possession instead of a header", () => {
    const { generated, simulation } = createSimulation("outside-box-aerial-control");
    const receiver = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
    simulation.snapshot.players.forEach((player) => { player.x = player.id === receiver.id ? 82 : 15; player.y = player.id === receiver.id ? 34 : player.team === "home" ? 4 : 64; player.hasBall = false; });
    simulation.snapshot.ball = { x: 82, y: 34, z: 0, vx: 0, vy: 0 };
    const shotsBefore = simulation.snapshot.stats.home.shots;
    (simulation as unknown as { resolveCross: (flight: { targetX: number; targetY: number; fromTeam: "home"; passerId?: string; kind: "cross"; apex: number; speed: number; totalDistance: number; xg: number; ticks: number; maxTicks: number }) => void })
      .resolveCross({ targetX: 82, targetY: 34, fromTeam: "home", kind: "cross", apex: 4, speed: 24, totalDistance: 25, xg: 0, ticks: 20, maxTicks: 20 });
    expect(simulation.snapshot.ball.ownerId).toBe(receiver.id);
    expect(receiver.intention).toBe("carry");
    expect(simulation.snapshot.stats.home.shots).toBe(shotsBefore);
    expect(simulation.snapshot.events.some((event) => event.text.includes("header"))).toBe(false);
  });

  it("requires the goalkeeper to be within the physical radius to claim a cross", () => {
    const { generated, simulation } = createSimulation("physical-cross-claim");
    const receiver = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
    const goalkeeper = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "GK")!;
    simulation.snapshot.players.forEach((player) => { player.x = 10; player.y = player.team === "home" ? 4 : 64; player.hasBall = false; });
    receiver.x = 93;
    receiver.y = 34;
    goalkeeper.x = 90;
    goalkeeper.y = 34;
    simulation.snapshot.ball = { x: 93, y: 34, z: 0, vx: 0, vy: 0 };
    const crossFlight = { targetX: 93, targetY: 34, fromTeam: "home" as const, kind: "cross" as const, apex: 4, speed: 24, totalDistance: 24, xg: 0, ticks: 20, maxTicks: 20 };
    (simulation as unknown as { resolveCross: (flight: typeof crossFlight) => void }).resolveCross(crossFlight);
    expect(simulation.snapshot.ball.ownerId).toBe(receiver.id);
    expect(simulation.snapshot.events.some((event) => event.text.includes("claims the cross"))).toBe(false);
  });

  it("does not let a defender collect a lofted pass before it lands", () => {
    const { simulation } = createSimulation("aerial-no-pickup");
    const owner = simulation.snapshot.players.find((player) => player.id === simulation.snapshot.ball.ownerId)!;
    const target = simulation.snapshot.players.find((player) => player.team === owner.team && player.id !== owner.id)!;
    const interceptor = simulation.snapshot.players.find((player) => player.team !== owner.team)!;
    owner.x = 12;
    owner.y = 34;
    target.x = 52;
    target.y = 34;
    interceptor.x = 30;
    interceptor.y = 34;
    simulation.snapshot.players.filter((player) => ![owner.id, target.id, interceptor.id].includes(player.id)).forEach((player) => { player.y = 2; });
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    (simulation as unknown as { pass: (passer: typeof owner, receiver: typeof target) => void }).pass(owner, target);
    simulation.play();
    simulation.step(20);
    expect(simulation.snapshot.ball.z).toBeGreaterThan(1);
    expect(simulation.snapshot.ball.ownerId).toBeUndefined();
    expect(interceptor.hasBall).toBe(false);
  });

  it("completes the descending half of an aerial-pass parabola", () => {
    const { simulation } = createSimulation("complete-parabola");
    const owner = simulation.snapshot.players.find((player) => player.id === simulation.snapshot.ball.ownerId)!;
    const target = simulation.snapshot.players.find((player) => player.team === owner.team && player.id !== owner.id)!;
    owner.x = 10;
    owner.y = 34;
    target.x = 52;
    target.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    (simulation as unknown as { pass: (passer: typeof owner, receiver: typeof target) => void }).pass(owner, target);
    simulation.snapshot.players.forEach((player) => { player.red = true; });
    simulation.play();
    const heights: number[] = [];
    for (let tick = 0; tick < 100; tick += 1) {
      simulation.step();
      heights.push(simulation.snapshot.ball.z);
      if (tick > 5 && simulation.snapshot.ball.z === 0) break;
    }
    const peakIndex = heights.indexOf(Math.max(...heights));
    const descending = heights.slice(peakIndex);
    expect(peakIndex).toBeGreaterThan(3);
    expect(descending.length).toBeGreaterThan(5);
    expect(descending.at(-1)).toBe(0);
    expect(descending.at(-2)!).toBeLessThan(descending[0] * 0.35);
    expect(descending.every((height, index) => index === 0 || height <= descending[index - 1] + 0.001)).toBe(true);
  });

  it("keeps close shots flat while longer efforts rise", () => {
    const close = createSimulation("close-shot-height");
    const long = createSimulation("long-shot-height");
    const prepareShot = ({ generated, simulation }: ReturnType<typeof createSimulation>, x: number) => {
      const shooter = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
      shooter.x = x;
      shooter.y = 34;
      simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === shooter.id; });
      simulation.snapshot.ball = { x, y: 34, z: 0, vx: 0, vy: 0, ownerId: shooter.id };
      (simulation as unknown as { shoot: (player: typeof shooter, distance: number, pressure: number) => void }).shoot(shooter, 105 - x, 0);
      simulation.play();
      simulation.step(4);
      return simulation.snapshot.ball.z;
    };
    expect(prepareShot(long, 74)).toBeGreaterThan(prepareShot(close, 96) + 0.5);
  });

  it("uses contextual pass speeds while keeping shots significantly harder", () => {
    const shortPass = calculatePassBallSpeed(7, 72, 72, 0);
    const mediumPass = calculatePassBallSpeed(16, 72, 72, 1);
    const longPass = calculatePassBallSpeed(32, 72, 82, 1);
    const placedShot = calculateShotBallSpeed(14, 72, 75, 65);
    const powerShot = calculateShotBallSpeed(27, 86, 84, 82);
    expect(mediumPass).toBeGreaterThan(shortPass + 2);
    expect(longPass).toBeGreaterThan(mediumPass + 2);
    expect(placedShot).toBeGreaterThan(mediumPass + 6);
    expect(powerShot).toBeGreaterThan(placedShot + 3);
    expect(placedShot).toBeGreaterThan(43);
    expect(powerShot).toBeGreaterThan(50);
  });

  it("makes players much more hesitant to shoot from poor angles", () => {
    const central = calculateShotAngleQuality(84, 34, "home");
    const wide = calculateShotAngleQuality(84, 5, "home");
    expect(central).toBeGreaterThan(0.8);
    expect(wide).toBeLessThan(central * 0.35);
  });

  it("does not attempt ordinary shots from 35 metres", () => {
    const { generated, simulation } = createSimulation("no-35m-shots");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "ST")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    owner.x = 70;
    owner.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    const shotsBefore = simulation.snapshot.stats.home.shots;
    (simulation as unknown as { chooseBallAction: () => void }).chooseBallAction();
    expect(simulation.snapshot.stats.home.shots).toBe(shotsBefore);
  });

  it("prefers progressive and inward passes from advanced attacking positions", () => {
    const forward = calculateAttackingPassAdjustment(12, 5, 1, true);
    const backward = calculateAttackingPassAdjustment(-12, 0, 1, true);
    const pressuredBackward = calculateAttackingPassAdjustment(-12, 0, 4.5, true);
    expect(forward).toBeGreaterThan(6);
    expect(backward).toBeLessThan(-10);
    expect(pressuredBackward).toBeGreaterThan(backward);
    expect(calculateAttackingPassAdjustment(-12, 0, 1, false)).toBe(0);
  });

  it("turns the carrier and orbits the ball toward a hidden passing option", () => {
    const { generated, simulation } = createSimulation("carrier-vision-scan");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
    const teammate = simulation.snapshot.players.find((player) => player.team === "home" && player.id !== owner.id && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
    simulation.snapshot.players.forEach((player) => {
      player.hasBall = player.id === owner.id;
      if (player.team === "home" && ![owner.id, teammate.id].includes(player.id)) player.red = true;
      if (player.team === "away") { player.x = 90; player.y = 60; }
    });
    const blocker = simulation.snapshot.players.find((player) => player.team === "away")!;
    owner.x = 60;
    owner.y = 34;
    owner.facing = 0;
    teammate.x = 45;
    teammate.y = 34;
    blocker.x = 68;
    blocker.y = 34;
    simulation.snapshot.ball = { x: owner.x + 0.78, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    (simulation as unknown as { chooseBallAction: () => void }).chooseBallAction();
    expect((simulation as unknown as { carrierTurnTargets: Map<string, number> }).carrierTurnTargets.has(owner.id)).toBe(true);
    simulation.play();
    simulation.step(8);
    expect(owner.x).toBeCloseTo(60, 5);
    expect(owner.facing).toBeGreaterThan(0.5);
    expect(simulation.snapshot.ball.y).toBeGreaterThan(owner.y + 0.3);
  });

  it("pushes midfielders higher in possession and drops them while defending", () => {
    const attacking = createSimulation("midfield-phase");
    const defending = createSimulation("midfield-phase");
    const setOwner = ({ generated, simulation }: ReturnType<typeof createSimulation>, side: "home" | "away") => {
      const squad = generated[side];
      const owner = simulation.snapshot.players.find((player) => player.team === side && squad.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
      simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
      owner.x = 52;
      owner.y = 34;
      simulation.snapshot.ball = { x: 52, y: 34, z: 0, vx: 0, vy: 0, ownerId: owner.id };
      simulation.snapshot.possession = side;
      simulation.play();
      simulation.step();
    };
    setOwner(attacking, "home");
    setOwner(defending, "away");
    const midfieldTarget = ({ generated, simulation }: ReturnType<typeof createSimulation>) => simulation.snapshot.players
      .filter((player) => player.team === "home" && ["DM", "CM", "AM"].includes(generated.home.players.find((data) => data.id === player.id)!.primaryPosition))
      .reduce((sum, player, _, players) => sum + player.targetX / players.length, 0);
    expect(midfieldTarget(attacking)).toBeGreaterThan(midfieldTarget(defending) + 7);
  });

  it("keeps goalkeepers near their area unless their team controls advanced territory", () => {
    const { generated, simulation } = createSimulation("keeper-depth");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "CM")!;
    const homeKeeper = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "GK")!;
    const awayKeeper = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "GK")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    owner.x = 76;
    simulation.snapshot.ball = { x: owner.x, y: 34, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step();
    expect(homeKeeper.targetX).toBeGreaterThan(10);
    expect(homeKeeper.targetX).toBeLessThanOrEqual(18);
    expect(awayKeeper.targetX).toBeGreaterThanOrEqual(89.5);
  });

  it("drops the defending goalkeeper close to the goal line during a settled attack", () => {
    const { generated, simulation } = createSimulation("keeper-close-attack-depth");
    const owner = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
    const awayKeeper = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "GK")!;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === owner.id; });
    owner.x = 86;
    owner.y = 34;
    simulation.snapshot.ball = { x: owner.x, y: owner.y, z: 0, vx: 0, vy: 0, ownerId: owner.id };
    simulation.snapshot.possession = "home";
    simulation.play();
    simulation.step();
    expect(awayKeeper.targetX).toBeGreaterThan(101.5);
    expect(awayKeeper.targetX).toBeLessThanOrEqual(103.5);
  });

  it("moves the goalkeeper across goal to react to an incoming shot", () => {
    const { generated, simulation } = createSimulation("keeper-save-movement");
    const shooter = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition === "ST")!;
    const goalkeeper = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "GK")!;
    shooter.x = 82;
    shooter.y = 18;
    simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === shooter.id; });
    simulation.snapshot.ball = { x: shooter.x, y: shooter.y, z: 0, vx: 0, vy: 0, ownerId: shooter.id };
    (simulation as unknown as { shoot: (player: typeof shooter, distance: number, pressure: number) => void })
      .shoot(shooter, Math.hypot(105 - shooter.x, 34 - shooter.y), 0);
    expect(goalkeeper.intention).toBe("run");
    expect(goalkeeper.targetX).toBeCloseTo(103.8, 5);
    expect(goalkeeper.targetY).toBeGreaterThanOrEqual(29);
    expect(goalkeeper.targetY).toBeLessThanOrEqual(39);
    const diveTargetY = goalkeeper.targetY;
    goalkeeper.x = 103.2;
    goalkeeper.y = diveTargetY > 34 ? 31 : 37;
    const startingGap = Math.abs(goalkeeper.y - diveTargetY);
    simulation.play();
    simulation.step(5);
    expect(Math.abs(goalkeeper.y - diveTargetY)).toBeLessThan(startingGap);
    expect(goalkeeper.targetY).toBeCloseTo(diveTargetY, 5);
  });

  it("places the goalkeeper on the shot line when a save is made", () => {
    let verifiedSave = false;
    for (let attempt = 0; attempt < 40 && !verifiedSave; attempt += 1) {
      const { generated, simulation } = createSimulation(`physical-save-${attempt}`);
      const shooter = simulation.snapshot.players.find((player) => player.team === "home" && generated.home.players.find((data) => data.id === player.id)?.primaryPosition !== "GK")!;
      const goalkeeper = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "GK")!;
      shooter.x = 82;
      shooter.y = 34;
      goalkeeper.x = 101;
      goalkeeper.y = 34;
      simulation.snapshot.players.forEach((player) => { player.hasBall = player.id === shooter.id; });
      simulation.snapshot.ball = { x: shooter.x, y: shooter.y, z: 0, vx: 0, vy: 0, ownerId: shooter.id };
      (simulation as unknown as { shoot: (player: typeof shooter, distance: number, pressure: number) => void }).shoot(shooter, 23, 0);
      simulation.play();
      for (let tick = 0; tick < 30 && !simulation.snapshot.events.some((event) => event.type === "save"); tick += 1) simulation.step();
      if (simulation.snapshot.events.some((event) => event.type === "save")) {
        expect(simulation.snapshot.ball.x).toBeCloseTo(goalkeeper.x, 5);
        expect(simulation.snapshot.ball.y).toBeCloseTo(goalkeeper.y, 5);
        expect(simulation.snapshot.ball.ownerId).toBe(goalkeeper.id);
        expect(goalkeeper.intention).toBe("hold");
        const saveX = goalkeeper.x;
        const saveY = goalkeeper.y;
        simulation.step(10);
        expect(goalkeeper.x).toBeCloseTo(saveX, 2);
        expect(goalkeeper.y).toBeCloseTo(saveY, 2);
        expect(simulation.snapshot.ball.ownerId).toBe(goalkeeper.id);
        verifiedSave = true;
      }
    }
    expect(verifiedSave).toBe(true);
  });

  it("does not award a teleporting save to a goalkeeper stranded off the line", () => {
    let observedOnTargetShot = false;
    for (let attempt = 0; attempt < 30 && !observedOnTargetShot; attempt += 1) {
      const { generated, simulation } = createSimulation(`stranded-keeper-${attempt}`);
      const goalkeeper = simulation.snapshot.players.find((player) => player.team === "away" && generated.away.players.find((data) => data.id === player.id)?.primaryPosition === "GK")!;
      goalkeeper.x = 88;
      goalkeeper.y = 34;
      (simulation as unknown as { resolveShot: (flight: { targetX: number; targetY: number; fromTeam: "home"; passerId?: string; kind: "shot"; apex: number; speed: number; totalDistance: number; xg: number; ticks: number; maxTicks: number }) => void })
        .resolveShot({ targetX: 105.5, targetY: 34, fromTeam: "home", kind: "shot", apex: 0, speed: 40, totalDistance: 24, xg: 0.2, ticks: 10, maxTicks: 10 });
      const saved = simulation.snapshot.events.some((event) => event.type === "save");
      expect(saved).toBe(false);
      if (simulation.snapshot.score.home > 0) observedOnTargetShot = true;
    }
    expect(observedOnTargetShot).toBe(true);
  });

  it("accepts tactical changes and records them", () => {
    const { generated, simulation } = createSimulation("tactics");
    simulation.play();
    simulation.updateHomeTactics({ ...generated.homeTactics, pressing: 88, width: 74 });
    expect(simulation.snapshot.homeTactics.pressing).toBe(88);
    expect(simulation.snapshot.events.some((event) => event.type === "tactical")).toBe(true);
  });

  it("can substitute a bench player without changing active-team size", () => {
    const { generated, simulation } = createSimulation("subs");
    const outId = generated.home.startingIds[0];
    const inId = generated.home.benchIds[0];
    simulation.substitute(outId, inId);
    expect(simulation.snapshot.players.some((player) => player.id === outId)).toBe(false);
    expect(simulation.snapshot.players.some((player) => player.id === inId)).toBe(true);
    expect(simulation.snapshot.players.filter((player) => player.team === "home")).toHaveLength(11);
  });

  it("finishes at 90 minutes with a full-time event", () => {
    const { simulation } = createSimulation("full-time");
    simulation.play();
    simulation.step(12500);
    expect(simulation.snapshot.status).toBe("finished");
    expect(simulation.snapshot.clock).toBe(5400);
    expect(simulation.snapshot.events.some((event) => event.type === "full-time")).toBe(true);
  });
});
