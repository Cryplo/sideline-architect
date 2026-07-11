import { create } from "zustand";
import { assignDefaultRoles, DEFAULT_GENERATION_SETTINGS, generateMatch } from "@/engine/generation";
import { FORMATIONS } from "@/engine/formations";
import type { Duty, FormationId, GenerationSettings, PlayerInstruction, Squad, TeamTactics } from "@/engine/types";

export type GameView = "squad" | "tactics" | "match" | "analysis";

interface GameState {
  view: GameView;
  settingsOpen: boolean;
  settings: GenerationSettings;
  home: Squad;
  away: Squad;
  homeTactics: TeamTactics;
  awayTactics: TeamTactics;
  matchSetup: {
    home: Squad;
    away: Squad;
    homeTactics: TeamTactics;
    awayTactics: TeamTactics;
    seed: string;
  };
  selectedPlayerId?: string;
  selectedSlot: number;
  matchVersion: number;
  setView: (view: GameView) => void;
  setSettingsOpen: (open: boolean) => void;
  updateSettings: (patch: Partial<GenerationSettings>) => void;
  regenerate: (seed?: string) => void;
  loadDataset: (dataset: { settings: GenerationSettings; home: Squad; away: Squad; homeTactics: TeamTactics; awayTactics: TeamTactics }) => void;
  selectPlayer: (id?: string) => void;
  selectSlot: (index: number) => void;
  setStarter: (playerId: string, slot: number) => void;
  updateTactics: (patch: Partial<TeamTactics>) => void;
  setFormation: (formation: FormationId) => void;
  updateAssignment: (slotKey: string, patch: { roleId?: string; duty?: Duty; instruction?: Partial<PlayerInstruction> }) => void;
  newMatch: () => void;
}

const initial = generateMatch(DEFAULT_GENERATION_SETTINGS);
const initialSetup = { ...initial, seed: DEFAULT_GENERATION_SETTINGS.seed };

export const useGameStore = create<GameState>((set, get) => ({
  view: "squad",
  settingsOpen: false,
  settings: DEFAULT_GENERATION_SETTINGS,
  ...initial,
  matchSetup: initialSetup,
  selectedPlayerId: initial.home.startingIds[0],
  selectedSlot: 0,
  matchVersion: 0,
  setView: (view) => set({ view }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  updateSettings: (patch) => set((state) => ({ settings: { ...state.settings, ...patch } })),
  regenerate: (seed) => {
    const settings = seed ? { ...get().settings, seed } : get().settings;
    const generated = generateMatch(settings);
    set({ settings, ...generated, matchSetup: { ...generated, seed: settings.seed }, selectedPlayerId: generated.home.startingIds[0], selectedSlot: 0, settingsOpen: false, matchVersion: get().matchVersion + 1, view: "squad" });
  },
  loadDataset: (dataset) => set((state) => ({
    ...dataset,
    matchSetup: { home: dataset.home, away: dataset.away, homeTactics: dataset.homeTactics, awayTactics: dataset.awayTactics, seed: dataset.settings.seed },
    selectedPlayerId: dataset.home.startingIds[0],
    selectedSlot: 0,
    settingsOpen: false,
    matchVersion: state.matchVersion + 1,
    view: "squad",
  })),
  selectPlayer: (selectedPlayerId) => set({ selectedPlayerId }),
  selectSlot: (selectedSlot) => set({ selectedSlot, selectedPlayerId: get().home.startingIds[selectedSlot] }),
  setStarter: (playerId, slot) => set((state) => {
    const startingIds = [...state.home.startingIds];
    const existing = startingIds.indexOf(playerId);
    if (existing >= 0) [startingIds[slot], startingIds[existing]] = [startingIds[existing], startingIds[slot]];
    else startingIds[slot] = playerId;
    const home = { ...state.home, startingIds, benchIds: state.home.players.filter((player) => !startingIds.includes(player.id)).slice(0, 9).map((player) => player.id) };
    const assignments = { ...state.homeTactics.assignments };
    FORMATIONS[state.homeTactics.formation].forEach((formationSlot, index) => {
      const current = assignments[formationSlot.key];
      if (current) assignments[formationSlot.key] = { ...current, playerId: startingIds[index] };
    });
    const homeTactics = { ...state.homeTactics, assignments };
    return { home, homeTactics, matchSetup: { ...state.matchSetup, home, homeTactics }, selectedPlayerId: playerId, selectedSlot: slot, matchVersion: state.matchVersion + 1 };
  }),
  updateTactics: (patch) => set((state) => ({ homeTactics: { ...state.homeTactics, ...patch } })),
  setFormation: (formation) => set((state) => {
    const tactics = assignDefaultRoles(state.home, { ...state.homeTactics, formation, assignments: {} });
    return { homeTactics: tactics, matchSetup: { ...state.matchSetup, homeTactics: tactics }, matchVersion: state.matchVersion + 1 };
  }),
  updateAssignment: (slotKey, patch) => set((state) => {
    const current = state.homeTactics.assignments[slotKey];
    if (!current) return state;
    const assignment = {
      ...current,
      ...patch,
      instruction: { ...current.instruction, ...(patch.instruction ?? {}) },
    };
    return { homeTactics: { ...state.homeTactics, assignments: { ...state.homeTactics.assignments, [slotKey]: assignment } } };
  }),
  newMatch: () => set((state) => ({ matchSetup: { home: state.home, away: state.away, homeTactics: state.homeTactics, awayTactics: state.awayTactics, seed: state.settings.seed }, matchVersion: state.matchVersion + 1, view: "match" })),
}));
