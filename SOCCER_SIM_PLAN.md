# Tactics-First Soccer Manager Simulation

Status: Draft implementation plan
Approach: Hybrid tactical simulation with continuous top-down visualization
Initial platform: Desktop web browser

## 1. Product Goal

Build a top-down soccer management game in which the player controls one 26-player squad, configures detailed team tactics and individual instructions, and watches those decisions affect an 11 versus 11 match against an AI manager.

The main promise is not photorealistic soccer. It is tactical cause and effect. A user should be able to recognize their formation, pressing system, buildup shape, player roles, and in-match adjustments from the movement of the circles without needing the statistics panel to explain what happened.

The first release is a match simulator and tactics sandbox. It is not yet a career, transfer, finance, or training game.

## 2. Design Principles

1. **Tactics must be visible.** Width, defensive line, pressing triggers, overloads, role behavior, and transition instructions must visibly change player positioning.
2. **Roles describe behavior, not labels.** A role is a bundle of priorities, preferred zones, risk tolerance, and actions. It is not a fixed position name.
3. **Players make local decisions.** They act from perceived pressure, space, teammates, instructions, attributes, fatigue, and match context. They do not follow a fixed animation script.
4. **Results must be explainable.** Debug overlays, event reasons, heatmaps, and post-match analysis must make it possible to understand why the engine behaved as it did.
5. **The simulation must be deterministic.** The same seed, squads, tactics, and inputs must produce the same match. This is essential for tests and balancing.
6. **Complexity should emerge from simple systems.** Avoid hundreds of special-case rules. Prefer reusable scoring functions for space, danger, pressure, support, and tactical responsibility.
7. **The AI follows the same rules.** It receives no hidden speed, accuracy, or information advantages.

### 2.1 Agreed premises

- The game is single-player and desktop-first.
- The presentation is top-down, using circles and a clearly readable soccer field.
- The user controls one team and the AI manager controls the opponent.
- Each team has a persistent 26-player generated squad for the match session.
- Player generation is configurable and uses fictional names and attributes.
- Players can perform multiple behavioral roles rather than belonging to one simple position.
- Tactical customization is the central feature, not a secondary layer over an action game.
- The first version is built around one-off matches rather than a full career simulation.
- Believability comes from tactical decisions, movement, and tradeoffs rather than detailed physical simulation.

### 2.2 Approaches considered

**Approach A, simple continuous movement:** Give all 22 players a small collection of steering rules and basic ball actions. This produces a moving prototype quickly, but its tactics are likely to remain cosmetic and its players are likely to swarm the ball. Rejected as the product architecture.

**Approach B, hybrid tactical engine:** Let players repeatedly select intentions from tactical context, role, attributes, perceived space, and match state, then continuously execute those intentions on the pitch. Selected because the visible match is produced by tactical decisions while remaining practical to run and test in a browser.

**Approach C, pre-resolved event simulation:** Resolve possessions, chances, and goals abstractly, then animate players to illustrate the result. This is easier to balance statistically but weakens the connection between what the user sees and what actually determined the outcome. Rejected for the main match engine, though abstract batch analysis can still support balancing.

## 3. First Release Scope

### Included

- Random generation of two 26-player squads
- User-configurable generation settings and repeatable random seeds
- Squad, lineup, bench, formation, role, and duty selection
- 11 versus 11 top-down matches
- AI-managed opposition
- Team tactics for all four phases of play
- Detailed individual player instructions
- Pause, resume, and multiple match speeds
- Substitutions and in-match tactical changes
- Fatigue, confidence, discipline, and basic injuries within a match
- Match events, statistics, heatmaps, passing networks, and tactical feedback
- Save and load for generated squads, tactic presets, and match replays

### Explicitly deferred

- Real players, clubs, leagues, and licensed data
- Career mode, schedules, tables, cups, transfers, contracts, and finances
- Long-term training, development, scouting, and staff
- Online multiplayer
- Mobile-first controls
- 3D presentation
- Voice or natural-language tactical instructions
- Detailed referee personalities, weather, and pitch degradation

These deferred systems can be added later without replacing the match engine.

## 4. Core Player Experience

