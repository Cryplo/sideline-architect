"use client";

import { ArrowRightLeft, Database, Footprints, Gauge, HeartPulse, Shield, Sparkles, Star, StarHalf } from "lucide-react";
import { useMemo, useState } from "react";
import { useGameStore } from "@/store/game-store";
import { FormationBoard } from "./formation-board";
import { FORMATIONS, FORMATION_IDS } from "@/engine/formations";
import { rolesForPosition } from "@/engine/roles";
import type { Player } from "@/engine/types";

export function SquadView() {
  const store = useGameStore();
  const [saved, setSaved] = useState(false);
  const selected = store.home.players.find((player) => player.id === store.selectedPlayerId) ?? store.home.players[0];
  const starters = useMemo(() => new Set(store.home.startingIds), [store.home.startingIds]);
  const slot = FORMATIONS[store.homeTactics.formation][store.selectedSlot];
  const currentStarter = store.home.players.find((player) => player.id === store.home.startingIds[store.selectedSlot]);
  const candidates = useMemo(() => {
    const roles = rolesForPosition(slot.position);
    const fit = (player: Player) => {
      const roleFit = Math.max(...roles.map((role) => player.roleSuitability[role.id] ?? 0));
      const positionalFit = player.primaryPosition === slot.position ? 12 : player.secondaryPositions.includes(slot.position) ? 5 : -18;
      return roleFit + positionalFit;
    };
    return store.home.players.filter((player) => !starters.has(player.id)).sort((a, b) => fit(b) - fit(a) || b.overall - a.overall);
  }, [slot.position, starters, store.home.players]);

  return (
    <div className="view squad-view">
      <div className="view-heading">
        <div><span className="eyebrow">TEAM SETUP / 26 PLAYERS</span><h1>{store.home.name}</h1><p>Select the lineup and base shape before defining behavior in Tactics.</p></div>
        <div className="heading-side"><button className="secondary-button" onClick={() => { localStorage.setItem(`touchline-squad-${store.settings.seed}`, JSON.stringify({ settings: store.settings, home: store.home, away: store.away, homeTactics: store.homeTactics, awayTactics: store.awayTactics, savedAt: new Date().toISOString() })); setSaved(true); }}><Database size={15} /> {saved ? "Saved" : "Save dataset"}</button><div className="heading-metrics"><Metric label="AVG OVR" value={Math.round(store.home.players.reduce((sum, player) => sum + player.overall, 0) / 26)} rating /><Metric label="AVG AGE" value={(store.home.players.reduce((sum, player) => sum + player.age, 0) / 26).toFixed(1)} /><Metric label="SHAPE" value={store.homeTactics.formation} /></div></div>
      </div>

      <section className="panel setup-command-strip">
        <label><span>Formation</span><select className="formation-menu" value={store.homeTactics.formation} onChange={(event) => store.setFormation(event.target.value as typeof store.homeTactics.formation)}>{FORMATION_IDS.map((formation) => <option key={formation} value={formation}>{formation}</option>)}</select></label>
        <QuickRange label="Mentality" value={store.homeTactics.mentality} onChange={(mentality) => store.updateTactics({ mentality })} />
        <QuickRange label="Width" value={store.homeTactics.width} onChange={(width) => store.updateTactics({ width })} />
        <QuickRange label="Tempo" value={store.homeTactics.tempo} onChange={(tempo) => store.updateTactics({ tempo })} />
        <QuickRange label="Pressing" value={store.homeTactics.pressing} onChange={(pressing) => store.updateTactics({ pressing })} />
      </section>

      <div className="squad-layout setup-layout">
        <section className="panel lineup-panel">
          <header className="panel-header"><div><span className="panel-kicker">STARTING XI</span><h2>{slot.position} · {currentStarter?.lastName}</h2></div><span className="formation-chip">{store.homeTactics.formation}</span></header>
          <FormationBoard squad={store.home} tactics={store.homeTactics} selectedSlot={store.selectedSlot} onSelectSlot={store.selectSlot} />
        </section>

        <section className="panel roster-panel">
          <header className="panel-header replacement-header"><div><span className="panel-kicker">REPLACE {currentStarter?.number} {currentStarter?.lastName}</span><h2>{slot.position} candidates</h2></div><span className="count-chip">{starters.size} / 11</span></header>
          <div className="pool-filter segmented"><button className="active">Bench</button></div>
          <div className="table-wrap">
            <table className="roster-table">
              <thead><tr><th>#</th><th>Player</th><th>Pos</th><th>Age</th><th>OVR</th><th>Fit</th><th /></tr></thead>
              <tbody>{candidates.map((player) => {
                const roles = rolesForPosition(slot.position);
                const roleFit = Math.max(...roles.map((role) => player.roleSuitability[role.id] ?? 0));
                const bestFit = roleFit + (player.primaryPosition === slot.position ? 12 : player.secondaryPositions.includes(slot.position) ? 5 : -18);
                return <tr key={player.id} className={selected.id === player.id ? "selected" : ""} onClick={() => store.selectPlayer(player.id)}>
                  <td>{player.number}</td><td><strong>{player.lastName}</strong><small>{player.firstName}</small></td><td><span className="position-tag">{player.primaryPosition}</span></td><td>{player.age}</td><td><StarRating value={player.overall} compact /></td><td><StarRating value={bestFit} compact /></td><td><button className="status-button swap-button" onClick={(event) => { event.stopPropagation(); store.setStarter(player.id, store.selectedSlot); }} title={`Replace ${currentStarter?.lastName} with ${player.lastName}`}><ArrowRightLeft size={12} /> Replace</button></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        </section>

        <PlayerInspector player={selected} />
      </div>
    </div>
  );
}

function Metric({ label, value, rating = false }: { label: string; value: string | number; rating?: boolean }) {
  return <div className="heading-metric"><span>{label}</span>{rating && typeof value === "number" ? <StarRating value={value} compact /> : <strong>{value}</strong>}</div>;
}

function QuickRange({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <label className="setup-range"><span>{label}<strong>{value}</strong></span><input type="range" min="0" max="100" value={value} onChange={(event) => onChange(Number(event.target.value))} /></label>;
}

function PlayerInspector({ player }: { player: Player }) {
  const average = (...values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const headline: [string, number][] = player.primaryPosition === "GK" ? [
    ["Shot stopping", average(player.attributes.shotStopping, player.attributes.anticipation)],
    ["Handling", average(player.attributes.handling, player.attributes.concentration)],
    ["Distribution", average(player.attributes.passing, player.attributes.longPassing, player.attributes.technique)],
    ["Positioning", average(player.attributes.positioning, player.attributes.decisions)],
    ["Sweeping", average(player.attributes.sweeping, player.attributes.acceleration)],
    ["Physical", average(player.attributes.strength, player.attributes.jumping, player.attributes.agility)],
  ] : [
    ["Pace", average(player.attributes.acceleration, player.attributes.pace)],
    ["Shooting", average(player.attributes.finishing, player.attributes.technique, player.attributes.composure)],
    ["Passing", average(player.attributes.passing, player.attributes.longPassing, player.attributes.vision, player.attributes.crossing)],
    ["Dribbling", average(player.attributes.dribbling, player.attributes.firstTouch, player.attributes.agility, player.attributes.technique)],
    ["Defending", average(player.attributes.tackling, player.attributes.marking, player.attributes.positioning, player.attributes.anticipation)],
    ["Physical", average(player.attributes.strength, player.attributes.stamina, player.attributes.jumping, player.attributes.aggression)],
  ];
  return (
    <aside className="panel player-inspector">
      <header className="player-identity"><div className="shirt-number">{player.number}</div><div><span>{player.nationality} / {player.preferredFoot} FOOT</span><h2>{player.firstName}<br /><strong>{player.lastName}</strong></h2><p>{player.primaryPosition} · {player.height} cm · Age {player.age}</p></div></header>
      <div className="player-vitals"><span><Gauge size={15} /> OVR <StarRating value={player.overall} compact /></span><span><Sparkles size={15} /> POT <StarRating value={player.potential} compact /></span><span><HeartPulse size={15} /> CON <strong>{player.condition}%</strong></span></div>
      <div className="rating-profile"><RadarChart ratings={headline} /><div className="headline-ratings">{headline.map(([label, value]) => <div key={label}><span>{label}</span><StarRating value={value} /></div>)}</div></div>
      <div className="player-traits"><span><Footprints size={14} /> {player.secondaryPositions.length ? `Covers ${player.secondaryPositions.join(", ")}` : "Specialist"}</span><span><Shield size={14} /> Weak foot {player.weakFoot}</span></div>
    </aside>
  );
}

function RadarChart({ ratings }: { ratings: [string, number][] }) {
  const center = 100;
  const radius = 68;
  const point = (index: number, scale: number) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / ratings.length;
    return `${center + Math.cos(angle) * radius * scale},${center + Math.sin(angle) * radius * scale}`;
  };
  const data = ratings.map(([, value], index) => point(index, value / 100)).join(" ");
  return <div className="radar-chart"><svg viewBox="0 0 200 200" role="img" aria-label="Player rating radar chart">
    {[1, .75, .5, .25].map((scale) => <polygon key={scale} points={ratings.map((_, index) => point(index, scale)).join(" ")} className="radar-grid" />)}
    {ratings.map((_, index) => <line key={index} x1={center} y1={center} x2={point(index, 1).split(",")[0]} y2={point(index, 1).split(",")[1]} className="radar-axis" />)}
    <polygon points={data} className="radar-data" />
    {ratings.map(([label], index) => { const [x, y] = point(index, 1.22).split(","); return <text key={label} x={x} y={y} textAnchor="middle" dominantBaseline="middle">{label.toUpperCase()}</text>; })}
  </svg></div>;
}

function StarRating({ value, compact = false }: { value: number; compact?: boolean }) {
  const stars = Math.max(0.5, Math.min(5, Math.round(value / 10) / 2));
  const size = compact ? 9 : 12;
  return <span className={`stars ${compact ? "compact" : ""}`} title={`${stars.toFixed(1)} of 5 stars`} aria-label={`${stars.toFixed(1)} out of 5 stars`}>{[0, 1, 2, 3, 4].map((index) => stars >= index + 1 ? <Star key={index} size={size} fill="currentColor" /> : stars >= index + 0.5 ? <StarHalf key={index} size={size} fill="currentColor" /> : <Star key={index} size={size} />)}</span>;
}
