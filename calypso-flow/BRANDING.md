# Branding Guide

Flow supports multiple brand themes. Each brand has its own color palette, logo, spacing and border-radius settings. The active brand is selected at build time via the `VITE_STYLE` environment variable.

## How Branding Works

1. `VITE_STYLE` env var selects the brand name (default: `default`)
2. `tailwind.config.js` reads `VITE_STYLE` and applies the matching color/spacing/radius config
3. Logo is loaded dynamically from `src/assets/brand/{VITE_STYLE}/logo-light.svg` and `logo-dark.svg`
4. If the brand directory is missing, it falls back to `default`

**Important:** `VITE_STYLE` is baked in at build time. Changing it requires rebuilding the app.

## Adding a New Brand

### Step 1: Create Logo Directory

```bash
mkdir src/assets/brand/mybrand
```

Add two SVG logos:
- `src/assets/brand/mybrand/logo-light.svg` -- displayed on light background
- `src/assets/brand/mybrand/logo-dark.svg` -- displayed on dark background

Optionally add `favicon.ico` if your brand needs a custom tab icon.

### Step 2: Add Theme to tailwind.config.js

Open `tailwind.config.js` and add a new key to `stylesConfig`:

```javascript
const stylesConfig = {
  default: { /* ... existing ... */ },

  mybrand: {
    colors: {
      // Base colors
      base: {
        light: "#FFFFFF",
        dark: "#161616",
      },
      gray: {
        light: "#323232",
        dark: "#F5F5F5",
      },
      gray2: {
        light: "#6A6A70",
        dark: "#8D8D93",
      },
      gray3: {
        light: "#A2A2A7",
        dark: "#393939",
      },
      tintedGray: "rgba(128, 128, 128, 0.55)",
      tintedGray2: "rgba(120, 120, 128, 0.2)",
      tintedGray3: "rgba(120, 120, 128, 0.12)",

      // Accent colors (buttons, links, interactive elements)
      accent: {
        DEFAULT: "#007AFF",       // Primary accent
        hover: "#0A66EB",         // Hover state
        active: "#1B59BE",        // Active/pressed state
        darkDefault: "#0A84FF",   // Dark theme primary
        darkHover: "#0070EB",     // Dark theme hover
        darkActive: "#0A84FF",    // Dark theme active
        tinted: {
          DEFAULT: "rgba(0, 122, 255, 0.15)",
          hover: "rgba(10, 102, 235, 0.25)",
          active: "rgba(27, 89, 190, 0.45)",
        },
      },

      // Error colors
      red: {
        DEFAULT: "#FF3B30",
        hover: "#EB271C",
        active: "#D02D24",
        darkDefault: "#FF443A",
        darkHover: "#EB3026",
        darkActive: "#0A84FF",
        tinted: {
          DEFAULT: "rgba(255, 59, 48, 0.15)",
          hover: "rgba(235, 39, 28, 0.25)",
          active: "rgba(208, 45, 36, 0.45)",
        },
      },

      // Success color
      green: "#34C759",

      // Backgrounds
      lightMainBackground: "#F2F2F7",
      darkMainBackground: "#000000",
      lightBackground: "#FFFFFF",
      lightBackgroundBlocks: "#F7F7F8",
      darkBackground: "#181A20",
      darkBackgroundBlocks: "#0E1015",
      darkBorder: "#222226",

      // Text
      lightText: "#232323",
      darkText: "#FFFFFF",
      greyTextColor: "#B5B5B5",
      grayDefault: "#6A6A70",
      grayDefaultSec: "#8D8D93",

      // Brand primary color (used for main buttons, accents)
      defaultBlue: "#1D1ADA",        // <-- Change this to your brand color
      defaultActiveBlue: "#003AD3",  // <-- Darker shade for active state

      // Misc
      whiteDefault: "#E2E2EE",
      whiteMain: "#F2F2F7",
      disabled: "#787880",
      disabledText: "#808080",
      white: "#ffffff",
      stroke: "#E2E2EE",

      logo: {
        light: "#333333",
        dark: "#1FFFFF",
      },
      pageBackground: {
        light: "#F2F7F7",
        dark: "#000000",
      },
    },
    spacing: {
      large: "32px",
      medium: "24px",
      primary: "16px",
      secondary: "12px",
      tertiary: "8px",
      main: "6px",
      quaternary: "4px",
    },
    borderRadius: {
      button: "14px",
      field: "10px",
      main: "8px",
    },
  },
};
```

