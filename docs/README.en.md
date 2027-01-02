# First connection in Keyboard Studio

Use a USB data cable, click Connect and allow access in Chrome or Edge. On the next launch Studio can reopen a single authorized keyboard. Settings at the top right include language, theme and reconnection. Key test shows the last key only while the test window is active.

**Experimental devices** have been tested with simulated USB responses. Back up the current settings in the vendor app, then close it. Check the layout before saving. Save scene keeps a local copy. Save to keyboard writes to the device after confirmation.

- ZET Blade K180, Blade Optical and ARDOR Immortality K210 support lighting effects and per-key colors. Check the result on your keyboard.
- CIDOO V65 V3 and ABM066 support ordinary key assignments and, on compatible firmware, effect and brightness.
- Dark Project ALU87A/B and One 87 support lighting, individual colors and basic key mapping. Macros, hardware profile switching, Snap Tap and firmware updates still require the vendor software.

If Blade or Immortality [does not reply in time](screenshots/en/zet-timeout.png), reconnect the cable and click Connect. If the revision is unrecognized, use Request a model to review USB details.

## DrunkDeer editor

For offline editing, select DrunkDeer editor. Click the Keyboard Studio logo to return home. Some screenshots below show the previous name.

[Download for Windows](https://github.com/bluntvicky/DrunkDeer-Studio/releases/download/v5.0.0-beta.5/DrunkDeer-Studio-Setup-x64.exe) · [Руководство на русском](README.ru.md) · [Ask for help](https://github.com/bluntvicky/DrunkDeer-Studio/issues/new/choose)

Studio is an independent fan project, unaffiliated with DrunkDeer. Choose Russian, English or [Simplified Chinese](README.zh-CN.md) under **Settings → Language**.

**First time here?** Before connecting in Studio, choose your model and open Lighting. Select a key on the diagram and choose a color. Hold Ctrl and click more keys to give them the same color.

Back up your current settings in [Antler](https://drunkdeer-antler.com/drunk/index.html) and close it before connecting. Check the entire profile before you click **Save**. With the keyboard connected, Save writes other settings too, even if you only previewed lighting.

![Lighting for a game profile on the A75](screenshots/en/studio.png)

## Install Studio on Windows

On Windows 10 or 11 x64, run the [installer](https://github.com/bluntvicky/DrunkDeer-Studio/releases/download/v5.0.0-beta.5/DrunkDeer-Studio-Setup-x64.exe). On **Additional options**, choose a desktop shortcut, a Start menu shortcut, both or neither. Both boxes start checked. Starting at sign-in is optional and off by default. You can install for your account without administrator rights.

**Already using Studio?** Right-click its icon next to the clock, choose **Quit**, then run the installer in your existing folder. This lets you change your shortcuts and updates the uninstaller. An in-app update replaces the app itself and leaves your shortcuts alone.

To try Studio without installing, extract the [portable ZIP](https://github.com/bluntvicky/DrunkDeer-Studio/releases/download/v5.0.0-beta.5/DrunkDeer-Studio-Portable-x64.zip) into a folder you own and open `DrunkDeer-Studio.exe`. Download from the project's releases page. The files don't have a Windows Authenticode certificate.

### Choose what happens at sign-in

Open **Settings → System**. Windows saves the changes immediately for your account.

![Windows preferences in the dark theme](screenshots/en/windows.png)

- **Start with Windows** opens Studio each time you sign in.
- **Start in the tray without opening the browser** keeps only the icon and local server running at sign-in. Open the editor to connect the keyboard, check for updates and start game switching.
- **Start minimized** becomes available when you turn on startup. The window loads and minimizes so game switching can work. You may briefly see it open.
- **Keep Studio in the tray on close** keeps the local server and tray icon running after you close the editor. Switch this off if you want the close button in the standalone window to quit Studio.

**Minimize the editor for full game profiles.** Closing it normally ends switching. For sensitivity, Rapid Trigger and main lighting, try [Play without the editor](#tray-games).

Prefer a tab? Open [your local Studio page](http://127.0.0.1:17876/) in Chrome or Edge while Studio is running. Use the same browser and browser profile to see your saved settings. Keep just one editor connected to USB.

## Connect your keyboard

1. Back up your keyboard settings in [Antler](https://drunkdeer-antler.com/drunk/index.html), then close Antler and other configurators.
2. Click **Connect**, pick your keyboard in the browser dialog and check the model. For the A75 ISO, confirm the country.
3. Pick your case color to see matching palettes. Studio remembers it for that model in this browser. **Ask me later** brings the question back next time. To change it, go to **Lighting → Case** and choose **Save**.

| Keyboard | Layouts and firmware variants in the editor |
| --- | --- |
| A75 | ANSI, ISO UK, ISO FR, ISO DE, Pro, Ultra, Master |
| G75 | ANSI, JIS |
| G65 | Standard, Lite, M1, M2, M3 |
| G60 | Standard, M1, M2, M3 |
| X60 | Future |

> Hardware support is experimental. Automated tests use simulated USB responses. Studio opens a local profile. Its thresholds may differ from the keyboard’s current settings. Each section you write replaces that section across the entire keyboard, even if you've selected just one key. Try lighting alone first.

## Make a preset your own

In **MOBA**, QWER, Space, ZXC and D/F start at 0.8 mm. Numbers 1–6 start at 0.9 mm. If you keep hitting Space by mistake, select it under **Sensitivity** and raise its threshold a little. You now need to press it a bit further. Try guided tuning on up to 16 selected keys to find a comfortable setting.

**Save** applies the profile to the connected keyboard and keeps it in the current preset, even with live mode off. Without a keyboard it saves on this computer. A dot marks the presets you've customized. Each layout has its own profiles.

**Switching profiles with a draft.** When you switch from the list, a menu or Alt+Shift+1–6, Studio asks what to do with your changes. [**Save on this PC**](screenshots/en/profile-draft.png) updates the profile in this browser and opens the next one without writing to the keyboard, even when connected. **Discard** drops the edits and switches profiles. **Stay** or Esc keeps your draft and undo history. Importing JSON while editing adds a profile to the list and keeps your draft open.

**Two tabs.** You can save changes to different DrunkDeer profiles in the same browser profile. If another tab changes or deletes the same profile, Studio keeps your draft open. Choose [**Save draft as a copy on this PC**](screenshots/en/profile-conflict.png) to keep both versions, or export the draft as JSON. Choose **Discard draft and reload from this PC** only if you no longer need the draft. This option is hidden during live mode and pending recovery. Saving a copy leaves changes already sent over USB in place.

| What you want to do | How to do it |
| --- | --- |
| Undo the latest edits | **Discard changes** returns to the last saved version. |
| Try a variation | Choose **⋯ → Save as a copy**. This includes pending edits in the open profile. |
| Move a profile to a different computer | Choose **⋯ → Export**. The JSON file also includes pending edits in the open profile. |
| Start over | Confirm **⋯ → Restore original settings**. This clears your edits and custom groups in that preset. Other profiles, scenes, case finish and game rules stay as they were. Live mode applies the enabled sections of the open profile immediately. |

### Add V to Space + ZXC

On the main layout, **hold Ctrl and click** to select several keys. On a touchscreen, tap keys one by one.

Open **Groups** above the keyboard and click the pencil next to Space + ZXC. In the group editor, just click V. Click again to remove it. Rename the group to Space + ZXCV, click **Apply**, then **Save** in the profile.

The trash icon removes a group from the current profile. **Restore original group** brings back one built-in group. **Reset groups** brings back all built-in groups, including deleted ones, and keeps your custom groups. Editing a group leaves sensitivity, remaps and lighting alone.

## Try a lighting style

Each of the sixteen styles has palettes for seven case finishes. Click a key on the layout to try the Ripple and Laser effects. Their colors come from the firmware.

Select a swatch below the layout to start painting. Drag to paint several keys. Ctrl+Z undoes one stroke. The eraser reveals the scene underneath. The eyedropper samples a key and switches back to the brush. Pick a swatch and click **Edit color #** to customize it. **Reset palette** leaves painted keys alone.

1. Select keys or a group and open **Selection color · RGB**. Drag across the color field to watch the layout change. To see the effect on the keyboard too, turn on **Live mode** with **Lighting** selected before opening the picker.
2. Click a key inside the picker to sample its color, type a HEX value or enter RGB values from 0 to 255. Star a color to keep it handy.
3. **Apply color** keeps this edit in your draft. **Cancel** or Escape restores the previous color. Click **Save** in the profile to keep the result.

For a gradient, choose a direction and click a color stop to edit it. Use − and + for two to five stops, or try **Generate colors**. Saturation changes the background. Hand-painted keys keep their colors until you clear them.

Choose **Save as new** to reuse the lighting. **Update scene** replaces the selected library entry. For a built-in scene, **Restore original** restores that model and case color. Your other profiles keep their saved colors. Open another profile for this layout and pick the scene in **My scenes**. The new profile keeps its own groups. Individual colors follow the key positions.

## Keep bindings across profiles

In **Remap**, enable **All profiles** and save. This shares the main layer, Fn, Fn2 and dial across this layout, including new profiles. Select an entry under **Shared bindings** to edit it. Turn sharing off and save to restore each profile’s own bindings. **Apply on auto-switch** controls writes when a game switches profiles. It requires permission to write during automatic switching.

On A75 models, **Set up Fn** fills unused Fn + F7–F12 media shortcuts in Studio. Bindings set only on the keyboard may be invisible to Studio. Save them in the original app before writing. Live mode applies changes immediately when bindings are included.

## Keyboard details

Open **Settings → Keyboard details**. Turn off Live mode, finish any tests and click **Read** for a single experimental, read-only request.

- A75 Ultra and Master (firmware 0.33+) and X60 Future can request per-key actuation and Rapid Trigger values.
- A75 Ultra, Master, X60 Future, G65 M1/M2/M3 and G60 M1 can request an RGB snapshot and active effect parameters in firmware units. Colors may change during an animation. The effect catalog lists adjustable parameters. Factory defaults are unavailable.
- **Sent by Studio** shows the last successful transmission during this connection, including on the standard A75. Only **From keyboard** contains fresh USB readings. Disconnecting clears the transmission history.

USB tests used simulated replies. Partial readings are discarded. Download JSON for comparison and use profile export for backups.

G65 Lite supports firmware effects only. X60 Future has a light strip. A75 Ultra and Master knob settings require firmware 0.63 or later.

## Preview changes on the keyboard

**Save** applies sensitivity and lighting, plus configured remaps, modes and supported knob settings. Writing bindings replaces all three layers. Check Fn and Fn2 as well. If USB fails, your draft stays available. Some commands may have reached the keyboard, so check the result after reconnecting.

After connecting, open **Live mode** next to **Save**. Start with **Lighting** alone and check which profile you'll return to. Confirming immediately applies the selected sections to the whole keyboard. You can now watch your changes as you drag the sliders. Automatic game switching pauses during preview.

- **Happy with the result?** Save it. This also applies sections you left out of the preview. If you only wanted to preview lighting, discard changes before leaving.
- **Changed your mind?** Choose **Discard changes**, turn off live mode or disconnect with the Studio button to restore the saved Studio settings. Before switching profiles, save any changes you want to keep and turn off live mode.
- **Lost the connection?** Reconnect the same keyboard in the same browser and choose **Restore settings**. Check the physical keyboard yourself. Two devices may share a model and firmware version. On X60, undoing a strip preview turns the strip off if the saved profile had no strip mode.

**Save or discard before closing.** Firmware may store changes immediately. Unplugging halfway through a write can leave partial changes. A closed window can't send the commands to undo them.

## Check key travel and switch profiles by game

**Travel monitor.** Under **Sensitivity**, select a key and start **Travel monitor**. With your permission it shows current and peak depth, the threshold and estimated Rapid Trigger transitions for five minutes. Firmware can behave differently. For a group, Studio shows the deepest current press. The monitor pauses outside the focused window and stops when you switch Studio tabs.

**Help cards.** Hover over a **?** or focus it with Tab. Click, tap or press Enter to pin it. Escape closes it. Replay a Rapid Trigger example with the circular arrow. Reduced motion shows a still illustration. The examples use sample values and leave the keyboard alone.

**RT Plus.** In **Modes**, compare Last Win and RDT in the help card. Choose a mode, Ctrl-click two keys and click **Add**. Turning RT Plus off hides up to five saved pairs. On a standard A75, enable both **Remap** and **Modes** to write RT Plus. Check the primary layer and your game's rules first. RDT thresholds vary by model. In high precision mode with RT on, zero travel may be encoded as 0.01 mm. Turbo turns off RT Plus and sensor monitoring and limits lighting.

### Keep your game profile on a second monitor

<a id="tray-games"></a>
**Play without the editor** is experimental on compatible DrunkDeer devices in Windows. Back up your settings first. Connect one keyboard, save changes, finish tests and turn off Live mode. Enable **Keep Studio in the tray on close**, game switching and automatic writes. Choose your usual profile, set up your rules, then select **Play without the editor** and confirm in Windows. You can close the browser when the tray page appears.

Sensitivity, standard Rapid Trigger and main lighting enabled for games can switch in the tray. Assignments, knob settings and side lighting stay unchanged. Keep the editor minimized for those, Turbo, RT Plus or diagnostics. Pause with the tray icon. Reconnecting in the editor or quitting Studio ends the session. Start it again after restarting Windows. Wait for the previous profile to return before quitting. Keyboard firmware may retain changes. Tray writes have been tested with simulators.

In **Game switching**, link the game executable to a saved profile and enable **Keep the profile until the game closes**. Wait for the game to activate once. You can now minimize it or use another display. Studio keeps the first game profile until that process ends, even when another game opens. Pick the actual game executable, since launchers can keep running after you quit a game.

Leave this option off to follow the foreground window as before. Restoring the previous profile and writing automatically to USB have separate switches. In the tray, **Pause profile switching** also ends the current measurement. You can start a new one after resuming. In game-only tests, switching away pauses measurement even when the profile stays active.

**Diagnostics.** Select a key to see its current travel, peak travel and profile threshold. Choose where to measure and set a duration from 5 to 120 minutes. Studio asks for consent each time. The all-apps option includes activity in other windows. Stop before typing passwords. A minimized browser may miss fast presses.

## Update, back up or uninstall

Click the version in the sidebar to check for updates, choose Stable or Beta, or enable daily checks. Save your changes, end diagnostics, quit the game and close extra Studio windows before confirming a restart. Startup preferences carry over. To go back, open **Updates** or run the file ending in `.previous.exe`.

**Settings → Backups** holds up to ten local snapshots. Restoring one turns off writing and game switching. Export important profiles as JSON before clearing browser data. Clearing it also removes the snapshots.

Save your draft and close other Studio editors first. In Chrome or Edge with Web Locks, Studio checks the backup and temporarily keeps the previous data in this browser. If interrupted, reopen Studio in the same browser profile. A successful restore adds a “Before restore” snapshot. On a [storage error](screenshots/en/backup-error.png), export important profiles as JSON. Restoring DrunkDeer data leaves scenes for other brands in place.

To remove Studio, quit through the tray icon and uninstall from Windows Settings. The uninstaller included with Setup 3.3.1 and later removes the shortcuts it created and the startup entry. For portable copies or older installers, turn off startup before deleting Studio.

For the web interface alone, run `python tools/server.py`. Chrome and Edge support WebHID. The Windows executable adds game detection, sign-in preferences, the tray icon and in-app installation of updates.

[Privacy](PRIVACY.md) · [Security](../SECURITY.md) · [Project home](../README.md)