1. Create a match and choose squad-generation settings.
2. Inspect the generated 26-player squad, strengths, weaknesses, preferred foot, attributes, role suitability, and condition.
3. Select a starting eleven, substitutes, base formation, and set-piece takers.
4. Configure the team's behavior in possession, out of possession, attacking transition, and defensive transition.
5. Assign each starter a role, duty, and optional individual overrides.
6. Review the expected attacking and defensive shapes before kickoff.
7. Watch the match, inspect players, pause, adjust tactics, and make substitutions.
8. Review the result through events, statistics, heatmaps, passing networks, and a timeline of tactical changes.
9. Save the tactic, regenerate squads, or replay the same matchup with a different plan.

## 5. Primary Interface

```text
+--------------------------------------------------------------------------------+
|  Home  1 - 0  Away       54:21      Pause   1x  2x  4x      Changes pending   |
+------------------------------------------------------+-------------------------+
|                                                      | TACTICS                 |
|                                                      | Shape: 4-3-3 DM         |
|                 TOP-DOWN PITCH                       | Mentality: Positive     |
|                                                      |                         |
|       circles, ball, movement and pressure           | In Possession           |
|                                                      | Width       [------o--] |
|                                                      | Tempo       [----o----] |
|                                                      | Passing     [---o-----] |
|                                                      |                         |
+------------------------------------------------------+-------------------------+
| Events / Stats / Shape / Heatmaps / Passing Network  | Selected player details |
+--------------------------------------------------------------------------------+
```

The pitch remains the dominant surface. Tactical controls sit beside it so the user can pause, change an instruction, and immediately watch the effect. Squad selection and the full tactics editor use separate views because they need more space than an in-match sidebar.

### Required views

- Match setup and generation settings
- Squad list and player profile
- Formation and lineup editor
- Full tactics editor
- Live match center
- Substitution dialog
- Half-time summary
- Post-match analysis
- Saved tactics and replay browser
- Simulation debug laboratory, available only in development builds

## 6. Squad and Player Generation

### 6.1 Generation settings

The user can control:

- Random seed
- Squad quality: amateur through elite, or a numeric range
- Competitive balance between the two teams
- Age profile: developing, balanced, experienced, or custom distribution
- Ability spread: uniform, star-heavy, deep squad, or custom
- Potential spread and age-to-potential relationship
- Physical versus technical bias
- Tactical intelligence level
- Aggression and work-rate profile
- Specialist versus versatile-player frequency
- Preferred-foot distribution
- Weak-foot quality distribution
- Height and body-type distribution
- Goalkeeper quality and style
- Role scarcity, allowing rare playmakers, elite finishers, or target forwards
- Tactical identity bias, such as possession, direct play, pressing, low block, or balanced
- Name and nationality pools, using fictional data

Settings should expose useful presets while allowing an advanced custom mode. Every generated squad must pass roster validation and contain at least one legal starting eleven.

### 6.2 Recommended 26-player roster shape

- 3 goalkeepers
- 8 primarily defensive players
- 8 primarily midfield or wide players
- 7 primarily attacking players

This is a generation guideline, not a hard position system. Versatile players can satisfy more than one roster need. Validation should test coverage by playable zones and role suitability rather than counting position labels.

### 6.3 Player attributes

Use a 1 to 100 internal scale. The UI may group or partially hide exact values later, but development should begin with visible exact values.

Technical attributes:

- First touch, short passing, long passing, crossing, dribbling
- Finishing, long shots, heading, tackling, marking, technique

Mental attributes:

- Decisions, anticipation, composure, vision, concentration
- Off-ball movement, defensive positioning, teamwork, work rate
- Bravery, aggression, flair, leadership

Physical attributes:

- Acceleration, pace, agility, balance, strength
- Stamina, jumping reach, natural fitness

Goalkeeper attributes:

- Shot stopping, handling, aerial command, one-on-ones
- Sweeping, throwing, kicking, positioning, communication

Biographical and state data:

- Name, age, height, preferred foot, weak foot, personality tendencies
- Current condition, fatigue, confidence, morale, discipline risk
- Familiarity with zones, roles, duties, and tactical systems

Attributes must be correlated. Elite vision should more commonly appear with passing and decisions, while height should influence jumping reach but not completely determine it. Generation should create recognizable archetypes rather than random bags of unrelated numbers.

