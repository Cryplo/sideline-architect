"use client";

import { useMemo, useState } from "react";
import { ArrowDownUp, Check, CircleDot, Download, MoveHorizontal, Route, Save, Send, Shield, Zap } from "lucide-react";
import { FORMATIONS, FORMATION_IDS } from "@/engine/formations";
import { rolesForPosition } from "@/engine/roles";
import type { TeamTactics } from "@/engine/types";
import { useGameStore } from "@/store/game-store";
import { FormationBoard } from "./formation-board";

type TacticPhase = "possession" | "defending" | "transition";

export function TacticsView({ onApply }: { onApply: () => void }) {
  const store = useGameStore();
  const [phase, setPhase] = useState<TacticPhase>("possession");
  const [selectedSlot, setSelectedSlot] = useState(5);
  const [savedTactics, setSavedTactics] = useState<{ name: string; tactics: TeamTactics }[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem("touchline-tactics") ?? "[]"); } catch { return []; }
  });
  const tactics = store.homeTactics;
  const slot = FORMATIONS[tactics.formation][selectedSlot] ?? FORMATIONS[tactics.formation][0];
  const assignment = tactics.assignments[slot.key];
  const player = store.home.players.find((candidate) => candidate.id === assignment?.playerId);
  const roles = useMemo(() => rolesForPosition(slot.position), [slot.position]);

  const savePreset = () => {
    const name = window.prompt("Name this tactical preset", `${tactics.formation} match plan`);
    if (!name) return;
    const next = [...savedTactics.filter((preset) => preset.name !== name), { name, tactics }];
    setSavedTactics(next);
    localStorage.setItem("touchline-tactics", JSON.stringify(next));
  };

  return (
    <div className="view tactics-view">
      <div className="view-heading">
        <div><span className="eyebrow">TACTICAL MODEL / LIVE EDITABLE</span><h1>Match plan</h1><p>Build the team&apos;s behavior by phase, then assign each player a job inside that structure.</p></div>
        <div className="tactics-actions"><span className="pending-state"><CircleDot size={14} /> LOCAL DRAFT</span>{savedTactics.length > 0 && <label className="preset-picker"><Download size={14} /><select defaultValue="" onChange={(event) => { const preset = savedTactics.find((item) => item.name === event.target.value); if (preset) store.updateTactics(preset.tactics); }}><option value="" disabled>Load preset</option>{savedTactics.map((preset) => <option value={preset.name} key={preset.name}>{preset.name}</option>)}</select></label>}<button className="secondary-button" onClick={savePreset}><Save size={16} /> Save preset</button><button className="primary-button" onClick={onApply}><Send size={17} /> Send instructions</button></div>
      </div>

      <div className="tactics-layout">
        <section className="panel tactics-controls">
          <div className="formation-selector"><span className="panel-kicker">BASE FORMATION</span><select className="formation-menu" value={tactics.formation} onChange={(event) => { store.setFormation(event.target.value as TeamTactics["formation"]); setSelectedSlot(0); }}>{FORMATION_IDS.map((formation) => <option key={formation} value={formation}>{formation}</option>)}</select></div>
          <div className="phase-tabs">{(["possession", "defending", "transition"] as TacticPhase[]).map((item) => <button key={item} className={phase === item ? "active" : ""} onClick={() => setPhase(item)}>{item === "possession" ? <Route size={17} /> : item === "defending" ? <Shield size={17} /> : <Zap size={17} />}{item}</button>)}</div>
          <div className="control-section">
            {phase === "possession" && <>
              <ControlRange label="Mentality" left="Cautious" right="Aggressive" value={tactics.mentality} onChange={(mentality) => store.updateTactics({ mentality })} />
              <ControlRange label="Attacking width" left="Narrow" right="Wide" value={tactics.width} onChange={(width) => store.updateTactics({ width })} />
              <ControlRange label="Tempo" left="Patient" right="Urgent" value={tactics.tempo} onChange={(tempo) => store.updateTactics({ tempo })} />
              <ControlRange label="Passing directness" left="Short" right="Direct" value={tactics.directness} onChange={(directness) => store.updateTactics({ directness })} />
              <SelectControl label="Build-up method" value={tactics.buildUp} options={["short", "mixed", "direct"]} onChange={(buildUp) => store.updateTactics({ buildUp: buildUp as TeamTactics["buildUp"] })} />
              <SelectControl label="Progression focus" value={tactics.focus} options={["left", "center", "right", "balanced"]} onChange={(focus) => store.updateTactics({ focus: focus as TeamTactics["focus"] })} />
            </>}
            {phase === "defending" && <>
              <ControlRange label="Defensive line" left="Deep" right="High" value={tactics.defensiveLine} onChange={(defensiveLine) => store.updateTactics({ defensiveLine })} />
              <ControlRange label="Engagement line" left="Own half" right="Their box" value={tactics.engagementLine} onChange={(engagementLine) => store.updateTactics({ engagementLine })} />
              <ControlRange label="Pressing intensity" left="Regroup" right="Relentless" value={tactics.pressing} onChange={(pressing) => store.updateTactics({ pressing })} />
              <ControlRange label="Compactness" left="Stretch" right="Compact" value={tactics.compactness} onChange={(compactness) => store.updateTactics({ compactness })} />
            </>}
            {phase === "transition" && <>
              <ToggleControl label="Counter after regain" description="Attack before the opponent can reset." active={tactics.counter} onChange={(counter) => store.updateTactics({ counter })} />
              <ToggleControl label="Counterpress after loss" description="Nearest players close the ball immediately." active={tactics.counterPress} onChange={(counterPress) => store.updateTactics({ counterPress })} />
              <div className="tradeoff-note"><ArrowDownUp size={18} /><div><strong>Transition tradeoff</strong><p>Counterpressing improves high recoveries but consumes more stamina and exposes the space behind the first wave.</p></div></div>
            </>}
          </div>
        </section>

        <section className="panel tactics-board-panel">
          <header className="panel-header"><div><span className="panel-kicker">BEHAVIOR PREVIEW</span><h2>{phase === "possession" ? "In-possession shape" : phase === "defending" ? "Defensive block" : "Transition structure"}</h2></div><span className="formation-chip">{tactics.formation}</span></header>
          <FormationBoard squad={store.home} tactics={tactics} selectedSlot={selectedSlot} onSelectSlot={setSelectedSlot} />
          <div className="shape-legend"><span><i className="base" /> Base position</span><span><i className="selected" /> Selected assignment</span><span><MoveHorizontal size={14} /> Role alters phase position</span></div>
        </section>

        <aside className="panel assignment-panel">
          <header><span className="panel-kicker">INDIVIDUAL ASSIGNMENT</span><div className="assignment-player"><span>{player?.number ?? "-"}</span><div><h2>{player?.lastName ?? slot.position}</h2><p>{slot.position} · {player?.overall ?? "-"} OVR</p></div></div></header>
          {assignment && <>
            <label className="field"><span>Role</span><select value={assignment.roleId} onChange={(event) => store.updateAssignment(slot.key, { roleId: event.target.value })}>{roles.map((role) => <option value={role.id} key={role.id}>{role.name}</option>)}</select></label>
            <label className="field"><span>Duty</span><div className="segmented duties">{(["defend", "support", "attack"] as const).map((duty) => <button key={duty} className={assignment.duty === duty ? "active" : ""} onClick={() => store.updateAssignment(slot.key, { duty })}>{duty}</button>)}</div></label>
            <div className="instruction-list">
              <InstructionSelect label="Pressing" value={assignment.instruction.pressing} values={["less", "normal", "more"]} onChange={(pressing) => store.updateAssignment(slot.key, { instruction: { pressing: pressing as typeof assignment.instruction.pressing } })} />
              <InstructionSelect label="Risk" value={assignment.instruction.risk} values={["safer", "normal", "expressive"]} onChange={(risk) => store.updateAssignment(slot.key, { instruction: { risk: risk as typeof assignment.instruction.risk } })} />
              <InstructionSelect label="Movement" value={assignment.instruction.movement} values={["hold", "normal", "roam"]} onChange={(movement) => store.updateAssignment(slot.key, { instruction: { movement: movement as typeof assignment.instruction.movement } })} />
              <InstructionSelect label="Forward runs" value={assignment.instruction.forwardRuns} values={["less", "normal", "more"]} onChange={(forwardRuns) => store.updateAssignment(slot.key, { instruction: { forwardRuns: forwardRuns as typeof assignment.instruction.forwardRuns } })} />
              <InstructionSelect label="Tackling" value={assignment.instruction.tackling} values={["stay-on-feet", "normal", "harder"]} onChange={(tackling) => store.updateAssignment(slot.key, { instruction: { tackling: tackling as typeof assignment.instruction.tackling } })} />
            </div>
          </>}
        </aside>
      </div>
    </div>
  );
}

function ControlRange({ label, left, right, value, onChange }: { label: string; left: string; right: string; value: number; onChange: (value: number) => void }) {
  return <label className="tactic-range"><span><strong>{label}</strong><b>{value}</b></span><input type="range" min="0" max="100" value={value} onChange={(event) => onChange(Number(event.target.value))} /><small><i>{left}</i><i>{right}</i></small></label>;
}

function SelectControl({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) {
  return <label className="field"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option value={option} key={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}</select></label>;
}

function ToggleControl({ label, description, active, onChange }: { label: string; description: string; active: boolean; onChange: (active: boolean) => void }) {
  return <button className={`toggle-row ${active ? "active" : ""}`} onClick={() => onChange(!active)}><span className="toggle"><i /></span><span><strong>{label}</strong><small>{description}</small></span>{active && <Check size={17} />}</button>;
}

function InstructionSelect({ label, value, values, onChange }: { label: string; value: string; values: string[]; onChange: (value: string) => void }) {
  return <label><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{values.map((item) => <option value={item} key={item}>{item.replaceAll("-", " ")}</option>)}</select></label>;
}
