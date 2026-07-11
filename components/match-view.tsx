"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, ChevronRight, FastForward, Gauge, Layers3, Pause, Play, RefreshCcw, Repeat2, Send, UserRoundCog, X } from "lucide-react";
import type { useMatchWorker } from "@/hooks/use-match-worker";
import { useGameStore } from "@/store/game-store";
import type { PitchOverlay } from "./pitch-canvas";
import { PitchCanvas } from "./pitch-canvas";

type MatchController = ReturnType<typeof useMatchWorker>;

export function MatchView({ match }: { match: MatchController }) {
  const store = useGameStore();
  const [speed, setSpeedState] = useState(1);
  const [overlay, setOverlay] = useState<PitchOverlay>("none");
  const [selectedId, setSelectedId] = useState<string>();
  const [subOpen, setSubOpen] = useState(false);
  const snapshot = match.snapshot;
  const setView = store.setView;

  useEffect(() => {
    if (snapshot?.status === "finished") setView("analysis");
  }, [setView, snapshot?.status]);

  const selectedSim = snapshot?.players.find((player) => player.id === selectedId);
  const selectedData = selectedSim && (selectedSim.team === "home" ? store.home : store.away).players.find((player) => player.id === selectedId);
  const totalPossession = (snapshot?.stats.home.possessionTicks ?? 0) + (snapshot?.stats.away.possessionTicks ?? 0);
  const homePossession = totalPossession ? Math.round((snapshot!.stats.home.possessionTicks / totalPossession) * 100) : 50;
  const minute = snapshot ? Math.min(90, Math.floor(snapshot.clock / 60)) : 0;
  const seconds = snapshot ? Math.floor(snapshot.clock % 60) : 0;

  const setSpeed = (next: number) => { setSpeedState(next); match.setSpeed(next); };

  return (
    <div className="view match-view">
      <div className="match-commandbar">
        <div className="live-indicator"><i /> LIVE ENGINE <span>{snapshot?.status?.toUpperCase() ?? "LOADING"}</span></div>
        <div className="scoreboard-large"><span>{store.home.shortName}</span><strong>{snapshot?.score.home ?? 0}</strong><time>{String(minute).padStart(2, "0")}:{String(seconds).padStart(2, "0")}</time><strong>{snapshot?.score.away ?? 0}</strong><span>{store.away.shortName}</span></div>
        <div className="match-controls">
          <button className="icon-button" onClick={match.pause} title="Pause match"><Pause size={17} /></button>
          <button className="icon-button primary-icon" onClick={match.play} title="Play match"><Play size={17} /></button>
          <div className="speed-control">{[1, 2, 4].map((item) => <button key={item} className={speed === item ? "active" : ""} onClick={() => setSpeed(item)}>{item}x</button>)}</div>
          <button className="command-button" onClick={() => match.applyTactics(store.homeTactics)}><Send size={16} /> Apply tactics</button>
        </div>
      </div>

      <div className="match-layout">
        <section className="match-stage">
          <div className="overlay-toolbar">
            <span>VIEW</span>
            {(["none", "intentions", "control", "heat"] as PitchOverlay[]).map((item) => <button key={item} className={overlay === item ? "active" : ""} onClick={() => setOverlay(item)}>{item === "none" ? <Gauge size={15} /> : item === "intentions" ? <FastForward size={15} /> : item === "control" ? <Layers3 size={15} /> : <BarChart3 size={15} />}{item}</button>)}
          </div>
          <div className="canvas-frame"><PitchCanvas snapshot={snapshot} home={store.home} away={store.away} overlay={overlay} selectedId={selectedId} onSelect={setSelectedId} /></div>
          <div className="match-stat-strip">
            <MatchStat label="POSSESSION" home={`${homePossession}%`} away={`${100 - homePossession}%`} homeShare={homePossession} />
            <MatchStat label="SHOTS" home={snapshot?.stats.home.shots ?? 0} away={snapshot?.stats.away.shots ?? 0} homeShare={(snapshot?.stats.home.shots ?? 0) / Math.max(1, (snapshot?.stats.home.shots ?? 0) + (snapshot?.stats.away.shots ?? 0)) * 100} />
            <MatchStat label="xG" home={(snapshot?.stats.home.xg ?? 0).toFixed(2)} away={(snapshot?.stats.away.xg ?? 0).toFixed(2)} homeShare={(snapshot?.stats.home.xg ?? 0) / Math.max(.01, (snapshot?.stats.home.xg ?? 0) + (snapshot?.stats.away.xg ?? 0)) * 100} />
            <MatchStat label="HIGH REGAINS" home={snapshot?.stats.home.highRecoveries ?? 0} away={snapshot?.stats.away.highRecoveries ?? 0} homeShare={50} />
          </div>
        </section>

        <aside className="match-rail">
          <section className="rail-section tactical-read"><header><span className="panel-kicker">ASSISTANT READ</span><strong>{minute}&apos; REPORT</strong></header>{snapshot?.tacticalNotes.map((note, index) => <div key={`${note}-${index}`}><i>{index + 1}</i><p>{note}</p></div>)}</section>
          <section className="rail-section event-feed"><header><span className="panel-kicker">MATCH FEED</span><strong>{snapshot?.events.length ?? 0} EVENTS</strong></header><div>{snapshot?.events.slice(0, 12).map((event) => <article key={event.id} className={`importance-${event.importance}`}><time>{event.minute}&apos;</time><span><strong>{event.type.toUpperCase()}</strong>{event.text}</span></article>)}</div></section>
          <div className="rail-actions"><button onClick={() => setSubOpen(true)}><UserRoundCog size={17} /> Substitution</button><button onClick={() => store.setView("tactics")}><Repeat2 size={17} /> Change shape</button></div>
        </aside>

        {selectedData && selectedSim && <aside className="selected-player-float"><button onClick={() => setSelectedId(undefined)} title="Close player details"><X size={14} /></button><span className="panel-kicker">ON-PITCH READOUT</span><h3>{selectedData.number} {selectedData.lastName}</h3><p>{selectedSim.roleId.replaceAll("-", " ")} · {selectedSim.intention}</p><div><span>FIT<strong>{selectedData.overall}</strong></span><span>COND<strong>{Math.round(100 - selectedSim.fatigue)}</strong></span><span>RATE<strong>{selectedSim.rating.toFixed(1)}</strong></span></div></aside>}
      </div>

      {subOpen && <SubstitutionDialog match={match} onClose={() => setSubOpen(false)} />}
    </div>
  );
}