### 6.4 Ability and potential

Overall ability must not directly drive match calculations. It is a generation and UI summary derived from weighted attributes. Match behavior uses the underlying attributes.

Potential is deferred for the match-only release but should exist in the schema so generated squads can later enter career mode.

## 7. Roles, Duties, and Instructions

### 7.1 Role model

A player assignment consists of:

```text
starting zone + role + duty + individual overrides
```

- **Starting zone** defines the player's reference location in the base formation.
- **Role** defines preferred spaces, decision priorities, and common actions.
- **Duty** shifts risk and vertical intent: defend, support, or attack.
- **Individual overrides** alter selected behaviors without creating a new role.

Role suitability is calculated from attribute weights, preferred zones, footedness, and tactical familiarity. It is guidance, not a restriction. Users may play anyone in any role and accept the consequences.

### 7.2 Initial role catalog

Goalkeeper roles:

- Shot Stopper
- Sweeper Keeper
- Distributor Keeper

Central defender roles:

- No-Nonsense Defender
- Stopper
- Cover Defender
- Ball-Playing Defender
- Wide Center Back

Wide defender roles:

- Defensive Fullback
- Supporting Fullback
- Overlapping Wingback
- Inverted Fullback
- Inverted Wingback

Defensive and central midfield roles:

- Anchor
- Ball Winner
- Half Back
- Deep-Lying Playmaker
- Regista
- Central Midfielder
- Box-to-Box Midfielder
- Carrilero
- Mezzala
- Advanced Playmaker

Wide and attacking midfield roles:

- Winger
- Inverted Winger
- Inside Forward
- Wide Playmaker
- Attacking Midfielder
- Shadow Striker

Forward roles:

- Poacher
- Advanced Forward
- Target Forward
- Pressing Forward
- Deep-Lying Forward
- False Nine
- Complete Forward

Do not implement every role at once. Build the role framework, then add roles in behavior families so each new role is a data definition plus a small number of reusable preferences.

### 7.3 Role definition data

Each role should define:

- Preferred zones by phase of play
- Vertical and lateral freedom
- Support-distance target
- Risk tolerance
- Passing, dribbling, crossing, and shooting tendencies
- Pressing, marking, covering, and tackling priorities
- Run types and frequency
- Ball reception preferences
- Position interchange permissions
- Attribute weights for suitability
- Allowed duties and duty-specific modifiers

### 7.4 Individual instructions

Initial instruction set:

- Press more or less
- Mark tighter or hold zone
- Tackle harder or stay on feet
- Take more or fewer risks
- Dribble more or less
- Shoot more or less
- Cross more or less, earlier, or from the byline
- Pass shorter, more directly, or toward specific zones
- Hold position, roam, get wider, or move inside
- Make forward runs more or less often
- Stay back or join attacks
- Receive to feet or attack space

Conflicting instructions should be prevented or clearly explained. Team instructions establish defaults; role behavior modifies them; individual overrides take final precedence within hard tactical constraints.

## 8. Team Tactics

Tactics are organized by match phase so the system describes what players should do under different conditions.

### 8.1 Base structure

- Starting formation
- In-possession shape
- Out-of-possession shape
- Player role and duty assignments
- Overall mentality and acceptable risk

The formation editor should preview phase-specific movement. A 4-3-3 can become a 3-2-5 in possession and a 4-1-4-1 without the ball.

### 8.2 In possession

- Attacking width
- Tempo
- Passing directness
- Buildup focus: left, center, right, balanced
- Buildup method: play out, mixed, direct
- Positional freedom
- Overlap and underlap preferences by side
- Final-third behavior: work into box, cross early, shoot earlier, mixed
- Crossing target and crossing type
- Counterpress security: number of players retained behind the ball
- Goalkeeper distribution target and speed

### 8.3 Out of possession

- Defensive line height
- Engagement line
- Team compactness
- Pressing intensity
- Pressing direction: force outside, force inside, or neutral
- Marking orientation: zonal, player-oriented, or mixed
- Defensive width
- Offside trap
- Tackle intensity
- Time-wasting and game-management behavior

### 8.4 Attacking transition

