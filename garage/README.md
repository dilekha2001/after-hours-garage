# After Hours Garage

Tune a Porsche 911 GT3 or Kestrel P1, challenge three rivals, and earn credits for performance upgrades. Neon Loop is a technical city circuit. Dockside Run has longer straights. Redline Raceway is a permanent circuit with a pit straight, grandstands, and a technical infield.

## Play locally

On Windows, double-click **Launch After Hours Garage.cmd**. It starts Vite and opens the game in your browser. Keep the launcher window open while playing. The ignition sound plays automatically when the browser permits it. Select **Play ignition** during the intro to start the sound manually.

From a terminal, run `npm install` and `npm run dev`. Use `npm run build` to type-check and create the production site in `dist/`. Use `npm run preview` to serve that build locally.

Use the arrow keys or WASD to drive, Space to drift, and R to reset the car to the road. Drag the 3D preview to orbit your car. The 3D garage and races use WebGL when available and switch to a Canvas software renderer when WebGL is unavailable. On a touchscreen, hold the on-screen Gas, Brake, Drift, Left, or Right buttons. Pass through the highlighted checkpoints in order.

## Supabase setup

1. Create a Supabase project and run [the schema](supabase/schema.sql) in its SQL editor.
2. Copy `.env.example` to `.env.local`. Set the project URL and the public anon key. Keep the service role key out of the frontend.
3. Enable email authentication and add the local and deployed app URLs to the project's Auth redirect allowlist. Restart Vite after updating the environment.
4. Sign in using the email link. The first account save starts from the current guest build. Later sign-ins load the account's cloud build.

For an existing Supabase database, apply `supabase/add-redline.sql` to enable Redline leaderboard entries.

Guest saves use browser storage and stay with the browser profile and URL origin. The leaderboard accepts times submitted by the client. A competitive public leaderboard would need server-side race verification.

## Tracks and audio

Open `public/redline.tmj`, `public/neon.tmj`, or `public/dock.tmj` in Tiled. The 3D game builds a smooth road from the Race line object layer. Its first point is the spawn and subsequent points shape the road. Road boundaries and checkpoint positions are derived from that curve.

Three.js renders the garage and races. The Porsche 911 GT3 uses the supplied `porsche-911-gt3-rough.glb` asset. The game ships an optimized copy of the red car at `public/911-gt3.glb` and uses the original separate wheel and livery groups for customization. The Kestrel P1 is procedural. The engine, skid, and crowd cues are synthesized WAV files. Engine playback pitch rises as the car speeds up.

Choose **Solo practice** on the race board to learn a track without a rival or credit payouts. Completed runs can set a personal best for the selected track. Use **Restart** during a run or **Run again** on the results screen.
