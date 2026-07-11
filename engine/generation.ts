import { FORMATIONS, DEFAULT_INSTRUCTION, createDefaultTactics } from "./formations";
import { ROLES, rolesForPosition } from "./roles";
import { clamp, SeededRandom } from "./rng";
import type { Attributes, GenerationSettings, Player, Position, Squad, TeamTactics } from "./types";

export const NAME_POOLS = {
  Portugal: { first: ["Afonso", "Andre", "Diogo", "Goncalo", "Joao", "Nuno", "Rafael", "Tiago", "Tomas", "Vasco"], last: ["Almeida", "Carvalho", "Costa", "Fernandes", "Ferreira", "Gomes", "Lopes", "Pereira", "Ribeiro", "Silva"] },
  Spain: { first: ["Adrian", "Alejandro", "Carlos", "Dani", "Hugo", "Iker", "Javier", "Marcos", "Pablo", "Sergio"], last: ["Alonso", "Garcia", "Gimenez", "Lopez", "Martinez", "Moreno", "Navarro", "Ramos", "Romero", "Torres"] },
  Brazil: { first: ["Andre", "Bruno", "Caio", "Danilo", "Gabriel", "Joao", "Lucas", "Matheus", "Rafael", "Vinicius"], last: ["Alves", "Barbosa", "Costa", "Lima", "Martins", "Oliveira", "Pereira", "Rocha", "Santos", "Souza"] },
  France: { first: ["Antoine", "Baptiste", "Clement", "Enzo", "Hugo", "Jules", "Kylian", "Lucas", "Mathis", "Theo"], last: ["Bernard", "Diallo", "Dubois", "Fofana", "Lefevre", "Leroy", "Martin", "Moreau", "Petit", "Traore"] },
  Germany: { first: ["Anton", "Felix", "Florian", "Jonas", "Julian", "Leon", "Lukas", "Maximilian", "Niklas", "Timo"], last: ["Bauer", "Becker", "Fischer", "Hoffmann", "Keller", "Koch", "Kruger", "Schmidt", "Schneider", "Wagner"] },
  Italy: { first: ["Alessandro", "Davide", "Federico", "Giacomo", "Lorenzo", "Luca", "Marco", "Matteo", "Nicolo", "Simone"], last: ["Bianchi", "Colombo", "Conti", "De Luca", "Ferrari", "Gallo", "Moretti", "Ricci", "Romano", "Rossi"] },
  Netherlands: { first: ["Bram", "Daan", "Jasper", "Jeroen", "Luuk", "Mats", "Niels", "Sem", "Thijs", "Wout"], last: ["Bakker", "De Boer", "De Jong", "De Vries", "Jansen", "Meijer", "Mulder", "Smit", "Van Dijk", "Visser"] },
  England: { first: ["Ben", "Callum", "Charlie", "Elliot", "Harry", "Jack", "James", "Lewis", "Oliver", "Ryan"], last: ["Bennett", "Brown", "Clarke", "Davies", "Harris", "Johnson", "Robinson", "Taylor", "Walker", "Wilson"] },
  Argentina: { first: ["Agustin", "Facundo", "Franco", "Joaquin", "Lautaro", "Luciano", "Mateo", "Nicolas", "Santiago", "Tomas"], last: ["Acosta", "Benitez", "Fernandez", "Gonzalez", "Lopez", "Martinez", "Medina", "Romero", "Sosa", "Vega"] },
  Denmark: { first: ["Anders", "Christian", "Emil", "Frederik", "Jonas", "Kasper", "Mads", "Magnus", "Mikkel", "Rasmus"], last: ["Andersen", "Christensen", "Hansen", "Jensen", "Johansen", "Larsen", "Madsen", "Nielsen", "Olsen", "Sorensen"] },
  Japan: { first: ["Daichi", "Haruto", "Hiroki", "Kaito", "Keita", "Ren", "Riku", "Shota", "Takumi", "Yuto"], last: ["Endo", "Hayashi", "Ito", "Kobayashi", "Nakamura", "Saito", "Sato", "Suzuki", "Tanaka", "Yamamoto"] },
  Nigeria: { first: ["Chidi", "Daniel", "David", "Emeka", "Ibrahim", "Kelechi", "Moses", "Samuel", "Tobi", "Victor"], last: ["Adebayo", "Balogun", "Eze", "Ibrahim", "Musa", "Nwosu", "Obi", "Okafor", "Okeke", "Uche"] },
  Belgium: { first: ["Arthur", "Charles", "Eliot", "Jarne", "Julien", "Loic", "Mathias", "Noah", "Ruben", "Thomas"], last: ["Claes", "De Smet", "Dubois", "Janssens", "Lambert", "Maes", "Peeters", "Simon", "Vermeulen", "Willems"] },
  Croatia: { first: ["Ante", "Bruno", "Dario", "Ivan", "Josip", "Luka", "Marin", "Marko", "Mateo", "Nikola"], last: ["Babic", "Horvat", "Kovacic", "Kovacevic", "Maric", "Novak", "Peric", "Petrovic", "Simic", "Vukovic"] },
  Serbia: { first: ["Aleksa", "Dusan", "Filip", "Lazar", "Luka", "Marko", "Mihajlo", "Nemanja", "Nikola", "Stefan"], last: ["Djuric", "Ilic", "Jovanovic", "Markovic", "Nikolic", "Pavlovic", "Petrovic", "Stankovic", "Stevanovic", "Vasic"] },
  Norway: { first: ["Andreas", "Emil", "Erik", "Fredrik", "Henrik", "Kristian", "Magnus", "Martin", "Mats", "Sander"], last: ["Andersen", "Berg", "Hansen", "Haugen", "Johansen", "Larsen", "Nilsen", "Olsen", "Solberg", "Strand"] },
  Sweden: { first: ["Alexander", "Albin", "Emil", "Hugo", "Isak", "Jesper", "Linus", "Ludvig", "Oscar", "Viktor"], last: ["Andersson", "Berg", "Eriksson", "Gustafsson", "Johansson", "Karlsson", "Larsson", "Lindberg", "Nilsson", "Olsson"] },
  USA: { first: ["Aiden", "Caleb", "Cameron", "Ethan", "Jackson", "Jordan", "Landon", "Logan", "Mason", "Tyler"], last: ["Adams", "Brooks", "Carter", "Cooper", "Davis", "Miller", "Moore", "Reed", "Robinson", "Turner"] },
  Mexico: { first: ["Carlos", "Diego", "Emiliano", "Hector", "Jorge", "Jose", "Luis", "Miguel", "Raul", "Santiago"], last: ["Aguilar", "Castillo", "Flores", "Garcia", "Hernandez", "Jimenez", "Martinez", "Ramirez", "Reyes", "Sanchez"] },
  Colombia: { first: ["Andres", "Camilo", "Daniel", "David", "Jhon", "Juan", "Kevin", "Luis", "Miguel", "Sebastian"], last: ["Cardenas", "Castro", "Diaz", "Gomez", "Gutierrez", "Moreno", "Mosquera", "Rojas", "Valencia", "Zapata"] },
  Uruguay: { first: ["Agustin", "Bruno", "Diego", "Facundo", "Federico", "Franco", "Joaquin", "Manuel", "Martin", "Rodrigo"], last: ["Cabrera", "Fernandez", "Garcia", "Gimenez", "Gonzalez", "Mendez", "Olivera", "Pereira", "Rodriguez", "Suarez"] },
  Ghana: { first: ["Abdul", "Daniel", "Emmanuel", "Ernest", "Ibrahim", "Joseph", "Kofi", "Kwame", "Michael", "Samuel"], last: ["Adjei", "Asante", "Boateng", "Frimpong", "Mensah", "Nyarko", "Ofori", "Owusu", "Tetteh", "Yeboah"] },
  Senegal: { first: ["Abdou", "Amadou", "Cheikh", "Habib", "Ibrahima", "Ismaila", "Mamadou", "Moussa", "Ousmane", "Pape"], last: ["Ba", "Cisse", "Diagne", "Diallo", "Diop", "Fall", "Gueye", "Ndiaye", "Sarr", "Sow"] },
  "South Korea": { first: ["Dong-Hyun", "Hyun-Woo", "Jae-Sung", "Ji-Hoon", "Jun-Ho", "Min-Jae", "Sang-Ho", "Seung-Min", "Tae-Hyun", "Woo-Young"], last: ["Choi", "Han", "Hwang", "Jang", "Jeong", "Kang", "Kim", "Lee", "Park", "Yoon"] },
} as const;