- Counter immediately or secure possession
- Forward-run urgency
- First-pass risk
- Outlet player or target zone
- Number of supporting runners

### 8.5 Defensive transition

- Counterpress, regroup, or conditional response
- Nearest-player pressure rules
- Rest-defense priorities
- Tactical foul tolerance
- Recovery-run urgency

### 8.6 Contextual plans

Allow the user to define optional match-state plans:

- Protecting a lead late
- Chasing a goal late
- Playing with ten players
- Opponent buildup repeatedly escaping one side
- Targeting a booked or fatigued opponent

For the first release, automatically suggest these changes but require user approval. Full conditional automation can come later.

## 9. Match Simulation Architecture

### 9.1 Separation of concerns

Use four independent layers:

1. **Simulation core:** Pure TypeScript with no UI dependency. Owns match state, decisions, movement, ball state, events, and rules.
2. **AI and tactics:** Converts tactical plans and perceived match state into player intentions.
3. **Presentation:** Renders interpolated positions, controls camera and overlays, and plays audio.
4. **Application shell:** Owns screens, saves, settings, lineup editing, and analysis.

The simulation should run inside a Web Worker. The renderer receives snapshots and interpolates between them. This prevents UI work from changing simulation timing.

### 9.2 Time model

- Pitch coordinates use real dimensions, initially 105 by 68 meters.
- Simulation movement updates at 20 ticks per second.
- Expensive player decisions update at 4 to 5 ticks per second.
- Rendering targets 60 frames per second through interpolation.
- Standard match duration should be configurable, targeting roughly 8 to 12 real minutes at normal viewing speed.
- Headless simulation should support at least 20 times viewing speed for balancing and automated tests.

### 9.3 Determinism

All randomness comes from a seeded pseudo-random generator owned by the match. Do not use wall-clock time or global randomness in simulation code.

Store:

- Initial seed
- Squad and tactic versions
- User commands with simulation timestamps
- Engine version

This allows compact replays, reproducible bug reports, and before-and-after engine comparisons.

### 9.4 Match state

Core state includes:

- Clock, score, period, stoppages, and restart state
- Player positions, velocities, orientations, condition, cards, and current intentions
- Ball position, velocity, height, possession claim, and last touch
- Team phase, tactical plan, substitutions, and pending changes
- Events and metrics accumulated during the match

Use stable entity identifiers. Avoid direct object references in saved or worker-transferred state.

## 10. Tactical Decision Engine

### 10.1 Decision loop

For each active player:

1. Build a perception snapshot.
2. Determine team phase and local tactical responsibility.
3. Generate valid candidate intentions.
4. Score each intention using attributes, tactics, role, space, pressure, risk, fatigue, and match context.
5. Add bounded personality and execution variance.
6. Commit to an intention for a minimum duration unless an urgent event interrupts it.
7. Execute movement or a ball action.

The minimum commitment window prevents nervous direction changes every decision tick.

### 10.2 Perception

A player should not read perfect global state. Perception quality depends on:

- Vision, anticipation, decisions, concentration, and orientation
- Distance and line of sight
- Communication from nearby teammates
- Familiarity with the tactical system

Perceived positions may be slightly delayed or uncertain. This creates believable errors without applying arbitrary failure rolls after a perfect decision.

### 10.3 Spatial model

Maintain reusable spatial maps:

- Team control and opponent control
- Pressure intensity
- Pass accessibility
- Goal threat
- Defensive danger
- Support availability
- Occupied tactical lanes

Begin with a 24 by 16 analytical grid and continuous player coordinates. Recompute local areas frequently and full-pitch maps less often. Profile before increasing resolution.

### 10.4 Intentions without the ball

- Hold tactical position
- Offer short support
- Offer depth
- Make a run behind
- Move between lines
- Maintain width
- Underlap or overlap
- Rotate with a teammate
- Mark an opponent
- Protect a zone
- Cover a teammate
- Press the ball carrier
- Block a passing lane
- Recover toward shape
- Attack or defend the penalty area

### 10.5 Intentions on the ball

- Retain possession
- Pass short, switch play, play through, or play direct
- Carry into space
- Beat a defender
- Cross or cut back
- Shoot
- Clear
- Draw pressure before releasing the ball

