# Polyrhythm Trainer

## 1. Running the App

### Windows

1. Install Node.js.
2. Open PowerShell.
3. Go to the project folder:

   ```powershell
   cd "C:\path\to\polyrhythm_trainer"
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

- Replace `C:\path\to\polyrhythm_trainer` with the folder where you cloned or unpacked the project.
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

Note:

- Replace `/path/to/polyrhythm_trainer` with the folder where you cloned or unpacked the project.

### Production Build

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

Polyrhythm Trainer is a multi-layer rhythm practice tool.

- You can build from 2 up to 5 simultaneous rhythm layers.
- Every layer shares the same subdivision pulse.
- Each layer has its own metronome sound, volume, and mute state.
- The visualization shows how all layers line up over one common cycle.
- Playback uses Web Audio scheduling for stable timing.

### Main Controls

- `Mode`: choose `basic` or `complex`
- `Shared subdivision`: half note, quarter note, 8th note, or 16th note
- `Tempo`: BPM for the shared pulse
- `Add layer`: extend the setup up to 5 layers
- `Remove`: remove extra layers and return toward the 2-layer core setup
- `Beats / measure` for each layer
- `Pattern` for each layer in complex mode
- Transport controls: `Start`, `Pause`, `Stop`, `Reset`, `Loop`
- Per-track controls: mute, volume, and sound selection

### Layer Model

The app now supports:

- Layer A
- Layer B
- optional Layer C
- optional Layer D
- optional Layer E

Each layer has its own measure length. The app computes one shared cycle from all active layer values.

Example with quarter-note subdivision:

- Layer A = `3/4`
- Layer B = `4/4`
- Layer C = `5/4`
- Shared cycle = `60` quarter-note pulses

That shared cycle is the least common multiple of all layer beat counts.

### Presets

The preset buttons still load quick two-layer starting points such as:

- `3 vs 4`
- `5 vs 4`
- `7 vs 3`
- `4 vs 6`

After loading a preset, you can add a 3rd, 4th, or 5th layer on top.

### Basic Mode

Basic mode is for hearing the large structural anchors of each layer clearly.

In basic mode:

- every layer plays only the downbeat of each of its measures
- the subdivision lane plays the constant pulse underneath
- all active layers, from A through E, can run at the same time

This is useful when you want to hear the large-scale relationship between multiple meters without extra internal rhythmic detail.

Example:

- Layer A = `3`
- Layer B = `4`
- Layer C = `5`
- subdivision = quarter note

You will hear the start of each `3/4`, `4/4`, and `5/4` measure against the same quarter-note pulse.

### Complex Mode

Complex mode lets every active layer use its own repeating additive pattern inside its own measure.

Examples of valid patterns:

- `3/8+3/8+2/8`
- `1/4+1/4+1/2`
- `2/16+2/16+4/16+8/16`

In complex mode:

- each layer plays its pattern onsets instead of only the bar downbeat
- the pattern repeats for every measure of that layer
- the subdivision track still provides the constant pulse
- this works for 2, 3, 4, or 5 layers

Example with 3 layers:

- Layer A base: `4`
- Layer B base: `3`
- Layer C base: `5`
- subdivision: quarter note
- Pattern A: `3/8+3/8+2/8`
- Pattern B: `1/4+1/4+1/4`
- Pattern C: `2/4+1/4+1/4+1/4`

### Pattern Rules

Each pattern must sum to exactly one measure of its layer.

Example with quarter-note subdivision:

- base `4` means the full measure is `4/4`
- `3/8+3/8+2/8` is valid because it totals `4/4`
- `3/8+3/8+1/8` is invalid because it does not fill the measure

If a pattern is malformed or its total is wrong, the app shows a validation error and disables valid playback until the input is fixed.

### Visualization

The visualization panel shows:

- the shared cycle length
- the master grid resolution
- one lane for every active layer
- one subdivision lane
- measure boundaries
- beat grid lines
- active layer onsets
- overlap counts between layers
- the current playhead position

As you add more layers, the grid grows vertically so every layer keeps its own lane.

### Sounds and Mixing

Each track has its own:

- mute toggle
- volume slider
- sound selector

Available sounds now include:

- click
- clap
- bongo
- tom
- snare
- woodblock
- cowbell
- kick

This makes it easier to separate 3, 4, or 5 layers by ear.

### Suggested Practice Flow

#### Basic Multi-Layer Setup

1. Choose `basic` mode.
2. Pick the shared subdivision.
3. Set Layer A and Layer B.
4. Add Layer C, D, or E if needed.
5. Assign different sounds to the layers.
6. Press `Start`.

#### Complex Multi-Layer Setup

1. Choose `complex` mode.
2. Pick the shared subdivision.
3. Set the measure size for each active layer.
4. Enter a valid pattern for each active layer.
5. Assign distinct metronome sounds.
6. Press `Start`.

### Keyboard Shortcuts

- `Space`: start or pause
- `S`: stop
- `R`: reset
