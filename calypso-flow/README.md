# Flow - Payment Page

Payment page SPA for the aggregator platform. The customer opens a link with an order ID, chooses a payment method, receives requisites, uploads a receipt and waits for confirmation.

## Tech Stack

- **React 18** + TypeScript
- **Vite 7** (build tool)
- **Redux Toolkit** (state management)
- **TailwindCSS 3** (styling, theme-per-brand via `VITE_STYLE`)
- **i18next** (8 languages: ru, en, kz, uz, tr, az, es, ko)
- **Laravel Echo + Pusher** (real-time status updates via WebSocket)
- **Docker + Nginx** (production deployment)

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp env.example .env
# Edit .env: set VITE_LARAVEL_APP_HOST to your aggregator API

# 3. Run dev server
npm run dev
# Opens on http://localhost:5173
```

## Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | TypeScript check + production build |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Run ESLint |
| `npm run start` | Preview on 0.0.0.0:3000 |
| `npm run serve` | Serve dist/ via `serve` package |

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_LARAVEL_APP_HOST` | Yes | Aggregator API base URL (e.g. `https://api.example.com/api/v2/orders`) |
| `VITE_STYLE` | No | Brand theme name (default: `default`). Must match key in `tailwind.config.js` and directory in `src/assets/brand/` |
| `VITE_PUSHER_APP_KEY` | No | Soketi/Pusher app key for WebSocket |
| `VITE_PUSHER_HOST` | No | WebSocket server host |
| `VITE_PUSHER_PORT` | No | WebSocket server port |
| `VITE_PUSHER_SCHEME` | No | `https` or `http` |
| `VITE_PUSHER_CLUSTER` | No | Pusher cluster |
| `VITE_PUSHER_DEBUG` | No | Enable WebSocket debug logs |
| `VITE_GA_ID` | No | Google Analytics ID |
| `VITE_YM_ID` | No | Yandex Metrika ID |
| `VITE_SHOW_LOGO` | No | Show brand logo (`true`/`false`) |
| `VITE_SHOW_TROUBLE_COMPONENT` | No | Show support block |
| `VITE_SHOW_VIDEO_INSTRUCTION` | No | Show video instruction button |

## Project Structure

```
flow/
├── src/
│   ├── App.tsx                     # Router & app shell
│   ├── main.tsx                    # React entry point
│   ├── i18n.ts                     # i18next configuration
│   ├── echo.ts                     # Laravel Echo (WebSocket) setup
│   ├── index.css                   # Global styles, fonts
│   ├── assets/
│   │   └── brand/
│   │       └── default/            # Brand logos (logo-light.svg, logo-dark.svg)
│   ├── components/
│   │   ├── MainForm/               # Core logic: decides what to show
│   │   ├── PaymentMethodSelector/  # Payment method selection grid
│   │   ├── PaymentForm/            # Payment form with requisites
│   │   ├── TransactionStatus/      # Status display (success, fail, etc.)
│   │   ├── Details/                # Requisite details for payment
│   │   ├── ImageUploader/          # Receipt upload
│   │   ├── AppHeader/              # Header with dynamic logo
│   │   ├── Footer/                 # Footer with dynamic logo
│   │   └── ...                     # 30+ other components
│   ├── providers/
│   │   └── ThemeProvider.tsx        # Dark/light mode toggle
│   ├── hooks/                       # Custom React hooks
│   ├── store/
│   │   └── slices/                  # Redux: transactionSlice, uploadSlice, uiSlice
│   ├── services/
│   │   └── api.ts                   # API client (Axios)
│   ├── lib/
│   │   └── deeplinks/               # Bank deeplink configurations
│   ├── types/
│   │   └── index.ts                 # TypeScript interfaces
│   ├── utils/                       # Helpers (currency, payer)
│   └── ui/                          # Reusable UI primitives
├── public/
│   └── locales/                     # Translation files (ru, en, kz, uz, tr, az, es, ko)
├── tailwind.config.js               # Theme definitions per brand
├── vite.config.ts                   # Vite config (React, SVGR)
├── Dockerfile                       # Multi-stage: Node build + Nginx serve
├── docker-compose.yml               # Container orchestration
├── nginx.conf                       # SPA routing, gzip, caching
├── .gitlab-ci.yml                   # CI/CD pipeline
└── env.example                      # Environment template
```

## How It Works

```
Customer opens /{ORDER_ID}
        |
        v
   Load order data (GET /api/v2/orders/{id})
        |
        v
   Has payment method?
   NO --> Show PaymentMethodSelector
            |
            v
         User picks method --> POST /payments --> reload
   YES --> Show PaymentForm
            |
            v
         User uploads receipt --> PATCH /{id}
            |
            v
         User confirms --> PATCH /{id}/status
            |
            v
         Status = "in_check"
            |
            v
         Poll every 30s + WebSocket
            |
            v
         Show result (success / failed / expired / canceled)
```

### Core Logic (MainForm.tsx)

```typescript
if (!orderData.method) {
  return <PaymentMethodSelector />;  // No method yet
}
if (orderData.state === "pending") {
  return <PaymentForm />;            // Waiting for payment
}
return <TransactionStatus />;        // Show final status
```

### Order States

| State | What is shown |
|-------|---------------|
| `pending` | Payment form or method selection |
| `in_check` | Loading (being verified) |
| `success` / `finished` | Success page |
| `failed` | Error page |
| `canceled` | Cancelled page |
| `expired` | Expired page |
| `dispute` | Dispute page |

## API

Base URL is configured via `VITE_LARAVEL_APP_HOST`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/{orderId}` | Get order data |
| GET | `/{orderId}/methods` | List available payment methods |
| POST | `/{orderId}/payments` | Create invoice for selected method |
| PATCH | `/{orderId}` | Upload receipt file |
| PATCH | `/{orderId}/status` | Update order status |

See [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for full details.

## Docker Deployment

```bash
# Build image
docker build -t payment-page .

# Run with default theme
docker run -p 3000:80 payment-page

# Run with custom brand theme
# (set VITE_STYLE in .env BEFORE building the image)
echo "VITE_STYLE=mybrand" >> .env
docker build -t payment-page-mybrand .
docker run -p 3000:80 payment-page-mybrand
```

The Docker image is a two-stage build:
1. **Builder** (Node 22): `npm ci` + `npm run build` -> produces `dist/`
2. **Runtime** (Nginx 1.27-alpine): serves `dist/` on port 80

Important: `VITE_STYLE` and all `VITE_*` variables are baked into the build at compile time. You must rebuild the Docker image when changing theme or API URL.

## Branding

Flow supports multiple brand themes (colors, logos, spacing). See [BRANDING.md](BRANDING.md) for how to add your own brand.

## Internationalization

Translations are in `public/locales/{lang}/translation.json`. Supported: `ru`, `en`, `kz`, `uz`, `tr`, `az`, `es`, `ko`.

To add a new language:
1. Create `public/locales/{code}/translation.json`
2. Copy structure from `public/locales/en/translation.json`
3. Translate all keys

Language is auto-detected from browser, stored in `localStorage` key `i18nextLng`, falls back to English.

## Development Notes

- Theme (dark/light) follows system `prefers-color-scheme` and can be toggled via `ThemeProvider`
- Logo is loaded dynamically from `src/assets/brand/{VITE_STYLE}/logo-{light|dark}.svg`
- WebSocket provides real-time status updates; polling is the fallback (30s interval)
- All API calls go through `src/services/api.ts`
- State management: Redux Toolkit slices in `src/store/slices/`
- Bank deeplinks for mobile apps are configured in `src/lib/deeplinks/`