### 10.6 Utility scoring

Use a shared utility model rather than a long chain of `if/else` rules. A simplified action score is:

```text
score = tactical_fit
      + role_fit
      + expected_progress
      + expected_goal_value
      + support_value
      - turnover_risk
      - positional_risk
      - physical_cost
      + match_context
      + bounded_variance
```

Attributes affect both evaluation and execution. A low-vision player may fail to identify the best pass. A low-passing player may identify it but execute it poorly. Keeping these failures separate produces clearer player identities.

### 10.7 Coordination and conflict resolution

Multiple players may choose the same space or press the same opponent. A team-level coordinator should enforce soft constraints:

- Minimum occupation of required lanes
- Maximum number of immediate pressers
- Cover behind an advancing defender
- Rest-defense requirements
- Role-based priority when two players target the same space

The coordinator should adjust intent scores, not teleport players or issue rigid scripts.

## 11. Ball and Action Resolution

Use simplified continuous ball movement rather than full rigid-body physics.

- Ground and aerial passes have target, speed, curve, height, and execution error.
- Players predict interception points based on perception and physical ability.
- First touch depends on ball difficulty, technique, pressure, and body orientation.
- Tackles resolve contact, timing, ball direction, fouls, and recovery time.
- Shots use location, angle, pressure, body balance, finishing, technique, and goalkeeper positioning.
- Goalkeeper actions include set position, claim, parry, catch, smother, sweep, and distribute.

Do not decide the outcome of a possession before animating it. The visible movement and action resolution should produce the outcome.

## 12. Team Phase Detection

Each team transitions among:

- Established possession
- Attacking transition
- Established defense
- Defensive transition
- Set piece

Transitions use possession confidence, ball location, nearby control, and elapsed time since turnover. Use hysteresis so the team does not switch phase repeatedly during a loose-ball scramble.

Phase changes select different positional targets and action weights. This is how one formation creates different attacking, defending, and transition shapes.

## 13. Opponent Manager AI

### 13.1 Before the match

The AI should:

- Evaluate its own squad and select a viable formation
- Assign roles based on suitability and tactical balance
- Identify the user's strongest threats and vulnerable zones
- Choose from tactical identities such as high press, possession, counterattack, direct play, or low block
- Build a bench covering goalkeeper, defensive, midfield, wide, and forward needs

### 13.2 During the match

Every few simulated minutes, and after major events, the AI reviews:

- Score and remaining time
- Shot quality and territory
- Where progression is succeeding or failing
- Press resistance and buildup exits
- Overloads and repeated dangerous entries
- Fatigue, cards, injuries, and poor individual performance

It may adjust one or two connected tactical settings, change a role, make a substitution, or change shape. It must have reaction delay and imperfect diagnosis based on a configurable manager ability. Avoid changing five settings immediately after one chance.

### 13.3 AI difficulty

Difficulty should alter managerial diagnosis, adaptation speed, squad selection, and risk management. It should not secretly improve player attributes or action outcomes.

## 14. Match Rules and States

The initial engine needs:

- Kickoffs, goals, throw-ins, goal kicks, corners, and direct free kicks
- Offside
- Fouls, advantage, yellow cards, red cards, and penalties
- Substitutions and injuries
- Half-time and full-time
- Added time using a simplified calculation

Advanced set-piece editors can wait. Start with tactical templates for attacking and defending corners and free kicks.

Handle reduced-player formations after red cards. The AI and user interface must identify uncovered responsibilities instead of silently leaving a hole.

## 15. Fatigue, Confidence, and Discipline

Fatigue cost depends on distance, acceleration, pressing, collisions, role workload, stamina, and natural fitness. Fatigue reduces repeat-sprint ability, recovery speed, concentration, and execution consistency rather than applying one universal penalty.

Confidence is a small short-term modifier influenced by recent actions and score context. Keep its effect bounded so ratings remain more important than momentum.

Aggression, bravery, tackle instruction, fatigue, pressure, and match context affect foul and card risk. Discipline must be understandable enough that the user can manage a booked defender.

## 16. Tactical Feedback and Analysis

The game should help the manager read the match without giving perfect answers.

