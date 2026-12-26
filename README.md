# Emmett

<img src="assets/logo.svg" width="96" alt="The Emmett mark: three setting sliders that form an E">

**PC care and control.** Find what slows your computer down, clean it up, and set it up your way. Modes, storage cleanup, living backgrounds and settings that fit the machine it runs on.

![Emmett](docs/screenshots/home.png)

| Command | What it does |
|---|---|
| `npm install` | Downloads what Emmett needs |
| `npm start` | Runs the app |
| `npm test` | Tests the system code on temporary files |
| `npm run icons` | Rebuilds the icons after you edit the mark in `ui/brand.js` |
| `npm run package` | Builds the app for the system you are on, in `dist/` |

Run `npm run package` on a Mac for the Mac app and on Linux for the Linux app. Only Windows has been tested so far.

## Where things are

- `main.js` opens the window and answers requests from the page
- `preload.js` lists the only things the page may ask for
- `ui/` is the page: ordinary HTML, CSS and JavaScript
- `lib/cleaner.js` finds and deletes junk files
- `ui/shell.js` has the menu and the list of parts, and `ui/parts.js` has most of their screens
- `ui/themes.css` has the themes, and `ui/backgrounds.js` draws the backgrounds
- `ui/makers.js` has the theme and background makers
- `ui/extras.js` has the smaller tools, and `ui/tools.js` does their calculations
- `ui/brand.js` draws the mark and the avatar, `ui/brand.css` has its moods, and `ui/buddy.js` decides which one shows
- `ui/share.js` has the marketplace, sharing, launcher and checkup screens, and `ui/launch.js` does the searching
- `ui/help.js` has Help, Emmett Pro, the policies and the first questions
- `lib/share.js` writes and checks shared files, and `lib/market.js` reads the marketplace
- `lib/checkup.js` looks for problems and makes the improvements you choose
- `lib/apps.js` finds and opens installed apps
- `lib/live.js` puts a moving background behind the desktop icons
- `lib/bigfiles.js` finds large files
- `lib/words.js` loads the languages
- `lib/settings.js` has the settings for each system
- `lib/profiles.js` has the profiles, and saves and restores old settings
- `lib/wallpaper.js` changes the desktop background and can put the old one back
- `lib/tidy.js` decides which unused windows to put away, and `lib/screen.js` does it on each system
- `lib/native.js` talks to Windows for things the registry cannot do
- `lib/actions.js` has the quick actions
- `lib/startup.js` pauses startup apps
- `lib/signin.js` opens Emmett when you sign in
- `lib/prefs.js` lists every preference and what values it allows

## Add or improve a language

Copy a file in `locales/` and give it the two-letter code of your language, such as `sv.json`. Keep the English on the left,
translate the right side, and keep marks like `{0}`. The language appears in Settings by itself. The translations so far have not been checked
by native speakers, and most Mac and Linux texts are still in English.

## Marketplace

A shared setup is one `.emmett` file: plain JSON with looks, backgrounds, modes and shortcuts. It cannot hold programs, and
`lib/share.js` drops everything it does not know. The files in `market/` come with the app.

To open a community shelf, put this project on GitHub as a public repository and write its address in `package.json`, for example
`"market": "name/repository"`. People then press "Share with everyone" in the app, which opens GitHub with their file copied, and send
a pull request that adds it to `market/`. Look at each file before you accept it. Everyone sees it the next time they open the Marketplace.

## Before you publish

The policies in `legal/` are drafts that describe what the app does today. They are not legal advice, so have someone who knows the law
in your country read them. Then:

1. Fill in `legal/business.json`: name, address, country, email, and a registration number if you have one. Until then the app marks its policies as drafts
2. Change a policy whenever the app starts to store, send or sell something new, and update its date
3. If the change matters to people, raise `TERMS` in `ui/help.js`, so everyone is asked again

Online features stay off until the person allows them. A new feature that goes online must check `prefs.all().online` first.

## Tab extension

`browser-extension/` closes or sleeps unused browser tabs in Chrome, Edge and Brave. Open your browser's extensions page,
turn on Developer mode, choose "Load unpacked" and pick the folder. It stays off until you switch it on in its popup.

Good first changes: copy a theme in `ui/themes.css`, or edit the `PROFILES` list at the top of `lib/profiles.js`.

## Licence

Emmett is free software under the [GNU General Public License, version 3](LICENSE). You may use, study, change and share it. If you share
a changed version, share its code under the same licence.