type Nationality = keyof typeof NAME_POOLS;
const NATIONALITIES = Object.keys(NAME_POOLS) as Nationality[];

const ROSTER: Position[] = ["GK", "GK", "GK", "CB", "CB", "CB", "CB", "FB", "FB", "FB", "FB", "DM", "DM", "CM", "CM", "CM", "CM", "AM", "AM", "W", "W", "W", "W", "ST", "ST", "ST"];

const POSITION_BONUSES: Record<Position, Partial<Record<keyof Attributes, number>>> = {
  GK: { shotStopping: 18, handling: 17, sweeping: 13, positioning: 8, concentration: 7, jumping: 5 },
  CB: { marking: 13, tackling: 12, positioning: 13, heading: 11, strength: 9, concentration: 7 },
  FB: { pace: 10, stamina: 12, tackling: 8, crossing: 8, workRate: 9, acceleration: 8 },
  DM: { positioning: 12, decisions: 9, tackling: 10, passing: 8, concentration: 9, teamwork: 8 },
  CM: { passing: 11, firstTouch: 9, decisions: 10, stamina: 9, teamwork: 8, vision: 7 },
  AM: { vision: 12, technique: 11, passing: 10, flair: 10, firstTouch: 9, offBall: 8 },
  W: { pace: 12, acceleration: 12, dribbling: 13, crossing: 10, agility: 8, offBall: 7 },
  ST: { finishing: 14, offBall: 12, composure: 10, acceleration: 8, heading: 7, strength: 6 },
};

