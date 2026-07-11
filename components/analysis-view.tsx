"use client";

import { useMemo, useState } from "react";
import { Archive, ArrowUpRight, BarChart3, Eye, Network, RotateCcw, Target, Trash2 } from "lucide-react";
import type { MatchSnapshot, SimPlayer, Squad } from "@/engine/types";
import { useGameStore } from "@/store/game-store";

interface SavedReplay {
  key: string;
  snapshot: MatchSnapshot;
  home: Squad;
  away: Squad;
  savedAt: string;
}

export function AnalysisView({ snapshot: liveSnapshot }: { snapshot?: MatchSnapshot }) {
  const store = useGameStore();
  const [loadedSnapshot, setLoadedSnapshot] = useState<MatchSnapshot>();
  const [savedReplays, setSavedReplays] = useState<SavedReplay[]>(() => readReplays());
  const snapshot = loadedSnapshot ?? liveSnapshot;
  const [selectedId, setSelectedId] = useState<string | undefined>(() => liveSnapshot?.players.find((player) => player.team === "home")?.id);
  const selected = snapshot?.players.find((player) => player.id === selectedId);
  const selectedData = store.home.players.find((player) => player.id === selectedId);
  const totalPossession = (snapshot?.stats.home.possessionTicks ?? 0) + (snapshot?.stats.away.possessionTicks ?? 0);
  const homePossession = totalPossession ? Math.round((snapshot!.stats.home.possessionTicks / totalPossession) * 100) : 50;
  const players = useMemo(() => snapshot?.players.filter((player) => player.team === "home").sort((a, b) => b.rating - a.rating) ?? [], [snapshot]);

  const refreshReplays = () => setSavedReplays(readReplays());

  const saveReplay = () => {
    if (!snapshot) return;
    localStorage.setItem(`touchline-replay-${snapshot.id}`, JSON.stringify({ snapshot, home: store.home, away: store.away, savedAt: new Date().toISOString() }));
    refreshReplays();
  };

  return (
    <div className="view analysis-view">
      <div className="view-heading">
        <div><span className="eyebrow">MATCH INTELLIGENCE / {snapshot?.status === "finished" ? "FINAL" : "LIVE"}</span><h1>Analysis room</h1><p>Read the match through territory, chance quality, role behavior, and the timing of tactical changes.</p></div>
        <div className="analysis-actions"><button className="secondary-button" onClick={saveReplay}><Archive size={17} /> Save replay</button><button className="primary-button" onClick={store.newMatch}><RotateCcw size={17} /> New match</button></div>
      </div>

      {!snapshot ? <div className="empty-analysis"><BarChart3 size={34} /><h2>No match data yet</h2><p>Open Match and start the engine to produce live tactical analysis.</p><button className="primary-button" onClick={() => store.setView("match")}>Open match center</button></div> : <>
        <section className="analysis-scoreline"><div><span>{store.home.name}</span><strong>{snapshot.score.home}</strong></div><time>{snapshot.status === "finished" ? "FULL TIME" : `${Math.floor(snapshot.clock / 60)} MINUTES`}</time><div><strong>{snapshot.score.away}</strong><span>{store.away.name}</span></div></section>

        <div className="analysis-grid">
          <section className="panel overview-panel"><header className="panel-header"><div><span className="panel-kicker">MATCH CONTROL</span><h2>Performance profile</h2></div><Target size={20} /></header><div className="comparison-table">
            <Comparison label="Possession" home={homePossession} away={100 - homePossession} suffix="%" />
            <Comparison label="Shots" home={snapshot.stats.home.shots} away={snapshot.stats.away.shots} />
            <Comparison label="Expected goals" home={snapshot.stats.home.xg} away={snapshot.stats.away.xg} decimals={2} />
            <Comparison label="Pass completion" home={percent(snapshot.stats.home.completedPasses, snapshot.stats.home.passes)} away={percent(snapshot.stats.away.completedPasses, snapshot.stats.away.passes)} suffix="%" />
            <Comparison label="High recoveries" home={snapshot.stats.home.highRecoveries} away={snapshot.stats.away.highRecoveries} />
            <Comparison label="Fouls" home={snapshot.stats.home.fouls} away={snapshot.stats.away.fouls} />
          </div></section>

          <section className="panel heat-panel"><header className="panel-header"><div><span className="panel-kicker">POSITIONAL RECORD</span><h2>Player heatmap</h2></div><select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{players.map((player) => { const data = store.home.players.find((candidate) => candidate.id === player.id); return <option value={player.id} key={player.id}>{data?.number} {data?.lastName}</option>; })}</select></header><HeatMap player={selected} /><div className="heat-summary"><div><span>{selectedData?.lastName}</span><strong>{selected?.rating.toFixed(1)}</strong></div><p>{selected?.roleId.replaceAll("-", " ")} · {selected?.touches} touches · {selected?.completedPasses}/{selected?.passes} passes</p></div></section>

          <section className="panel ratings-panel"><header className="panel-header"><div><span className="panel-kicker">PLAYER OUTPUT</span><h2>Ratings</h2></div><ArrowUpRight size={20} /></header><div className="ratings-list">{players.map((player) => <RatingRow key={player.id} player={player} squad={store.home} onSelect={() => setSelectedId(player.id)} />)}</div></section>

          <section className="panel timeline-panel"><header className="panel-header"><div><span className="panel-kicker">DECISION LOG</span><h2>Tactical timeline</h2></div><Network size={20} /></header><div className="analysis-timeline">{snapshot.events.filter((event) => event.importance > 1 || event.type === "tactical").slice().reverse().map((event) => <article key={event.id}><time>{event.minute}&apos;</time><i className={`event-${event.type}`} /><div><strong>{event.type}</strong><p>{event.text}</p></div></article>)}</div></section>
        </div>
        <section className="panel replay-browser"><header className="panel-header"><div><span className="panel-kicker">LOCAL ARCHIVE</span><h2>Saved match records</h2></div><Archive size={20} /></header>{savedReplays.length === 0 ? <p>No saved records. Save the current match to preserve its final snapshot and tactical event log.</p> : <div>{savedReplays.map((replay) => <article key={replay.key}><span><strong>{replay.home.shortName} {replay.snapshot.score.home} - {replay.snapshot.score.away} {replay.away.shortName}</strong><small>{new Date(replay.savedAt).toLocaleString()} · Seed {replay.snapshot.seed}</small></span><button title="View saved analysis" onClick={() => { setLoadedSnapshot(replay.snapshot); setSelectedId(replay.snapshot.players.find((player) => player.team === "home")?.id); }}><Eye size={16} /></button><button title="Delete saved match" onClick={() => { localStorage.removeItem(replay.key); if (loadedSnapshot?.id === replay.snapshot.id) setLoadedSnapshot(undefined); refreshReplays(); }}><Trash2 size={16} /></button></article>)}</div>}</section>
      </>}
    </div>
  );
}

