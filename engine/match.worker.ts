/// <reference lib="webworker" />

import { MatchSimulation } from "./simulation";
import type { WorkerCommand, WorkerMessage } from "./types";

let simulation: MatchSimulation | undefined;
let speed = 1;

function send(message: WorkerMessage) {
  self.postMessage(message);
}

self.onmessage = (event: MessageEvent<WorkerCommand>) => {
  try {
    const command = event.data;
    if (command.type === "INIT") {
      simulation = new MatchSimulation(command.home, command.away, command.homeTactics, command.awayTactics, command.seed);
      send({ type: "SNAPSHOT", snapshot: simulation.snapshot });
    } else if (command.type === "PLAY") simulation?.play();
    else if (command.type === "PAUSE") simulation?.pause();
    else if (command.type === "SET_SPEED") speed = command.speed;
    else if (command.type === "UPDATE_TACTICS") simulation?.updateHomeTactics(command.tactics);
    else if (command.type === "SUBSTITUTE") simulation?.substitute(command.outId, command.inId);
    else if (command.type === "RESET") simulation = undefined;
  } catch (error) {
    send({ type: "ERROR", message: error instanceof Error ? error.message : "Simulation error" });
  }
};

setInterval(() => {
  if (!simulation) return;
  const snapshot = simulation.step(speed);
  send({ type: "SNAPSHOT", snapshot });
}, 50);

export {};