const OUTFIELD_KEYS: (keyof Attributes)[] = [
  "firstTouch", "passing", "longPassing", "crossing", "dribbling", "finishing", "heading", "tackling", "marking", "technique", "decisions", "anticipation", "composure", "vision", "concentration", "offBall", "positioning", "teamwork", "workRate", "aggression", "flair", "acceleration", "pace", "agility", "strength", "stamina", "jumping",
];

function ageFromProfile(rng: SeededRandom, profile: GenerationSettings["ageProfile"]): number {
  const mean = profile === "developing" ? 22.5 : profile === "experienced" ? 29 : 25.5;
  return Math.round(clamp(rng.normal(mean, 4.2), 17, 36));
}

function makeAttributes(rng: SeededRandom, position: Position, quality: number, bias: number, spread: number): Attributes {
  const core = clamp(rng.normal(quality, 5 + spread * 0.08), 30, 94);
  const technicalBias = -bias * 0.12;
  const physicalBias = bias * 0.12;
  const values = {} as Attributes;
  const technical = new Set<keyof Attributes>(["firstTouch", "passing", "longPassing", "crossing", "dribbling", "finishing", "heading", "tackling", "marking", "technique"]);
  const physical = new Set<keyof Attributes>(["acceleration", "pace", "agility", "strength", "stamina", "jumping"]);
  const allKeys: (keyof Attributes)[] = [...OUTFIELD_KEYS, "shotStopping", "handling", "sweeping"];

  for (const key of allKeys) {
    const familyBias = technical.has(key) ? technicalBias : physical.has(key) ? physicalBias : 0;
    const bonus = POSITION_BONUSES[position][key] ?? (position === "GK" && OUTFIELD_KEYS.includes(key) ? -14 : 0);
    values[key] = Math.round(clamp(rng.normal(core + familyBias + bonus, 7), 18, 98));
  }

  // Correlate closely related traits enough to create readable archetypes.
  values.acceleration = Math.round((values.acceleration * 2 + values.pace) / 3);
  values.pace = Math.round((values.pace * 2 + values.acceleration) / 3);
  values.composure = Math.round((values.composure * 2 + values.decisions) / 3);
  values.technique = Math.round((values.technique * 2 + values.firstTouch) / 3);
  return values;
}

