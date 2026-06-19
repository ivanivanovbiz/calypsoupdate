# Quick Start

## Prerequisites

- Node.js >= 20
- npm (comes with Node.js)
- Access to the aggregator API

## Setup

```bash
# Clone and enter the project
cd flow

# Install dependencies
npm install

# Create environment config
cp env.example .env
```

## Configure .env

Open `.env` and set at minimum:

```bash
# Your aggregator API URL
VITE_LARAVEL_APP_HOST=https://your-api.example.com/api/v2/orders
```

## Run

```bash
npm run dev
```

Open the URL shown in terminal (usually `http://localhost:5173`).

To test, navigate to `http://localhost:5173/{ORDER_ID}` where `{ORDER_ID}` is a valid order from your aggregator.

## Build for Production

```bash
npm run build
```

Output is in `dist/`. Serve it with any static server (Nginx, `serve`, etc.).

## Docker

```bash
# Build
docker build -t payment-page .

# Run
docker run -p 3000:80 payment-page
```

The app will be available at `http://localhost:3000`.

## How It Works

```
User opens /{ORDER_ID}
       |
   No method? --> Show method selector --> User picks --> Create invoice --> Reload
       |
   Has method --> Show payment form --> User pays & uploads receipt
       |
   Status check --> Poll + WebSocket --> Show result
```

**MainForm.tsx is the brain:**
1. No method -> show method selector
2. Method + pending -> show payment form
3. Any other state -> show status

All other components just display data passed to them.

## Next Steps

- [README.md](README.md) -- full documentation
- [BRANDING.md](BRANDING.md) -- how to add custom brand themes
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) -- API reference
