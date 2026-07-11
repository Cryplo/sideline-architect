"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MatchSnapshot, Squad, TeamTactics, WorkerCommand, WorkerMessage } from "@/engine/types";

interface MatchWorkerInput {
  home: Squad;
  away: Squad;
  homeTactics: TeamTactics;
  awayTactics: TeamTactics;
  seed: string;
  version: number;
}

export function useMatchWorker(input: MatchWorkerInput) {
  const workerRef = useRef<Worker | null>(null);
  const [snapshot, setSnapshot] = useState<MatchSnapshot>();
  const [error, setError] = useState<string>();

  const send = useCallback((command: WorkerCommand) => workerRef.current?.postMessage(command), []);

  useEffect(() => {
    const worker = new Worker(new URL("../engine/match.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      if (event.data.type === "SNAPSHOT") setSnapshot(event.data.snapshot);
      else setError(event.data.message);
    };
    worker.onerror = (event) => setError(event.message || "The simulation worker stopped unexpectedly.");
    worker.postMessage({ type: "INIT", home: input.home, away: input.away, homeTactics: input.homeTactics, awayTactics: input.awayTactics, seed: input.seed } satisfies WorkerCommand);
    return () => worker.terminate();
  }, [input.away, input.awayTactics, input.home, input.homeTactics, input.seed, input.version]);

  return {
    snapshot,
    error,
    play: () => send({ type: "PLAY" }),
    pause: () => send({ type: "PAUSE" }),
    setSpeed: (speed: number) => send({ type: "SET_SPEED", speed }),
    applyTactics: (tactics: TeamTactics) => send({ type: "UPDATE_TACTICS", tactics }),
    substitute: (outId: string, inId: string) => send({ type: "SUBSTITUTE", outId, inId }),
  };
}
