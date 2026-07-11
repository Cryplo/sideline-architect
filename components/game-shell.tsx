"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  ChevronRight,
  ClipboardList,
  Dices,
  Radio,
  Settings2,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useGameStore, type GameView } from "@/store/game-store";
import { useMatchWorker } from "@/hooks/use-match-worker";
import { SquadView } from "./squad-view";
import { TacticsView } from "./tactics-view";
import { MatchView } from "./match-view";
import { AnalysisView } from "./analysis-view";
import { GenerationPanel } from "./generation-panel";

const NAV: { id: GameView; label: string; icon: typeof Users }[] = [
  { id: "squad", label: "Squad", icon: Users },
  { id: "tactics", label: "Tactics", icon: ClipboardList },
  { id: "match", label: "Match", icon: Radio },
  { id: "analysis", label: "Analysis", icon: BarChart3 },
];

export function GameShell() {
  const store = useGameStore();
  const match = useMatchWorker({
    home: store.matchSetup.home,
    away: store.matchSetup.away,
    homeTactics: store.matchSetup.homeTactics,
    awayTactics: store.matchSetup.awayTactics,
    seed: store.matchSetup.seed,
    version: store.matchVersion,
  });
  const [clock, setClock] = useState("");

  useEffect(() => {
    const update = () => setClock(new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit" }).format(new Date()));
    update();
    const id = window.setInterval(update, 30000);
    return () => window.clearInterval(id);
  }, []);

  const snapshot = match.snapshot;
  const minute = snapshot ? Math.min(90, Math.floor(snapshot.clock / 60)) : 0;

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => store.setView("squad")} aria-label="Open squad view">
          <span className="brand-mark"><span /></span>
          <span><strong>SIDELINE ARCHITECT</strong><small>TACTICAL MATCH LAB</small></span>
        </button>
        <div className="fixture-strip" aria-label="Current fixture">
          <span className="team-code">{store.home.shortName}</span>
          <strong>{snapshot?.score.home ?? 0}</strong>
          <span className="match-minute">{snapshot?.status === "finished" ? "FT" : `${minute}'`}</span>
          <strong>{snapshot?.score.away ?? 0}</strong>
          <span className="team-code">{store.away.shortName}</span>
        </div>
        <div className="top-actions">
          <span className="system-state"><Activity size={14} /> ENGINE {match.error ? "FAULT" : "READY"}</span>
          <span className="desk-clock">{clock}</span>
          <button className="icon-button" onClick={() => store.setSettingsOpen(true)} title="Squad generation settings"><Settings2 size={18} /></button>
        </div>
      </header>

      <aside className="sidebar">
        <nav>
          {NAV.map(({ id, label, icon: Icon }, index) => (
            <button key={id} className={store.view === id ? "active" : ""} onClick={() => store.setView(id)}>
              <span className="nav-index">0{index + 1}</span><Icon size={19} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="generate-button" onClick={() => store.setSettingsOpen(true)}><Dices size={18} /><span>Generate squads</span><ChevronRight size={16} /></button>
          <div className="save-state"><ShieldCheck size={16} /><span>LOCAL SAVE<small>Browser storage</small></span></div>
        </div>
      </aside>

      <section className="workspace">
        {match.error && <div className="error-banner"><span>{match.error}</span><button onClick={() => window.location.reload()}><X size={16} /></button></div>}
        {store.view === "squad" && <SquadView />}
        {store.view === "tactics" && <TacticsView onApply={() => match.applyTactics(store.homeTactics)} />}
        {store.view === "match" && <MatchView match={match} />}
        {store.view === "analysis" && <AnalysisView snapshot={snapshot} />}
      </section>

      {store.settingsOpen && <GenerationPanel />}
    </main>
  );
}
