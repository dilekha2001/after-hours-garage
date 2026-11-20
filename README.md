# After Hours Garage

A browser racing game with a customizable 3D garage, three circuits, and a six-event career.

See the [game guide](garage/README.md) for controls, local setup, and Supabase configuration.

## GitHub Pages

Set the repository's Pages source to **GitHub Actions**. The [deployment workflow](.github/workflows/pages.yml) builds and publishes the game on pushes to `main`. Guest mode works without a backend. To enable cloud accounts and leaderboards, configure the Supabase project and set the repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