Live information:

- Possession, field tilt, shots, expected goals, entries, turnovers, and recoveries
- Player condition, rating, cards, and current role
- Formation snapshots in and out of possession
- Pressure and control overlays
- Event timeline

Post-match information:

- Heatmaps and average positions
- Passing network and progression routes
- Shot map and expected-goal values
- Turnovers, recoveries, pressing success, and defensive actions
- Entries into final third and penalty area
- Role adherence and tactical-shape deviations
- Timeline showing when tactical changes occurred

Feedback should use observations such as "the right side is repeatedly isolated in buildup," not commands such as "switch to a 4-2-3-1."

## 17. Debugging and Balancing Tools

This is part of the product architecture, not optional developer polish.

Development overlays:

- Current player intention and top rejected alternatives
- Tactical target and actual position
- Perceived pressure and open passing options
- Role and instruction modifiers
- Team phase and shape constraints
- Influence, danger, and passing maps
- Ball trajectory and interception predictions

Laboratory controls:

- Freeze or step one simulation tick
- Take control of the seed
- Rewind to a snapshot
- Repeat a possession
- Disable fatigue, fouls, or execution error
- Run the same match under two tactic sets
- Batch-simulate hundreds of matches and compare metrics

Without these tools, tactical bugs will look like random movement and balancing will become guesswork.

## 18. Suggested Technical Stack

- TypeScript throughout
- React with Vite for the application shell
- PixiJS for the pitch, players, ball, overlays, and efficient animation
- Web Worker for simulation
- Zustand for UI and editor state, separate from simulation state
- Zod or another schema validator for saves and data definitions
- Vitest for unit, deterministic, and statistical tests
- Playwright for critical user workflows and responsive checks
- IndexedDB for squads, tactics, match records, and replays

Keep the simulation in a framework-independent package so it can run in the browser, tests, command-line balancing scripts, or a future server.

## 19. Proposed Project Structure

```text
src/
  app/                 routes, application shell, persistence
  ui/                  controls, editors, analysis views
  render/              PixiJS pitch and interpolation
  worker/              worker protocol and snapshot transport
packages/
  sim-core/            state, clock, movement, ball, rules, events
  sim-ai/              perception, utility scoring, intentions
  tactics/             roles, duties, formations, instructions
  generation/          fictional players and squad construction
  analytics/           match metrics, heatmaps, expected goals
  shared/              schemas, identifiers, seeded randomness
tests/
  fixtures/            fixed squads, tactics, and replay seeds
  statistical/         batch simulations and balance assertions
```

## 20. Data Contracts

Define versioned schemas for:

- Player and goalkeeper attributes
- Generated player biography and state
- Squad and lineup
- Role and duty definition
- Team tactic
- Individual instruction overrides
- Match setup
- User command
- Simulation snapshot
- Match event
- Match result and analytics
- Replay manifest

Save migrations should be introduced before public sharing. During early development, old saves may be explicitly invalidated by engine version.

## 21. Performance Budgets

- Maintain 60 frames per second on a typical modern laptop during normal viewing.
- Keep simulation work below 10 milliseconds per 20 Hz tick under normal load.
- Transfer compact snapshots from the worker, not the complete internal state.
- Run a headless full match in under 500 milliseconds as a long-term balancing target; an initial target under 2 seconds is acceptable.
- Load the match view and generated squads in under 2 seconds after cached application startup.
- Avoid allocation-heavy temporary objects inside simulation loops.

Profile actual matches before introducing spatial trees, typed arrays, or other low-level optimizations.

## 22. Testing Strategy

### Unit tests

- Seeded random generation and squad validation
- Attribute correlation and role suitability
- Tactical inheritance and instruction precedence
- Utility-score components
- Pass, shot, tackle, interception, offside, and restart rules
- Fatigue and disciplinary calculations

### Invariant and property tests

- Exactly 22 legal active players before dismissals
- No player or ball leaves valid simulation bounds except during legal restarts
- Score changes only after a legal goal
- A dismissed or substituted player cannot act
- Match time never moves backward
- Identical inputs and seed produce identical event streams
- Every generated 26-player squad can field a legal team

### Scenario tests

