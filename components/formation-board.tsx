"use client";

import { FORMATIONS } from "@/engine/formations";
import { getRole } from "@/engine/roles";
import type { Squad, TeamTactics } from "@/engine/types";

interface FormationBoardProps {
  squad: Squad;
  tactics: TeamTactics;
  selectedSlot?: number;
  onSelectSlot?: (index: number) => void;
  compact?: boolean;
}

export function FormationBoard({ squad, tactics, selectedSlot, onSelectSlot, compact }: FormationBoardProps) {
  const slots = FORMATIONS[tactics.formation];
  return (
    <div className={`formation-board ${compact ? "compact" : ""}`} aria-label={`${tactics.formation} formation`}>
      <div className="pitch-markings"><span className="halfway" /><span className="center-circle" /><span className="box left" /><span className="box right" /></div>
      {slots.map((slot, index) => {
        const player = squad.players.find((candidate) => candidate.id === squad.startingIds[index]);
        const assignment = tactics.assignments[slot.key];
        return (
          <button
            key={slot.key}
            className={`formation-player ${selectedSlot === index ? "selected" : ""}`}
            style={{ left: `${(slot.x / 105) * 100}%`, top: `${(slot.y / 68) * 100}%` }}
            onClick={() => onSelectSlot?.(index)}
            title={player ? `${player.firstName} ${player.lastName}, ${getRole(assignment?.roleId ?? "box-to-box").name}` : slot.position}
          >
            <span className="player-disc">{player?.number ?? index + 1}</span>
            <span className="formation-name">{player?.lastName ?? slot.position}</span>
            {!compact && <small>{assignment ? getRole(assignment.roleId).name : slot.position}</small>}
          </button>
        );
      })}
    </div>
  );
}
