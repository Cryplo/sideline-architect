"use client";

import { Dices, RotateCcw, X } from "lucide-react";
import { useGameStore } from "@/store/game-store";

export function GenerationPanel() {
  const { settings, updateSettings, regenerate, loadDataset, setSettingsOpen } = useGameStore();
  const datasets = readDatasets();
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.currentTarget === event.target && setSettingsOpen(false)}>
      <section className="generation-panel" role="dialog" aria-modal="true" aria-labelledby="generation-title">
        <header>
          <div><span className="eyebrow">NEW MATCH DATASET</span><h2 id="generation-title">Squad generator</h2><p>Define the talent pool, then generate two complete 26-player squads.</p></div>
          <button className="icon-button" onClick={() => setSettingsOpen(false)} title="Close"><X size={19} /></button>
        </header>
        <div className="generator-grid">
          <label className="field wide"><span>Random seed</span><div className="seed-input"><input value={settings.seed} onChange={(event) => updateSettings({ seed: event.target.value })} /><button title="Create a random seed" onClick={() => updateSettings({ seed: Math.random().toString(36).slice(2, 10) })}><RotateCcw size={16} /></button></div></label>
          <label className="field"><span>Home club</span><input value={settings.homeName} onChange={(event) => updateSettings({ homeName: event.target.value })} /></label>
          <label className="field"><span>Away club</span><input value={settings.awayName} onChange={(event) => updateSettings({ awayName: event.target.value })} /></label>
          <RangeField label="Home quality" value={settings.homeQuality} onChange={(value) => updateSettings({ homeQuality: value })} />
          <RangeField label="Away quality" value={settings.awayQuality} onChange={(value) => updateSettings({ awayQuality: value })} />
          <RangeField label="Ability spread" value={settings.abilitySpread} onChange={(value) => updateSettings({ abilitySpread: value })} />
          <RangeField label="Specialists" value={settings.specialistRate} onChange={(value) => updateSettings({ specialistRate: value })} />
          <label className="field"><span>Age profile</span><select value={settings.ageProfile} onChange={(event) => updateSettings({ ageProfile: event.target.value as typeof settings.ageProfile })}><option value="developing">Developing</option><option value="balanced">Balanced</option><option value="experienced">Experienced</option></select></label>
          <label className="field"><span>Opponent identity</span><select value={settings.identity} onChange={(event) => updateSettings({ identity: event.target.value as typeof settings.identity })}><option value="balanced">Balanced</option><option value="possession">Possession</option><option value="pressing">High press</option><option value="counter">Counterattack</option><option value="direct">Direct play</option></select></label>
          <label className="field wide"><span>Player profile bias</span><div className="bias-labels"><small>TECHNICAL</small><strong>{settings.physicalTechnicalBias > 0 ? `+${settings.physicalTechnicalBias} PHY` : settings.physicalTechnicalBias < 0 ? `${Math.abs(settings.physicalTechnicalBias)} TEC` : "BALANCED"}</strong><small>PHYSICAL</small></div><input type="range" min="-50" max="50" value={settings.physicalTechnicalBias} onChange={(event) => updateSettings({ physicalTechnicalBias: Number(event.target.value) })} /></label>
        </div>
        {datasets.length > 0 && <div className="saved-datasets"><span className="panel-kicker">SAVED DATASETS</span>{datasets.map((dataset) => <button key={dataset.key} onClick={() => loadDataset(dataset.data)}><span><strong>{dataset.data.home.name} / {dataset.data.away.name}</strong><small>Seed {dataset.data.settings.seed} · {new Date(dataset.savedAt).toLocaleDateString()}</small></span><b>LOAD</b></button>)}</div>}
        <footer><p>Generation is deterministic. Use the current seed to reproduce a squad, or create a new seed for different players.</p><div className="generation-actions"><button className="secondary-button" onClick={() => regenerate()}>Use this seed</button><button className="primary-button" onClick={() => regenerate(Math.random().toString(36).slice(2, 10))}><Dices size={18} /> New random squads</button></div></footer>
      </section>
    </div>
  );
}

function readDatasets() {
  if (typeof window === "undefined") return [];
  return Object.keys(localStorage).filter((key) => key.startsWith("touchline-squad-")).flatMap((key) => {
    try { const parsed = JSON.parse(localStorage.getItem(key) ?? ""); return [{ key, data: parsed, savedAt: parsed.savedAt as string }]; } catch { return []; }
  });
}

function RangeField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <label className="field range-field"><span>{label}<strong>{value}</strong></span><input type="range" min="35" max="90" value={value} onChange={(event) => onChange(Number(event.target.value))} /></label>;
}
