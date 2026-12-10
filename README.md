<div align="center">

# Zen Equalizer

A minimal 11-band audio equalizer for Firefox and Zen.
Preamp, balance, mono, presets, profiles — nothing else.

[![Firefox 128+](https://img.shields.io/badge/Firefox-128%2B-FF7139?logo=firefoxbrowser&logoColor=white)](https://www.mozilla.org/firefox/)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4A90D9)](manifest.json)
[![Telemetry: none](https://img.shields.io/badge/telemetry-none-2ea44f)](#privacy)
[![Dependencies: 0](https://img.shields.io/badge/dependencies-0-2ea44f)](#project-layout)

<img width="813" height="492" alt="image" src="https://github.com/user-attachments/assets/659b6cb9-812a-43bb-96b4-922b17ab6d81" />

</div>

---

## Features

- **11 bands** — 30 Hz to 16 kHz, ±20 dB each, 0.5 dB steps (0.1 dB with Shift)
- **Preamp** ±20 dB with one-click reset
- **Balance** (L ⇄ R) and **Mono** summing
- **11 presets** — Deep Bass, Vocal, Rock, Loudness, Late Night and more
- **Profiles** — save and recall your own curves
- **Persistent mode** — keep the equalizer on across browser restarts
- Compact popup, full keyboard control, no build step

The 30 Hz band is a low shelf, so everything below it lifts too — useful if you like deep bass.

## Install

### From a release *(recommended)*

1. Download the `.xpi` from [Releases](../../releases/latest)
2. Open `about:addons` → gear icon → **Install Add-on From File…**
3. Pick the file

The build is signed by Mozilla, so it installs permanently and survives restarts.

### From source *(temporary)*

1. Clone or download this repository
2. Open `about:debugging#/runtime/this-firefox`
3. **Load Temporary Add-on…** → select `manifest.json`

Temporary add-ons are removed when the browser closes.

## Usage

Start playback on the page, open the popup, then tick **Enable Equalizer**.
The status line shows `no audio` until a media element is captured.

| Action | Input |
|---|---|
| Adjust a band | drag or scroll on the fader |
| Fine step (0.1 dB) | hold **Shift** while dragging or scrolling |
| Reset a band | double-click it, or press `0` while focused |
| Keyboard on a fader | arrows · `PgUp`/`PgDn` (±5) · `Home`/`End` (±20) |
| Toggle equalizer | `E` in the popup · `Alt`+`Shift`+`E` anywhere |
| Flatten all bands | `0` in the popup |


### Credits

Based on the approach of [Audio Equalizer and Amplifier](https://add0n.com/audio-equalizer.html)
by [lunu-bounir](https://github.com/lunu-bounir). Rewritten from scratch for Firefox;
all promotional and telemetry behaviour removed.