function weightedRating(attributes: Attributes, weights: Partial<Record<keyof Attributes, number>>): number {
  let total = 0;
  let count = 0;
  for (const [key, weight] of Object.entries(weights) as [keyof Attributes, number][]) {
    total += attributes[key] * weight;
    count += weight;
  }
  return count ? Math.round(total / count) : 50;
}

function makePlayer(rng: SeededRandom, position: Position, index: number, settings: GenerationSettings, quality: number, teamId: string): Player {
  const attributes = makeAttributes(rng, position, quality, settings.physicalTechnicalBias, settings.abilitySpread);
  const roleSuitability = Object.fromEntries(ROLES.map((role) => [role.id, weightedRating(attributes, role.attributeWeights)]));
  const positionalRoles = rolesForPosition(position);
  const overall = positionalRoles.length ? Math.max(...positionalRoles.map((role) => roleSuitability[role.id])) : 50;
  const secondaryPool: Record<Position, Position[]> = {
    GK: [], CB: ["FB", "DM"], FB: ["W", "CB"], DM: ["CM", "CB"], CM: ["DM", "AM"], AM: ["CM", "W", "ST"], W: ["AM", "ST", "FB"], ST: ["AM", "W"],
  };
  const age = ageFromProfile(rng, settings.ageProfile);
  const nationality = rng.pick(NATIONALITIES);
  const names = NAME_POOLS[nationality];
  return {
    id: `${teamId}-${index}-${Math.floor(rng.next() * 1e8).toString(36)}`,
    firstName: rng.pick([...names.first]),
    lastName: rng.pick([...names.last]),
    number: index + 1,
    age,
    nationality,
    height: Math.round(clamp(rng.normal(position === "GK" || position === "CB" ? 189 : position === "ST" ? 183 : 178, 6), 164, 202)),
    preferredFoot: rng.next() < 0.23 ? "L" : "R",
    weakFoot: rng.int(35, 82),
    primaryPosition: position,
    secondaryPositions: secondaryPool[position].filter(() => rng.next() < (100 - settings.specialistRate) / 105).slice(0, 2),
    attributes,
    overall,
    potential: Math.round(clamp(overall + rng.normal(26 - age, 5), overall, 98)),
    roleSuitability,
    condition: 100,
    morale: rng.int(68, 88),
  };
}

function selectStartingIds(players: Player[], formation: TeamTactics["formation"]): string[] {
  const remaining = [...players];
  return FORMATIONS[formation].map((slot) => {
    const candidates = remaining
      .map((player) => ({ player, fit: player.primaryPosition === slot.position ? 20 : player.secondaryPositions.includes(slot.position) ? 8 : -12, rating: player.overall }))
      .sort((a, b) => b.fit + b.rating - (a.fit + a.rating));
    const selected = candidates[0].player;
    remaining.splice(remaining.findIndex((player) => player.id === selected.id), 1);
    return selected.id;
  });
}