**Key colors to customize:**
- `defaultBlue` / `defaultActiveBlue` -- main brand color (buttons, highlights)
- `accent.*` -- interactive elements
- `lightMainBackground` / `darkMainBackground` -- page backgrounds
- `darkBackground` / `darkBackgroundBlocks` -- card backgrounds in dark mode

### Step 3: Set Environment Variable

```bash
# In .env
VITE_STYLE=mybrand
```

### Step 4: Build and Test

```bash
# Dev mode
npm run dev

# Production build
npm run build

# Docker
docker build -t payment-page-mybrand .
docker run -p 3000:80 payment-page-mybrand
```

## Minimal Brand (Logos Only)

If you only need custom logos but the default color scheme is fine:

1. Create `src/assets/brand/mybrand/logo-light.svg` and `logo-dark.svg`
2. Set `VITE_STYLE=mybrand`

The tailwind config will fall back to `default` if the key doesn't exist (you may see a build error). To be safe, always add at least a copy of the default config under your brand name.

## Dark/Light Mode

Flow automatically supports dark and light themes:
- Light/dark mode follows the user's system preference (`prefers-color-scheme`)
- Users can toggle it manually via the theme button
- Each color in the config has light/dark variants where applicable
- CSS class `dark` is toggled on `<html>` element

## CI/CD Deployment Per Brand

Each brand deployment needs:
1. A CI/CD variable `FLOW_ENV` containing the full `.env` content for that brand
2. Server variables: `DEPLOY_SERVER`, `DEPLOY_FOLDER`, `SERVICE_NAME`
3. A build+deploy job in `.gitlab-ci.yml`

Example adding a "mybrand" pipeline stage:

```yaml
stages:
  - build_mybrand
  - deploy_mybrand

build-mybrand-job:
  <<: *build_template
  stage: build_mybrand
  script:
    - echo "$FLOW_ENV_MYBRAND" > .env
    - DOCKER_IMAGE="$DOCKER_REGISTRY/$SERVICE_MYBRAND:$CI_COMMIT_REF_NAME-mybrand"
    - docker build --pull -t "$DOCKER_IMAGE" .
    - docker push "$DOCKER_IMAGE"
  only:
    refs:
      - main

deploy-mybrand-job:
  stage: deploy_mybrand
  before_script:
    - eval $(ssh-agent -s)
    - echo "$SSH_PRIVATE_FLOW" | tr -d '\r' | ssh-add -
    - mkdir -p ~/.ssh
    - ssh-keyscan -H "$SERVER_FLOW_MYBRAND" >> ~/.ssh/known_hosts
  script:
    - DOCKER_IMAGE="$DOCKER_REGISTRY/$SERVICE_MYBRAND:$CI_COMMIT_REF_NAME-mybrand"
    - sed -i "s@IMAGE_NAME@$DOCKER_IMAGE@g" docker-compose.yml
    - scp docker-compose.yml "$USER_RUN@$SERVER_FLOW_MYBRAND:$FOLDER/docker-compose.yml"
    - ssh "$USER_RUN@$SERVER_FLOW_MYBRAND" "echo '$DOCKER_PASSWORD' | docker login '$DOCKER_REGISTRY' -u '$DOCKER_USERNAME' --password-stdin && cd '$FOLDER' && docker-compose down && docker-compose pull && docker-compose up -d --force-recreate"
  only:
    refs:
      - main
  tags:
    - shell-run-admin
```

Required GitLab CI/CD variables:
- `FLOW_ENV_MYBRAND` -- full `.env` file content
- `SERVICE_MYBRAND` -- Docker image name
- `SERVER_FLOW_MYBRAND` -- deployment server hostname/IP

## Color Reference

| Token | Used For |
|-------|----------|
| `defaultBlue` | Primary buttons, active states |
| `defaultActiveBlue` | Button hover/active |
| `accent.*` | Links, toggles, interactive highlights |
| `red.*` | Error states, cancel buttons |
| `green` | Success states |
| `lightMainBackground` | Page background (light mode) |
| `darkMainBackground` | Page background (dark mode) |
| `lightBackground` | Card/block background (light) |
| `darkBackground` | Card/block background (dark) |
| `lightText` / `darkText` | Primary text |
| `greyTextColor` | Secondary text |
| `stroke` | Borders, dividers |