function Comparison({ label, home, away, suffix = "", decimals = 0 }: { label: string; home: number; away: number; suffix?: string; decimals?: number }) {
  const total = home + away || 1;
  const share = home / total * 100;
  return <div className="comparison-row"><span>{Number(home).toFixed(decimals)}{suffix}</span><div><strong>{label}</strong><i><b style={{ width: `${share}%` }} /></i></div><span>{Number(away).toFixed(decimals)}{suffix}</span></div>;
}

function HeatMap({ player }: { player?: SimPlayer }) {
  const max = Math.max(...(player?.heat ?? [1]), 1);
  return <div className="analysis-heatmap"><div className="heat-markings"><i /><b /></div>{(player?.heat ?? new Array(96).fill(0)).map((value, index) => <span key={index} style={{ opacity: 0.05 + value / max * 0.78 }} />)}</div>;
}

function RatingRow({ player, squad, onSelect }: { player: SimPlayer; squad: Squad; onSelect: () => void }) {
  const data = squad.players.find((candidate) => candidate.id === player.id);
  if (!data) return null;
  return <button onClick={onSelect}><span className="rating-shirt">{data.number}</span><span><strong>{data.lastName}</strong><small>{player.roleId.replaceAll("-", " ")}</small></span><span className="rating-output">{player.completedPasses}/{player.passes}<small>PASS</small></span><span className={`match-rating ${player.rating >= 7.4 ? "high" : player.rating < 6 ? "low" : ""}`}>{player.rating.toFixed(1)}</span></button>;
}

const percent = (value: number, total: number) => total ? Math.round(value / total * 100) : 0;

function readReplays(): SavedReplay[] {
  if (typeof window === "undefined") return [];
  return Object.keys(localStorage).filter((key) => key.startsWith("touchline-replay-")).flatMap((key) => {
    try { return [{ key, ...JSON.parse(localStorage.getItem(key) ?? "") } as SavedReplay]; } catch { return []; }
  }).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
