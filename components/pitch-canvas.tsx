"use client";

import { useEffect, useRef } from "react";
import type { MatchSnapshot, Squad } from "@/engine/types";

export type PitchOverlay = "none" | "intentions" | "control" | "heat";

interface PitchCanvasProps {
  snapshot?: MatchSnapshot;
  home: Squad;
  away: Squad;
  overlay: PitchOverlay;
  selectedId?: string;
  onSelect: (id?: string) => void;
}

export function PitchCanvas({ snapshot, home, away, overlay, selectedId, onSelect }: PitchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previousRef = useRef<MatchSnapshot | undefined>(undefined);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const previous = previousRef.current;
    const startedAt = performance.now();
    let frame = 0;
    const draw = (now = performance.now()) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const alpha = Math.min(1, (now - startedAt) / 50);
      renderPitch(context, rect.width, rect.height, snapshot, home, away, overlay, selectedId, previous, alpha);
      if (alpha < 1) frame = requestAnimationFrame(draw);
    };
    draw();
    const observer = new ResizeObserver(() => draw());
    observer.observe(canvas);
    previousRef.current = snapshot;
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [away, home, overlay, selectedId, snapshot]);

  const handleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!snapshot) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = { x: (event.clientX - rect.left) / rect.width * 105, y: (event.clientY - rect.top) / rect.height * 68 };
    const player = snapshot.players.filter((candidate) => !candidate.red).sort((a, b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y))[0];
    onSelect(player && Math.hypot(player.x - point.x, player.y - point.y) < 4 ? player.id : undefined);
  };

  return <canvas ref={canvasRef} className="match-canvas" onClick={handleClick} aria-label="Live top-down match pitch" />;
}

function renderPitch(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  snapshot: MatchSnapshot | undefined,
  home: Squad,
  away: Squad,
  overlay: PitchOverlay,
  selectedId?: string,
  previous?: MatchSnapshot,
  alpha = 1,
) {
  const sx = width / 105;
  const sy = height / 68;
  const X = (x: number) => x * sx;
  const Y = (y: number) => y * sy;
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#356f43";
  context.fillRect(0, 0, width, height);
  for (let lane = 0; lane < 10; lane += 1) {
    context.fillStyle = lane % 2 ? "rgba(255,255,255,.025)" : "rgba(0,0,0,.035)";
    context.fillRect((width / 10) * lane, 0, width / 10, height);
  }
  if (snapshot && overlay === "control") drawControl(context, snapshot, width, height);
  drawMarkings(context, width, height, sx, sy);
  if (!snapshot) return;
  if (overlay === "heat" && selectedId) drawHeat(context, snapshot, selectedId, width, height);

  for (const player of snapshot.players) {
    if (player.red) continue;
    const squad = player.team === "home" ? home : away;
    const data = squad.players.find((candidate) => candidate.id === player.id);
    if (!data) continue;
    const old = previous?.players.find((candidate) => candidate.id === player.id);
    const px = old ? old.x + (player.x - old.x) * alpha : player.x;
    const py = old ? old.y + (player.y - old.y) * alpha : player.y;
    if (overlay === "intentions") {
      context.beginPath();
      context.moveTo(X(px), Y(py));
      context.lineTo(X(player.targetX), Y(player.targetY));
      context.strokeStyle = player.team === "home" ? "rgba(245,241,226,.5)" : "rgba(240,183,62,.5)";
      context.lineWidth = 1;
      context.setLineDash([4, 4]);
      context.stroke();
      context.setLineDash([]);
    }
    const radius = Math.max(7, Math.min(width, height) * 0.014);
    if (selectedId === player.id) {
      context.beginPath();
      context.arc(X(px), Y(py), radius + 5, 0, Math.PI * 2);
      context.strokeStyle = "#f0b73e";
      context.lineWidth = 2;
      context.stroke();
    }
    context.beginPath();
    context.arc(X(px), Y(py), radius, 0, Math.PI * 2);
    context.fillStyle = player.team === "home" ? home.color : away.color;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = player.team === "home" ? home.accent : away.accent;
    context.stroke();
    context.fillStyle = player.team === "home" ? "#222625" : "#f7f3e8";
    context.font = `600 ${Math.max(9, radius * 0.9)}px "IBM Plex Sans"`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(String(data.number), X(px), Y(py) + 0.5);
    if (player.yellow) {
      context.fillStyle = "#f0b73e";
      context.fillRect(X(px) + radius - 2, Y(py) - radius - 2, 4, 6);
    }
    if (overlay === "intentions") {
      context.fillStyle = "rgba(255,255,255,.88)";
      context.font = `500 9px "IBM Plex Sans"`;
      context.fillText(player.intention.toUpperCase(), X(px), Y(py) + radius + 9);
    }
  }

  const ballRadius = Math.max(3.5, Math.min(width, height) * 0.0055);
  const oldBall = previous?.ball;
  const ballX = oldBall ? oldBall.x + (snapshot.ball.x - oldBall.x) * alpha : snapshot.ball.x;
  const ballY = oldBall ? oldBall.y + (snapshot.ball.y - oldBall.y) * alpha : snapshot.ball.y;
  const ballZ = oldBall ? oldBall.z + (snapshot.ball.z - oldBall.z) * alpha : snapshot.ball.z;
  const lift = ballZ * Math.max(3.5, sy * 0.85);
  context.beginPath();
  context.ellipse(X(ballX), Y(ballY) + 1, ballRadius * (1 + ballZ * 0.05), ballRadius * 0.55, 0, 0, Math.PI * 2);
  context.fillStyle = `rgba(15,18,17,${Math.max(0.1, 0.34 - ballZ * 0.035)})`;
  context.fill();
  context.beginPath();
  context.arc(X(ballX), Y(ballY) - lift, ballRadius * (1 + ballZ * 0.035), 0, Math.PI * 2);
  context.fillStyle = "#f9f5e9";
  context.fill();
  context.strokeStyle = "#161918";
  context.lineWidth = 1.2;
  context.stroke();
}

