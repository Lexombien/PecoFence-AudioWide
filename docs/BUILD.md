# Build from source

Use Windows x64 with Rust stable, Visual Studio Build Tools (Desktop development with C++), the Windows SDK and WebView2 Runtime. Run these commands in PowerShell from the repository root. Each project has its own Cargo.lock.

## PecoFence 0.5.7 VI/EN

~~~powershell
Set-Location PecoFence
cargo build --locked --release -p pecofence -p pecofence-cli -p pecofence-watchdog -p pecofence-shell
Copy-Item third_party/webview2/WebView2Loader.x64.dll target/release/WebView2Loader.dll
python scripts/check-locales.py
Set-Location ..
~~~

Keep all four executables beside WebView2Loader.dll. The portable package also includes an empty .portable file. Use a separate folder for testing. See the [upstream developer guide](../PecoFence/docs/DEVELOPMENT.md) for details.

## AudioWide 2.9

~~~powershell
Set-Location AudioWide/Am-thanh-Windows
cargo test --locked --release
cargo build --locked --release
Copy-Item target/release/AudioWide.exe ./AudioWide-2.9.exe
Set-Location ../..
~~~

The plugin in AudioWide/audio-wide is plain HTML, JavaScript and CSS. Load that entire folder in PecoFence. Keep the filename AudioWide-2.9.exe when linking the helper in the widget. The executable remembers the output by Windows endpoint ID. It only changes login startup after the user confirms in the native dialog.

The published x64 builds use the MSVC Rust toolchain for PecoFence and the GNU Rust toolchain for the helper. Build paths are remapped in the published binaries. The release ZIPs also contain the applicable licenses and notices.
