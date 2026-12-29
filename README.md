# Two AM · Who’s still awake?

**English** · [简体中文](README.zh-CN.md) · **[Try a solo stay](https://wind127.github.io/two-am/)** · [Leave a Light On · 16s](docs/lights.mp4) · [Mobile view](docs/mobile.png) · [Quick start](#quick-start) · [Invite friends](#invite-friends-to-move-in)

**Want to say good night without waking the group chat?** Give friends on different schedules a pixel apartment building. Leave a message in a rooftop lamp. One neighbor can pick it up within seven days and leave a thank-you for you to find tomorrow.

<p align="center">
  <a href="docs/lights.mp4"><img width="74%" src="docs/apartment.png" alt="A few windows glow on a rainy night. Watch a neighbor pick up a light."></a>
  <a href="docs/lamp.png"><img width="21%" src="docs/lamp.png" alt="Leaving and receiving a rooftop light on a phone. Tap to enlarge."></a>
</p>

The residents, messages, dates and statistics shown here are fictional. [Download the MP4](https://github.com/wind127/two-am/raw/refs/heads/main/docs/lights.mp4) to watch the story offline.

## Quick start

**One-line setup prompt** for a local AI assistant

```text
Run https://github.com/wind127/two-am locally without changing existing rooms, confirm that /healthz on the printed port returns HTTP 200 with ok set to true and give me the apartment URL and backup command.
```

**Want English and Simplified Chinese?** Clone `main` as shown below or [download the main branch ZIP](https://github.com/wind127/two-am/archive/refs/heads/main.zip). The [player language switch](https://github.com/wind127/two-am/commit/40c740b2aa8ae2c6b06dde1e78417de8938275c1) was added after `v4.0.1`. If you use the ZIP, extract it and run `node server.js` in the extracted folder.

[Try the solo preview](https://wind127.github.io/two-am/) to explore the building on your own. For a building with multiple residents, use Git and **Node.js 22.17 or later in the 22.x series**. No npm install is needed. [Back up an existing building](docs/DEPLOY.md) before upgrading and keep its data directory and URL.

```sh
git clone --depth 1 https://github.com/wind127/two-am.git
cd two-am
node server.js
```

1. **Check the service.** Append `/healthz` to the address printed in the terminal. The default [health check](http://127.0.0.1:3000/healthz) returns HTTP 200 and `{"ok":true}` when the server is ready.
2. **Check the move-in screen.** Open [the local apartment](http://127.0.0.1:3000/) on the same port and click **Light Up My Room**. Look for the pet and lamp choices. The health check alone does not create a room.

On Windows you can also double-click `start-two-am.cmd` in the extracted folder.

Keep one instance running. Press Ctrl+C to stop, then run the same command in the same folder to restart. Rooms live in `data/two-am.sqlite`. Your room key is a cookie, so keep the original browser profile and its site data. Run `node scripts/backup.js` with the default settings to make a verified backup and store a copy privately. Test changes with a separate profile and temporary data directory.

**Interface language.** Two AM uses the first Chinese or English entry in your browser’s language list. It displays Simplified Chinese for any Chinese variant and defaults to English if neither is listed. Use **中 / EN** at the top right to choose a language or **Follow browser**. The multiplayer app remembers your choice in this browser. Solo Preview keeps it in the URL fragment. Your notes and messages stay in their original language.

**Sharing with friends.** Once you have permission to deploy externally and have chosen a host and domain, follow the [multiplayer deployment guide](docs/DEPLOY.md) to configure a persistent single process, private persistent storage, an HTTPS reverse proxy and `PUBLIC_ORIGIN`. Build from this checkout for a building with only real residents. Earlier images on GHCR may still include sample rooms.

```sh
docker build -t two-am:local .
docker run -d --name two-am -p 3000:3000 -v two-am-data:/var/lib/two-am two-am:local
```

Shared rooms need a server. Static hosting alone can't keep everyone in the same building.

## Spend your first night

Play two neighbors using two browser windows.

1. In a regular window, click **Light Up My Room**, choose a lamp and adopt a pet. Close the room panel, go to the roof and choose **Leave a Light On** to write a goodnight message. Tap **Leave a Light** to leave it on the roof.
2. Open the same URL in a private window, move into another room and tap **Pick Up a Light**, then **Say Thanks**. Two regular tabs usually share one identity.
3. Back in the first window, refresh and click **Last Night’s Echoes**. If someone else was waiting, the building delivers older lights first.

Even a trial stay saves rooms and interactions locally in `data/` so you can continue after a restart. Use fictional details. Node 22 may print an experimental SQLite warning.

## Your light stays on after you leave

Each night, a resident can leave one message on the roof. Only one neighbor can pick it up within seven days and send back a thank-you. Open **Midnight Radio** to read tonight's question and a random answer. The question changes at 06:00 Beijing time every day. This station is a text exchange. The night radio in the upper right plays music.

When you have unread messages, the roof shows **Last Night’s Echoes**. It collects notes, messages in bottles, stars and thanks. The app displays received lights and radio posts only for the evening. The server keeps a plaintext copy. Keep personal information out of messages. See [lights, submissions and replies](docs/PORCH.md).

<p align="center">
  <img src="docs/moods.png" alt="The apartment's mood map" width="260">
  <img src="docs/radio.png" alt="Tonight's Midnight Radio question" width="260">
  <img src="docs/observation.png" alt="A 2 AM observation poster marked as a simulation" width="260">
</p>

**Who feels the same tonight?** Share your mood to see how many residents feel the same way right now. At 02:00 Beijing time each night the server saves a [2 AM Recap](docs/API.md#两点观察). If fewer than ten residents with lights on have public moods, the summary counts only lights. Open it from the rooftop, mood map or group photo. Press and hold to save the picture, or copy the link to that edition.

## What's keeping you up?

**Mood map.** Six buildings represent missing someone, racing a deadline, staying up late, zoning out, looking forward to something and resting. Choose a building to see whose lights are on and visit their rooms. Preview your choice privately. Once you share it, switching off your light hides it. You can withdraw it anytime.

**Night owl report.** How many nights did you visit in the last seven days? Of the bottles sent in that time, how many did you answer? Save a 960 × 1280 pixel-art card with your room and five counts. It omits nicknames, room numbers and message text. Some devices can open the system share menu directly.

**Letters to your future self.** Write to yourself 7, 30 or 365 days from now. When the letter comes due, return in the same browser for a rooftop reminder. Keep the room cookie. Lost keys can't be reissued. The full multiplayer deployment encrypts future letters at rest. Messages in bottles stay in plaintext.

<p align="center">
  <img src="docs/moods.png" alt="Six mood buildings with live resident counts" width="245">
  <img src="docs/report.png" alt="A Starlight Collector night owl report" width="245">
  <img src="docs/future.png" alt="A letter arriving after seven days" width="245">
</p>

[Night diary and privacy](docs/DIARY.md)

## Visit a neighbor

1. Your window lights up when you're online and goes dark within about half a minute of moving the page into the background or losing the connection. You can also switch it off yourself.
2. Copy the link from **My Room** and open it in another browser or a private window. Visitors can explore and read public notes freely. Knocking and posting require a room. After moving in, visitors return to the same neighbor with their unsent draft. Drafts stay in page memory until sent or the page is reloaded. Both the author and the room owner can remove a note.
3. New buildings start empty. Choose **Visit** to meet neighbors whose lights are on. Existing buildings keep their room numbers and history. Legacy sample rooms stay out of the building and group photos. The radio has three original tracks and starts muted.
4. Choose **Group Photo** to save the current scene as a PNG or pick a date to see the building as it looked at 02:00 Beijing time. Each image covers 20 floors. You can also export a postcard from inside a room.

<p align="center">
  <img src="docs/mobile.png" alt="Two columns of apartment windows on a phone" width="285">
  &nbsp;&nbsp;
  <img src="docs/bottle.png" alt="Writing a letter to someone who's still awake" width="285">
</p>

## Come back tomorrow night

**Messages in bottles.** Once you've moved in, write to a random neighbor whose light is on. If nobody is online, the bottle floats until a neighbor picks it up. Only one person can receive it. They can write back once and send a star. Look under **Sent** for replies.

**Windowsill collection.** Enter your room on your 2nd, 3rd and 7th visiting days to unlock the moon rabbit lamp, cherry tree and star tracker. Days follow Beijing time. Missing a day won't reset your progress.

**Weather outside.** Click the cloud in the upper right to switch between clear skies, drizzle, snow, thunderstorms and meteor showers. Building-wide weather changes every three hours. A personal choice affects only your view and instant photos. The apartment generates the weather without location access.

<p align="center">
  <img src="docs/gifts.png" alt="Windowsill collection on the third day of visits" width="285">
  &nbsp;&nbsp;
  <img src="docs/forecast.png" alt="A meteor shower outside the window" width="285">
</p>

## Invite friends to move in

A local link works only on the same computer. To share a building, run a persistent service at one address with HTTPS, a single Node process and a writable persistent volume. See [Docker Compose and reverse proxy setup](docs/DEPLOY.md) and the [API and data guide](docs/API.md). GitHub hosts the code. GitHub Pages alone can't provide shared state.

- **Room keys** live in browser cookies. If you change devices, clear cookies or let the identity expire, you can't recover the room. Nicknames are nonunique.
- **Public information** includes nicknames, shared moods, rooms, notes and knock counts. Each day at 02:00 Beijing time, the service saves the public room scene and renders the high-resolution picture when someone views it. Historical scenes omit notes and are unaffected by later edits. If the service is offline during that minute, it skips the day.
- **Messages in bottles** keep senders and recipients anonymous to each other. The server and backups store the text in plaintext. Leave out sensitive details. Residents can report or block others. Operators handle reports with [local moderation tools](docs/MODERATION.md).
- **Pilot deployments** suit small groups and communities. Before your first upgrade, back up the database with `node scripts/backup.js`. By default Compose schedules backups on the persistent volume. Keep a copy on another machine, assign moderators and agree on retention periods. See [backup and recovery](docs/METRICS.md#在线备份与恢复演练).

## Evaluate a trial stay

[4.0 handoff](docs/HANDOFF.md) · [Operations console (Chinese only)](docs/OPS.md) · [Sample nightly metrics](docs/night-metrics-demo.html) · [2 AM sample poster](docs/observation.png)

Start with the [pilot plan](docs/PILOT.md). Try inviting 30 people in the first group and enable [limited trial access](docs/TRIAL.md). Expand in stages once the sample is large enough. [Launch copy and videos](docs/LAUNCH.md) are available.

Run `npm run ops` for the [local operations console (Chinese only)](docs/OPS.md), reports and two sets of live metrics. `npm run metrics:night` starts a new night at 06:00 Beijing time and tracks time to move in, interaction and response within 24 hours, returns on the second and seventh nights, and move-ins from shared links. Run `npm run metrics:night-demo` with fictional residents to check the [nightly definitions](docs/NIGHT-METRICS.md).

Run `npm run metrics` for local counts deduplicated by browser. `node scripts/metrics.js --html data/pilot-01.html` creates a new local-only report. Run `npm run metrics:demo` to check the calculation with 420 fictional visitors.

The [metrics guide](docs/METRICS.md) lists seven measures and supporting conversion rates. The reply rate includes every bottle sent at least 168 hours ago, even unclaimed ones. `npm run metrics:pilot` simulates the boundary where every target is just met. Use `METRICS=0` to disable metrics. The metrics tables omit IP addresses and letter text.

## Run the evaluations

~~~sh
npm ci
npx playwright install chromium firefox webkit
npm run evaluate
npm run pilot
npm run solo
~~~

`npm test` covers the server, load, drawing, metrics and recovery. `npm run test:e2e` runs three browser engines. `npm run pilot` uses OpenSSL to verify the reverse proxy, restart and backup restoration in an [isolated HTTPS environment](docs/PILOT-HTTPS.md). `npm run solo` builds and checks the [single-player trial](docs/DIARY.md#单人试住). Browser tests keep real residents' data separate.

[4.0 plan and acceptance checks](docs/PLAN-v4.md) · [Current evaluation](docs/EVALUATION-v4.md) · [3.0 baseline](docs/EVALUATION-v3.md) · [2.0 baseline](docs/EVALUATION-v2.md) · [Original baseline](docs/EVALUATION.md)

## Create the media

Run `node scripts/lights-video.js` to reproduce the [rooftop short](docs/lights.mp4) and [simulated poster](docs/observation.png). Add `--poster` for the poster alone. The short tells a fictional story without using any real rooms or messages.

`node scripts/preview.js` redraws previews, postcards and night owl cards with a separate demo building and an adjustable clock. Then run `node scripts/teaser.js --diary` for the 3.0 diary short. Use `--bottle` for the [bottle short](docs/bottle.mp4), or omit the argument for the [original window-knocking short](docs/night.mp4). Each of the three vertical videos lasts 16 seconds and features the original track *Last Train*. FFmpeg needs libx264 and AAC support. Set `FFMPEG` to specify its path. All residents shown are fictional.

Canvas draws the rooms, residents and skyline pixel by pixel. The bundled font is [Fusion Pixel 12px Proportional SC](https://github.com/TakWolf/fusion-pixel-font) from `@fontsource/fusion-pixel-12px-proportional-sc` 5.3.1. The opening screen uses a subset renamed Night Tenants. Both are distributed under the [SIL Open Font License 1.1](docs/OFL.txt). After changing fixed interface text, use Python with fontTools to run `python -B -X utf8 scripts/type.py` and rebuild the subset. System fonts supply missing glyphs in visitor input.