- High press against short buildup
- Low block against possession play
- Counterattack after a failed corner
- Inverted fullback creating a midfield overload
- Target forward receiving direct play
- Red card and tactical reshaping
- Protecting a lead and chasing a goal

Each scenario should assert shape, territory, action distribution, and event tendencies rather than requiring a particular final score.

### Statistical tests

Run hundreds or thousands of seeded matches to detect:

- Implausible score, shot, possession, foul, card, and offside distributions
- Dominant formations, roles, or tactical combinations
- Home or side-of-pitch bias
- Attributes that have no measurable effect
- Tactics whose claimed tradeoffs do not appear

Statistical tests should use tolerance bands and report trends. They should not fail because one match produced an unusual score.

### Visual and workflow tests

- Generate squads and reach kickoff
- Drag players, assign roles, and resolve invalid lineups
- Change tactics during a paused and running match
- Make substitutions
- Save and reload tactics
- Complete and review a match
- Verify pitch and controls at supported desktop sizes

## 23. Tactical Success Criteria

The first serious alpha is successful when:

- A user can identify both teams' broad formations from player movement.
- A high press increases advanced recoveries but also increases fatigue and space behind the press.
- A low block reduces central space and box entries while conceding territory.
- Greater width visibly stretches the opponent and increases wide receptions.
- Role changes produce different average positions, run types, and action distributions.
- Attributes create recognizable differences without determining every action.
- In-match changes become visible within one or two simulated minutes.
- AI managers make sensible substitutions and tactical reactions without obvious cheating.
- Replaying identical inputs with the same seed produces the same match.
- No single tactic dominates a broad batch of equally rated opponents.

## 24. Delivery Plan

### Phase 0: Foundation, 1 week

- Create the application and package structure.
- Define coordinate, time, entity, event, and seeded-randomness conventions.
- Establish simulation-worker messaging and deterministic test harnesses.
- Draw a static pitch and 22 interpolated test players.

Exit condition: a deterministic headless simulation can publish snapshots to a smooth renderer.

### Phase 1: Generated squads and tactics shell, 2 weeks

- Define player, squad, lineup, role, duty, and tactic schemas.
- Implement configurable 26-player squad generation and validation.
- Build squad inspection, formation editing, and basic tactic persistence.
- Implement a small role set: goalkeeper, defender, fullback, midfielder, winger, striker.

Exit condition: the user can generate two valid squads, choose a team, and configure a legal starting eleven.

### Phase 2: Movement and possession vertical slice, 3 weeks

- Add player movement, acceleration, facing, and tactical home regions.
- Add ball movement, receiving, passing, interception, dribbling, and basic shooting.
- Implement possession and loose-ball state.
- Add basic events, goals, pitch restarts, and match clock.

Exit condition: two teams complete a deterministic match with recognizable shape and no tactical depth claims yet.

### Phase 3: Spatial intelligence and defending, 3 weeks

- Add pressure, control, danger, support, and pass-accessibility maps.
- Add marking, covering, pressing, tackling, recovery, goalkeeper behavior, and offside.
- Implement established attack, established defense, and transition phases.
- Add development overlays for intentions and spatial maps.

Exit condition: possession changes arise from visible pressure, interceptions, tackles, errors, and shots.

### Phase 4: Team tactics, 4 weeks

- Implement in-possession, out-of-possession, and transition settings.
- Add phase-specific team shapes and the formation preview.
- Implement instruction inheritance and tactical constraints.
- Add in-match tactical changes and timeline markers.

Exit condition: controlled scenario tests demonstrate the intended tradeoffs of pressing, line height, width, tempo, and directness.

### Phase 5: Role and individual-instruction depth, 4 weeks

- Replace generic roles with the initial behavior-family framework.
- Add approximately 18 distinct roles first, then expand only where behavior is measurably different.
- Add duties, suitability calculations, and individual overrides.
- Add role adherence, heatmaps, and average-position analysis.

Exit condition: changing roles within the same formation produces clear, explainable differences.

### Phase 6: Opponent manager and match management, 3 weeks

- Implement AI lineup, role, formation, and tactic selection.
- Add match diagnosis, substitutions, tactical reactions, and difficulty settings.
- Add fatigue, cards, injuries, red-card reshaping, and game-state plans.
- Build half-time and substitution workflows.