function drawMarkings(context: CanvasRenderingContext2D, width: number, height: number, sx: number, sy: number) {
  context.strokeStyle = "rgba(246,242,227,.72)";
  context.lineWidth = 1.4;
  context.strokeRect(1, 1, width - 2, height - 2);
  context.beginPath();
  context.moveTo(width / 2, 0);
  context.lineTo(width / 2, height);
  context.stroke();
  context.beginPath();
  context.arc(width / 2, height / 2, 9.15 * sx, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(width / 2, height / 2, 2, 0, Math.PI * 2);
  context.fillStyle = "rgba(246,242,227,.72)";
  context.fill();
  context.strokeRect(0, (68 - 40.3) / 2 * sy, 16.5 * sx, 40.3 * sy);
  context.strokeRect(width - 16.5 * sx, (68 - 40.3) / 2 * sy, 16.5 * sx, 40.3 * sy);
  context.strokeRect(0, (68 - 18.3) / 2 * sy, 5.5 * sx, 18.3 * sy);
  context.strokeRect(width - 5.5 * sx, (68 - 18.3) / 2 * sy, 5.5 * sx, 18.3 * sy);
}

function drawControl(context: CanvasRenderingContext2D, snapshot: MatchSnapshot, width: number, height: number) {
  const cols = 18;
  const rows = 12;
  for (let row = 0; row < rows; row += 1) for (let col = 0; col < cols; col += 1) {
    const x = (col + 0.5) / cols * 105;
    const y = (row + 0.5) / rows * 68;
    const home = snapshot.players.filter((player) => player.team === "home" && !player.red).reduce((sum, player) => sum + 1 / Math.max(2, Math.hypot(player.x - x, player.y - y)), 0);
    const away = snapshot.players.filter((player) => player.team === "away" && !player.red).reduce((sum, player) => sum + 1 / Math.max(2, Math.hypot(player.x - x, player.y - y)), 0);
    const difference = (home - away) / Math.max(0.01, home + away);
    context.fillStyle = difference > 0 ? `rgba(224,77,59,${Math.abs(difference) * 0.25})` : `rgba(26,36,39,${Math.abs(difference) * 0.34})`;
    context.fillRect(col / cols * width, row / rows * height, width / cols + 1, height / rows + 1);
  }
}

function drawHeat(context: CanvasRenderingContext2D, snapshot: MatchSnapshot, selectedId: string, width: number, height: number) {
  const player = snapshot.players.find((candidate) => candidate.id === selectedId);
  if (!player) return;
  const max = Math.max(...player.heat, 1);
  player.heat.forEach((value, index) => {
    const col = index % 12;
    const row = Math.floor(index / 12);
    context.fillStyle = `rgba(240,183,62,${value / max * 0.5})`;
    context.fillRect(col / 12 * width, row / 8 * height, width / 12 + 1, height / 8 + 1);
  });
}
