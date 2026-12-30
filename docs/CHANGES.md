# Community edition changes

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

## AudioWide 2.9.0

The plugin is based on sxk-sxk's audio-visualizer 1.1.2 from DayuanJiang/PecoFence-plugins at d0755ddd37e3e0dc1df4fce132d58219243c13f7. The modified files are README.md, app.js, index.html, plugin.json and style.css. The original screenshots have been replaced by a gallery. Additional modules implement custom effects, particle layers, gradients, artwork, editable text, track placement, audio controls and the draggable settings panel.

The separate Windows helper implements WASAPI loopback, spectrum analysis and output selection. It is optional. The distribution does not include a user's desktop, settings, saved images, login state or audio recordings.
