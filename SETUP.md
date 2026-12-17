# Setup

1. Copy all files into your GitHub profile repository (`[USERNAME]/[USERNAME]`).
2. Edit `profile/config.json` with your details, projects, stack, and links.
3. Optional assets:
   - Place your portrait at `profile/photo.jpg` (otherwise a geometric silhouette is rendered).
   - Place `JetBrainsMono-Regular.ttf` at `profile/fonts/JetBrainsMono-Regular.ttf` to embed a subsetted font inside every SVG.
4. Run locally once to install dependencies, generate `package-lock.json`, and build your cards:

```bash
npm install
npm run render
```

With a GitHub token to pull real stats:

```bash
GITHUB_TOKEN=ghp_your_token npm run build
```

Commit everything including `package-lock.json` and `profile/cards/`. The GitHub Action in `.github/workflows/profile-cards.yml` will refresh the cards daily and whenever you push changes to `profile/` (excluding `profile/cards/`).