function MatchStat({ label, home, away, homeShare }: { label: string; home: string | number; away: string | number; homeShare: number }) {
  return <div className="match-stat"><span>{label}</span><div><strong>{home}</strong><i><b style={{ width: `${Math.max(5, Math.min(95, homeShare))}%` }} /></i><strong>{away}</strong></div></div>;
}

function SubstitutionDialog({ match, onClose }: { match: MatchController; onClose: () => void }) {
  const store = useGameStore();
  const [outId, setOutId] = useState(store.home.startingIds[0]);
  const [inId, setInId] = useState(store.home.benchIds[0]);
  const snapshot = match.snapshot;
  const activeIds = useMemo(() => new Set(snapshot?.players.filter((player) => player.team === "home" && !player.red).map((player) => player.id) ?? store.home.startingIds), [snapshot, store.home.startingIds]);
  const active = store.home.players.filter((player) => activeIds.has(player.id));
  const bench = store.home.players.filter((player) => !activeIds.has(player.id));
  return <div className="modal-backdrop"><section className="sub-dialog"><header><div><span className="eyebrow">MATCHDAY CHANGE</span><h2>Substitution</h2></div><button className="icon-button" onClick={onClose}><X size={18} /></button></header><div className="sub-columns"><label><span>PLAYER OFF</span><select value={outId} onChange={(event) => setOutId(event.target.value)}>{active.map((player) => { const sim = snapshot?.players.find((candidate) => candidate.id === player.id); return <option value={player.id} key={player.id}>{player.number} {player.lastName} · {sim ? Math.round(100 - sim.fatigue) : 100}%</option>; })}</select></label><ChevronRight size={22} /><label><span>PLAYER ON</span><select value={inId} onChange={(event) => setInId(event.target.value)}>{bench.map((player) => <option value={player.id} key={player.id}>{player.number} {player.lastName} · {player.primaryPosition} · {player.overall}</option>)}</select></label></div><footer><button className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" onClick={() => { match.substitute(outId, inId); onClose(); }}><RefreshCcw size={16} /> Confirm change</button></footer></section></div>;
}
