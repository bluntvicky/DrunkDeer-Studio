# DrunkDeer Studio

[Русский](README.ru.md) · [Windows releases](https://github.com/bluntvicky/DrunkDeer-Studio/releases) · [Privacy](PRIVACY.md) · [Report a problem](https://github.com/bluntvicky/DrunkDeer-Studio/issues/new/choose)

An independent, local keyboard profile editor for Windows x64, with a Rust desktop launcher and a WebHID interface in English and Russian. Switch languages under **Настройки → Язык**. Studio is unaffiliated with DrunkDeer.

![A75 lighting in the dark theme](docs/studio-en.png)

## Start here

1. Download the installer or unpack the portable ZIP from Releases. Both use the same Rust executable. No administrator access is required. The executable has no Windows Authenticode certificate.
2. Run DrunkDeer-Studio.exe. The app opens its own window in Chrome or Edge. You can also use [the local server](http://127.0.0.1:17876/) while it is running.
3. Pick a layout to explore offline. For USB use **Connect**, choose the keyboard, and check the detected model. On A75 ISO confirm the country.
4. On first connection, pick a case color to match the lighting palettes. Studio remembers it immediately for this model in this browser. **Ask me later** defers the prompt to the next connection. To change it later, use **Lighting → Case** and **Save**.
5. Save your existing keyboard configuration in [Antler](https://drunkdeer-antler.com/drunk/index.html) before writing. Close other configurators. Try writing lighting alone first.

**Hardware support is experimental.** Protocol tests use simulated devices. Studio opens a local profile. It does not import current onboard settings. Writing a section replaces that section across the entire keyboard. An interrupted write may leave partial changes. Keep the cable connected and check results on the keyboard. Always check individual game rules before enabling RT Plus.

## Help and modes

Hover over a **?** or focus it with Tab. Click, tap or press Enter to pin the card. Press Escape, click outside or use the close button to dismiss it.

- Open the [Rapid Trigger example](docs/trigger-help-ru.png) to see a press, release and repeat press. Replay with the circular arrow. Reduced motion uses a still illustration.
- Use the **RT Plus** help card in **Modes** to compare Last Win and RDT. Examples use sample values only. They leave the profile, USB and sensors untouched.
- Choose a mode in the actual **RT Plus** selector, then Ctrl-click two keys and click **Add**. Turning RT Plus off hides the panel and keeps up to five pairs. Separate RDT thresholds depend on the model.
- On the standard A75, writing RT Plus requires **Modes** and **Remap**. Review the primary layer and check the rules of your game first. Turbo turns off RT Plus, limits lighting and disables sensor monitoring.

## Built-in profiles

Edit any of the six presets and choose **Save**. Studio keeps actuation, Rapid Trigger, lighting, groups, remaps and modes in the same profile. A dot marks customized presets. Game switching uses the saved version. Each layout has its own settings in this browser.

- **Discard changes** returns to the last saved version.
- Open **⋯** next to a preset and choose **Save as a copy** or **Export** for a separate profile or JSON file. Both include unsaved edits for the open profile.
- **⋯ → Restore original settings** asks for confirmation, then resets just that preset to the Studio defaults. This removes its saved changes, custom groups and draft. Other profiles, saved scenes, case finish and game rules stay intact. For the open profile, live preview applies the enabled sections to the keyboard.

## Live editing

Connect the keyboard and turn on **Live preview** next to **Save**. Choose the sections carefully. Confirming immediately replaces those sections across the keyboard. Further edits and profile previews apply automatically. Game switching pauses during live editing. **For games** controls inclusion in automatic game profiles.

**Save** makes the current Studio settings the new baseline. **Discard changes**, turning off live preview or disconnecting using the Studio button restores the saved Studio baseline. Switching profiles discards unsaved edits. Drafts from 3.1.0 migrate to separate profiles.

**Save or discard changes before closing.** Firmware may persist writes immediately. Closing the window or unplugging the cable can leave a preview on the keyboard. Reconnect the same keyboard in the same browser and choose **Restore settings**. Model and firmware matching cannot identify individual units. Resetting an X60 strip preview turns the strip off if the baseline did not specify a strip setting.

Under Sensitivity, select keys and start **Travel monitor**. With consent, it shows USB depth, peak depth, actuation point and estimated Rapid Trigger transitions for five minutes. It displays the deepest currently pressed key in the selection. Actual device behavior may differ. The monitor pauses on blur and stops on a tab change.

## Lighting

Choose one of twelve styles, then select keys or a group and open **Brush color · RGB**. Drag anywhere in the color field to preview on the layout. To see the updates on the keyboard, enable **Live preview** with **Lighting** selected before opening the picker. Use the sliders, HEX or RGB fields for fine adjustments. Click a key inside the picker to sample its color. Star your favorites. **Cancel** or Escape restores the previous colors. **Apply color** accepts a single edit. Choose **Save** in the profile to keep it.

Click a gradient stop to edit it. Use − and + for two to five stops. Choose a direction or use **Generate colors**. Saturation affects the background. Hand-painted keys keep their colors until you clear them. **Save scene** adds the lighting to **My scenes** for reuse in other profiles of this layout in this browser. Group assignments follow the destination profile. Earlier profiles retain their original lighting until edited. G65 Lite supports firmware effects only.

## Key groups

Hold **Ctrl** and click keys on the layout to add or remove them from a selection. On touchscreens, tap keys one by one. Open **Groups** above the keyboard and click the pencil next to a custom or built-in group.

In the group editor, change the name and click keys to add or remove them without holding Ctrl. For example, click V to extend Space + ZXC to Space + ZXCV. **Cancel** returns to the list without changing the group. **Apply** updates the current profile. Choose **Save** to keep your changes.

Use the trash icon to remove a group from the current profile. **Restore original group** in the editor restores a single built-in group. **Reset groups** in the list restores all built-in names and keys, including deleted groups, and keeps your custom groups. Editing groups leaves actuation, remaps and lighting unchanged.

## Features

- Six starting profiles with per-key actuation, Rapid Trigger, three mapping layers, game groups and JSON import/export.
- Seven case finishes, each with a matching brush palette and twelve styles. Manually picked colors stay fixed. Ripple and Laser react to key presses on the layout. Built-in effects use firmware colors.
- Optional Windows game switching by foreground executable. Auto-write is a separate opt-in and uses saved profiles only.
- Guided tuning, heatmap and live sensor depth. Recording requires consent for each timed session. Browser throttling can cause missed presses.
- Local backup history with up to ten entries, release notifications, Stable and Beta channels, and signed Windows updates.

Keep one Studio window open or minimized for WebHID and automatic switching. Closing it leaves the Rust server in the tray. Choose **Выйти из Studio** to stop the server. Use the same browser profile to share saved profiles between windows. Export important profiles before deleting browser data.

## Layout coverage

| Family | Variants in the editor |
| --- | --- |
| A75 | ANSI, ISO UK, ISO FR, ISO DE, Pro, Ultra, Master |
| G75 | ANSI, JIS |
| G65 | Standard, Lite, M1, M2, M3 |
| G60 | Standard, M1, M2, M3 |
| X60 | Future |

The 19 entries represent layout and firmware variants. Per-key lighting is unavailable on G65 Lite. X60 Future has strip settings. A75 Ultra and Master knob configuration requires firmware 0.63 or newer.

## Development

Rust 1.88+ and a native linker are needed. Windows builds can use the MSVC toolchain and Windows SDK. The site assets are embedded at compile time. The executable accepts `--web` and `--no-browser`. For web-only development, Python 3.8+ serves the same static files without tray integration, installation or game detection.

```sh
cargo test --locked
node --test tests/protocol.mjs
cargo build --release --locked
python server.py
```

Run only one server at a time. To test embedded assets after stopping the server, run `python tools/smoke.py target/release/DrunkDeer-Studio.exe` on Windows. The JavaScript tests use Node 22+ and have no external dependencies. To check the help cards against a running local server, install Python Playwright and its Chromium browser, then run `python tests/help.py`.

See [publishing instructions](PUBLISH.md) and [security notes](SECURITY.md). Original Studio code is distributed under [MIT](LICENSE). See [third-party notices](site/NOTICES.txt) and the [Onest license](site/fonts/Onest-LICENSE.txt). Manufacturer firmware, the Antler application and its artwork are excluded.
