# Polyrhythm Trainer User Manual

## 1. Running the App

### Windows

1. Install Node.js.
2. Open PowerShell.
3. Go to the project folder:

   ```powershell
   cd "C:\Users\nikol\OneDrive\Документы\polyrhythm_trainer"
   ```

4. Install dependencies:

   ```powershell
   & "C:\Program Files\nodejs\npm.cmd" install
   ```

5. Start the development server:

   ```powershell
   & "C:\Program Files\nodejs\npm.cmd" run dev
   ```

6. Open the local URL shown in the terminal, usually `http://localhost:5173`.

Notes:

- If `npm` is blocked by PowerShell execution policy, use `npm.cmd` as shown above.
- If Node is already on `PATH`, these also work:

  ```powershell
  npm install
  npm run dev
  ```

### macOS

1. Install Node.js.
2. Open Terminal.
3. Go to the project folder:

   ```bash
   cd /path/to/polyrhythm_trainer
   ```

4. Install dependencies:

   ```bash
   npm install
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open the local URL shown in the terminal, usually `http://localhost:5173`.

### Optional Production Build

To create a production build:

```bash
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

## 2. App Functionality

### What the App Does

Polyrhythm Trainer is a two-layer rhythm practice tool.

- Layer A and Layer B each represent an independent repeating cycle.
- A shared subdivision track provides the constant pulse.
- The visualization shows where the two layers align over one shared cycle.
- Playback uses Web Audio scheduling for stable timing.

### Main Controls

- `Mode`: choose `basic` or `complex`
- `Shared subdivision`: half note, quarter note, 8th note, or 16th note
- `Tempo`: BPM for the shared pulse
- `Layer A beats / measure`
- `Layer B beats / measure`
- `Pattern A` and `Pattern B` in complex mode
- Transport controls: `Start`, `Pause`, `Stop`, `Reset`, `Loop`
- Per-track controls: mute, volume, and sound selection

### Shared Cycle Logic

The app builds one common cycle from the two layer values.

Example: `3` vs `4` with quarter-note subdivision

- Layer A = repeating `3/4`
- Layer B = repeating `4/4`
- Shared cycle = 12 quarter-note pulses
- Layer A appears as 4 measures of `3/4`
- Layer B appears as 3 measures of `4/4`

### Basic Mode

Basic mode is for hearing the main cycle anchors clearly.

- Layer A plays the downbeat of each A measure
- Layer B plays the downbeat of each B measure
- Subdivision plays the constant pulse underneath
- The grid still shows bar structure, pulse lines, and the moving playhead

Use basic mode when you want to hear the large-scale `3 vs 4`, `5 vs 4`, `7 vs 3`, or `4 vs 6` relationship without extra internal rhythm detail.

### Complex Mode

Complex mode lets each layer use a repeating additive pattern inside its own measure.

Examples:

- `3/8+3/8+2/8`
- `1/4+1/4+1/2`
- `2/16+2/16+4/16+8/16`

In complex mode:

- each layer plays only the pattern onsets
- the pattern repeats for every measure of that layer
- the subdivision track still provides the constant pulse
- the visualization keeps bar lines, pulse lines, pattern onsets, and the playhead

### Pattern Rules

Each pattern must sum to exactly one measure of its layer.

Example with base `4` and quarter-note subdivision:

- the measure length is `4/4`
- `3/8+3/8+2/8` is valid
- `3/8+3/8+1/8` is invalid

If a pattern is malformed or its total is wrong, the app shows a validation error and disables valid playback until the input is fixed.

### How to Set Up a Polyrhythm

#### Basic Example: 3 vs 4

1. Set `Mode` to `basic`.
2. Set `Shared subdivision` to `quarter note`.
3. Set `Layer A beats / measure` to `3`.
4. Set `Layer B beats / measure` to `4`.
5. Set BPM.
6. Press `Start`.

What you will hear:

- Layer A marks every 3-quarter-note measure start
- Layer B marks every 4-quarter-note measure start
- Subdivision gives the steady quarter-note pulse

#### Complex Example

1. Set `Mode` to `complex`.
2. Choose the shared subdivision.
3. Enter the base value for each layer.
4. Enter a valid pattern for each layer.
5. Press `Start`.

Example:

- Layer A base: `4`
- Layer B base: `3`
- Subdivision: `quarter note`
- Pattern A: `3/8+3/8+2/8`
- Pattern B: `1/4+1/4+1/4`

What you will hear:

- Layer A repeats the `3+3+2` onset structure in each 4-beat measure
- Layer B repeats its own pattern in each 3-beat measure
- Subdivision stays constant under both layers

### Visualization

The visualization panel shows:

- the shared cycle length
- the master grid resolution
- Layer A lane
- Layer B lane
- subdivision lane
- measure boundaries
- beat grid lines
- active layer onsets
- current playhead position

The grid expands to use the available panel width and scrolls only when the cycle is too dense to display comfortably at full size.

### Sounds and Mixing

Each track has its own:

- mute toggle
- volume slider
- sound selector

Available sounds:

- click
- woodblock
- cowbell
- kick
- snare

This makes it easier to separate the two rhythm layers by ear.