function assignSquadNumbers(players: Player[]) {
  const goalkeepers = players.filter((player) => player.primaryPosition === "GK").sort((a, b) => b.overall - a.overall);
  const goalkeeperNumbers = [1, 12, 23];
  goalkeepers.forEach((player, index) => { player.number = goalkeeperNumbers[index]; });
  const positionalNumbers: Record<Exclude<Position, "GK">, number[]> = {
    ST: [9, 18, 19],
    W: [7, 11, 17, 20],
    AM: [10, 21],
    CM: [8, 14, 16, 22],
    DM: [6, 15],
    FB: [2, 3, 13, 24],
    CB: [4, 5, 25, 26],
  };
  for (const [position, numbers] of Object.entries(positionalNumbers) as [Exclude<Position, "GK">, number[]][]) {
    players.filter((player) => player.primaryPosition === position)
      .sort((a, b) => b.overall - a.overall)
      .forEach((player, index) => { player.number = numbers[index]; });
  }
}

export function assignDefaultRoles(squad: Squad, tactics: TeamTactics): TeamTactics {
  const assignments = { ...tactics.assignments };
  FORMATIONS[tactics.formation].forEach((slot, index) => {
    const playerId = squad.startingIds[index];
    const player = squad.players.find((candidate) => candidate.id === playerId);
    const role = rolesForPosition(slot.position).sort((a, b) => (player?.roleSuitability[b.id] ?? 0) - (player?.roleSuitability[a.id] ?? 0))[0];
    assignments[slot.key] = {
      playerId,
      roleId: role?.id ?? "box-to-box",
      duty: role?.preferredDuty ?? "support",
      instruction: { ...DEFAULT_INSTRUCTION },
    };
  });
  return { ...tactics, assignments };
}

function generateSquad(rng: SeededRandom, name: string, shortName: string, quality: number, settings: GenerationSettings, color: string, accent: string): { squad: Squad; tactics: TeamTactics } {
  const id = shortName.toLowerCase();
  const players = ROSTER.map((position, index) => makePlayer(rng, position, index, settings, quality + rng.normal(0, settings.abilitySpread * 0.04), id));
  assignSquadNumbers(players);
  const tactics = createDefaultTactics();
  const startingIds = selectStartingIds(players, tactics.formation);
  const squad: Squad = { id, name, shortName, color, accent, players, startingIds, benchIds: players.filter((player) => !startingIds.includes(player.id)).slice(0, 9).map((player) => player.id) };
  return { squad, tactics: assignDefaultRoles(squad, tactics) };
}

export function generateMatch(settings: GenerationSettings) {
  const rng = new SeededRandom(settings.seed);
  const home = generateSquad(rng, settings.homeName, initials(settings.homeName), settings.homeQuality, settings, "#f3f0e6", "#d94b3d");
  const away = generateSquad(rng, settings.awayName, initials(settings.awayName), settings.awayQuality, settings, "#24282a", "#f0b73e");
  return { home: home.squad, away: away.squad, homeTactics: home.tactics, awayTactics: identityTactics(away.tactics, settings.identity) };
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  return (words.length > 1 ? words.map((word) => word[0]).join("") : name.slice(0, 3)).toUpperCase().slice(0, 3);
}

function identityTactics(tactics: TeamTactics, identity: GenerationSettings["identity"]): TeamTactics {
  if (identity === "possession") return { ...tactics, tempo: 45, directness: 28, pressing: 62, buildUp: "short" };
  if (identity === "pressing") return { ...tactics, pressing: 80, engagementLine: 75, defensiveLine: 68, tempo: 68 };
  if (identity === "counter") return { ...tactics, defensiveLine: 38, engagementLine: 42, directness: 66, counter: true };
  if (identity === "direct") return { ...tactics, directness: 80, tempo: 72, buildUp: "direct", pressing: 46 };
  return tactics;
}

export const DEFAULT_GENERATION_SETTINGS: GenerationSettings = {
  seed: "sideline-architect-2026",
  homeName: "Northstar Athletic",
  awayName: "Caldera United",
  homeQuality: 70,
  awayQuality: 70,
  abilitySpread: 55,
  ageProfile: "balanced",
  identity: "balanced",
  specialistRate: 55,
  physicalTechnicalBias: 0,
};
