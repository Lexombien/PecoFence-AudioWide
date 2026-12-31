# Community edition changes

## AudioWide 3.4.0

Under Customize → Playback → Position locks, lock the effect, song title and playback bar individually or together. Seeking and volume remain available. Locks persist across restarts.

## PecoFence 0.5.7

The following files under PecoFence differ from DayuanJiang/PecoFence at 7301651a6743ce260c88de71e6aef68f2ec4e873. M indicates a modified file, D a removed locale and A a new file. Changes cover the Vietnamese default, English fallback, migration, language selection, tests and documentation.

~~~text
M	CHANGELOG.md
M	crates/app/src/app/settings.rs
M	crates/app/src/app/tests.rs
M	crates/app/src/app/welcome.rs
M	crates/app/src/notice.rs
M	crates/app/src/peek_search.rs
M	crates/app/src/scripts.rs
M	crates/app/src/state.rs
M	crates/core/src/config_store.rs
M	crates/core/src/found_layout.rs
M	crates/core/src/i18n.rs
M	crates/core/src/model.rs
M	crates/core/src/updates.rs
M	crates/core/src/usage.rs
M	crates/platform/src/fonts.rs
M	crates/platform/src/locale.rs
M	docs/CLI.md
M	docs/DEVELOPMENT.md
M	docs/FEATURES.md
M	docs/LOCALIZATION.md
M	docs/PORTABLE.md
D	locales/de.json
D	locales/es.json
D	locales/fr.json
D	locales/it.json
D	locales/ja.json
D	locales/ko.json
D	locales/pt-BR.json
D	locales/ru.json
D	locales/tr.json
D	locales/zh-TW.json
M	scripts/check-locales.py
M	scripts/test-language-smoke.py
M	scripts/test-settings-ui.mjs
M	ui/i18n.js
M	ui/settings.html
A	docs/HUONG-DAN-VI.txt
A	locales/vi.json
~~~

## AudioWide 3.3.0

Replaces whole-frame overlays with per-layer particle outputs. One transparent click-through surface per selected monitor shares the original audio analysis. The visualizer and controls stay in the frame.

## AudioWide 3.2.0

Independent beat sources for text and inset art, text size, direct canvas dragging, scalable playback controls and pointer-based scrubbing at non-default zoom.

## AudioWide 3.1.0

Adds full-spectrum particle acceleration, independent text and effect offsets, pulsing text and optional media controls. The companion PecoFence build supports seeking and controlling the default Windows multimedia output. The loopback helper remains at 3.0.

## AudioWide 3.0.0

PecoFence now loads a local screenshot.png for plugin cards. The AudioWide web surface can temporarily move from its frame onto a transparent, click-through desktop layer on the same monitor. The WebView environment follows the app language at startup. The companion exposes the active output name and provides a resizable device list. The plugin adds a resizable panel, capture guidance and a particles-only option.

The plugin is based on sxk-sxk's audio-visualizer 1.1.2 from DayuanJiang/PecoFence-plugins at d0755ddd37e3e0dc1df4fce132d58219243c13f7. The modified files are README.md, app.js, index.html, plugin.json and style.css. The original screenshots have been replaced by a gallery. Additional modules implement custom effects, particle layers, gradients, artwork, editable text, track placement, audio controls and the draggable settings panel.

The separate Windows helper implements WASAPI loopback, spectrum analysis and output selection. It is optional. The distribution does not include a user's desktop, settings, saved images, login state or audio recordings.
