# Emmett: design (approved 2026-12-26)

**Why:** help people feel in control of their computer without being experts, in code a learner can read.

**Screens:** Home (machine facts and suggestions), Profiles (Focus, No Distraction, Performance, Battery Saver),
Free up space, Optimize (settings and startup apps).

**Rules:** confirm before every deletion; never touch Documents, Pictures, Downloads, Desktop, Music or Videos;
save old settings before a profile changes them; show only what this system supports; no fake boost scores.

**Approaches:** Electron (chosen: one language, already-installed Node.js), Tauri/Rust (smaller and lighter, but a
second language and several GB of tools), Flutter (needs Dart). `ui/` is separate from `lib/` so a Tauri move could keep it.

**Not in this version:** accounts, auto-updates, scheduled cleaning.

**Added in 0.2:** editable modes, themes and motion, desktop layout and backgrounds, start options.

**Added in 0.3:** parts you add and remove, Tidy with a browser extension, focus timer, notes, memory, quick actions,
themed title bar, floating menu. Tidy starts off, and minimizes unless the user chooses closing.

**Added in 0.4:** new name (was Poise), Olo the pixel axolotl and the icon made from him, theme and background makers, moving
backgrounds, 13 more parts, more quick actions, 8 translations. Closing the window keeps the app beside the clock only if the user
chose that or a moving background is on. Large files only ever go to the recycle bin.

**Added in 0.5:** a drawn mark and Olo instead of pixels, launcher with keyboard shortcuts, sharing as one checked `.axolio` file, marketplace
(included shelf plus a public GitHub folder, reviewed by pull request, so no server or accounts), PC checkup. The checkup only looks;
it changes what the user ticks, saves the old settings, confirms deletions, gives no scores and says what it could not check.

**Changed in 0.6:** renamed from Axolio to Emmett, "PC care and control". The mark is three setting sliders that form an E, and the avatar
is a small computer whose screen shows the state: eyes when ready, dots while working, a tick when done, an exclamation mark for attention.
Shared files now end in `.emmett`.

**Added in 0.7:** Help (report, feedback, refresh, restart, policies, business details, copy and deletion of all data), a first-start question
about terms, age and online features, and an Emmett Pro page that says "coming soon". Nothing goes online before the person says yes.
Reports are never sent by the app: the person sees the text and sends it. Pro has no price, countdown or waiting list until it exists.