Exit condition: the AI completes matches, reacts to clear problems, and obeys the same rules as the user.

### Phase 7: Analysis, balancing, and alpha polish, 4 to 6 weeks

- Build post-match analysis and tactical feedback.
- Add replay records and deterministic bug reproduction.
- Create batch simulation reports and tune statistical distributions.
- Optimize worker snapshots and rendering.
- Complete accessibility, error states, save validation, and workflow tests.

Exit condition: the alpha meets the tactical success criteria and survives repeated batch simulations without a dominant exploit.

### Expected timeline

- First moving prototype: 2 to 3 weeks
- First complete but shallow match: 6 to 8 weeks
- Tactics-focused internal alpha: 18 to 24 weeks of focused solo development
- Polished public game with substantial balance and content: approximately 9 to 12 months

These estimates assume one experienced full-time developer using existing rendering and UI libraries. Part-time work will extend the calendar even if AI accelerates implementation.

## 25. Release Strategy

Release in three gates:

1. **Developer laboratory:** ugly but fully observable. Used to prove movement, decisions, and determinism.
2. **Private tactical alpha:** a small group repeatedly plays one-off matches and reports whether they can see cause and effect.
3. **Public tactics sandbox:** generated squads, saved tactics, replayable matches, and analysis, deployed as a static web application where possible.

Automate type checks, unit tests, deterministic fixtures, scenario tests, and a small statistical smoke batch on every change. Run larger balance batches on a schedule or before releases.

## 26. Main Risks and Mitigations

### Players look indecisive or swarm the ball

Mitigation: intention commitment windows, explicit pressing quotas, role ownership, lane occupation, and cover constraints.

### Tactics become cosmetic sliders

Mitigation: scenario tests and batch metrics for every claimed tactical tradeoff. Do not ship a setting until it has a visible and measurable effect.

### Too many roles become indistinguishable

Mitigation: implement behavior families first. Add a named role only when it changes preferred spaces, decisions, or actions in a way users can observe.

### Matches are plausible statistically but look fake

Mitigation: do not pre-resolve events. Resolve movement, pressure, ball travel, interceptions, and actions continuously.

### Matches look good but produce absurd statistics

Mitigation: run large seeded batches and track distributions by tactic, role, attribute level, and game state.

### AI changes tactics randomly

Mitigation: diagnosis records, reaction delays, limited simultaneous changes, and the same analysis signals shown to the user.

### Simulation complexity becomes untestable

Mitigation: pure simulation packages, deterministic seeds, replay commands, debug overlays, and small reusable scoring components.

### Scope expands into a full soccer-management game too early

Mitigation: do not begin career systems until users repeatedly enjoy replaying one-off tactical matches.

## 27. Recommended First Build Slice

The first implementation should prove one question: can tactical instructions create recognizable movement?

Build only:

- One generated squad schema and two fixed test squads
- One 4-3-3 formation per team
- Six generic behavior families
- Movement without a ball
- Established possession and established defense phases
- Width, defensive line, pressing intensity, and role duty controls
- Tactical targets and intention debug overlays
- Deterministic replay

Do not begin passing, shooting, polished player cards, or all 26-player generation until this slice shows a stable attacking shape, defensive block, pressing response, and recovery behavior. If circles cannot hold and transform shape convincingly, adding a ball will hide the problem rather than solve it.

## 28. Open Decisions Before Implementation

- Whether exact attributes are always visible or partly obscured
- Match viewing duration at normal speed
- Number of substitutes allowed and competition rules
- Initial role count, recommended target is 18 rather than the full catalog
- Whether the user can issue conditional tactical plans in the first alpha
- Art direction and audio style
- Whether saves are local-only or synchronized through accounts

None of these decisions block the first movement-and-shape slice.

## 29. Definition of Done for Version 1

Version 1 is done when a user can generate two 26-player squads, select and instruct a starting eleven, create visibly different tactical systems, play a complete top-down match against a fair AI manager, make meaningful in-match changes, and understand the outcome through useful analysis.

The test is simple: after watching two matches with the same squads but different tactics, a user should be able to describe what changed without being shown the settings.
