# AeroShield — Urban Air Quality Assistant

Winter smog hits dense cities hard. When cold air settles under a warm layer aloft—a thermal inversion—car exhaust, residential heating smoke, and industrial haze get trapped right where families walk, commute, and sleep.

**AeroShield** is a GenAI-powered assistant designed to help households and neighborhoods navigate severe winter pollution. Instead of giving vague warnings like *"stay indoors,"* it combines live meteorological/air-quality data, indoor air physics, and **Google Gemini** (`@google/genai`) to generate practical daily routines, low-cost indoor air hacks, sustainable alternatives, and clear explanations of *why* each choice matters.

Live deployment: https://urban-air-quality-seven.vercel.app/

---

## What It Does

### 1. Live Winter Smog & Thermal Inversion Tracking
- Pulls hourly `PM2.5`, `PM10`, `NO₂`, `O₃`, `CO`, `US AQI`, wind speed, temperature, humidity, and **Planetary Boundary Layer (PBL) height** from the keyless Open-Meteo Air Quality & Weather APIs.
- Includes 7 regional winter-smog city presets (**New Delhi / NCR**, **Lahore**, **Salt Lake City**, **Milan / Po Valley**, **Krakow**, **Ulaanbaatar**, and a **London** low-emission baseline) plus custom coordinate support, with seamless offline fallback.
- Highlights both the **Peak Inversion Lockdown Window** (when pollutants pool near street level) and the **Safest Midday Mixing Window** (when solar warming lifts the boundary layer enough for brief cross-ventilation).

### 2. Tailored 24-Hour Low-Emission Routines
- Adapts morning, midday, evening, and overnight guidance to your household size, sensitive members (`children`, `asthma_copd`, `elderly`, `pregnant`, `outdoor_worker`), commute mode, cooking fuel, heating source, and budget tier.
- Pairs every schedule block with an explicit **Direct Impact** explanation and estimated exposure reduction.

### 3. Interactive Indoor Air Quality Lab
- Models how quickly a DIY **Corsi-Rosenthal MERV-13 box**, commercial HEPA purifier, door/window draft sealing, and indoor source control clear fine particulates inside your specific room volume:
  $$C(t) = C_{ss} + (C_0 - C_{ss})e^{-(\lambda_{\text{nat}} + k_{\text{dep}} + \lambda_{\text{filter}})t}$$
- Calculates exact **minutes to reach the WHO 24-hour safe guideline (15 µg/m³)** and flags hidden indoor hazards such as ozone-producing ionizers, incense, and unvented combustion.

### 4. Choice Impact Simulator & Sustainable Alternatives
- Lets families toggle sustainable swaps—like shifting solo rush-hour car trips to transit/carpool, moving gas simmering to electric kettles/induction, replacing solid-fuel hearth heating, and eliminating school-gate idling—to see live changes in:
  - Daily inhaled PM2.5 (`µg/day` and `%` reduction)
  - Cigarette-equivalent risk avoided (`cigarettes/day`)
  - Urban emissions prevented (`g PM2.5`, `g NOx`, and `kg CO₂e` daily & 90-day winter total)
  - Estimated monthly household budget impact

### 5. Community Action Hub
- Estimates collective neighborhood emissions avoided across participating homes, projected local street-level PM2.5 reductions, shared clean-air refuge capacity, and AQI-triggered school recess protocols.

### 6. Conversational GenAI Advisor
- Powered by `@google/genai` with tiered routing (`gemini-3.8-flash` for detailed plans/reasoning and `gemini-3.5-flash-lite` for fast follow-ups), strict JSON schema enforcement, clickable follow-up suggestions, Unicode-normalized prompt-injection filtering, and an automatic physics-informed local synthesizer whenever no API key is configured.

---

## Tech Stack

- **Frontend:** React 19, TypeScript (strict), Vite, self-hosted `@fontsource` fonts, React error boundaries, shared accessible SVG time-series charts with pattern-differentiated legends and toggleable WCAG-compliant HTML data tables
- **Backend & Hosting:** Fastify v5 + Vercel Serverless entrypoint (`api/index.ts`), `@fastify/helmet` (strict CSP, `Permissions-Policy`, COOP, `X-DNS-Prefetch-Control`), `@fastify/rate-limit`, `@fastify/compress`, SSRF-safe bounded JSON upstream reads, Zod v4 `.strict()` validation, and bounded LRU+TTL caching with in-flight coalescing
- **Testing & Quality:** Vitest (`@vitest/coverage-v8` with 95% line / 85% branch minimum thresholds), React Testing Library, `axe-core`, Playwright Chrome + `@axe-core/playwright`, ESLint (`strictTypeChecked`, `jsx-a11y/strict`, `eslint-plugin-security`)

---

## Running Locally

```bash
# Install dependencies
npm install

# Optional: configure Gemini API key (stays strictly server-side)
cp .env.example .env
# Set GEMINI_API_KEY in .env

# Start development server + Vite frontend
npm run dev

# Or build and run the unified production server
npm run build
npm start
```

---

## Verification

Run the full check suite (TypeScript strict checks, ESLint, unit/integration/component tests + coverage, production build, and Chrome E2E + WCAG 2.1 AA accessibility checks):

```bash
npm run verify
```
