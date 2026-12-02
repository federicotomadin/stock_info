# Stock Landing (React + Vite)

Landing simple para listar acciones y ordenarlas por rendimiento:

- `1D` (ultimo dia de mercado)
- `1M` (aprox. 21 ruedas bursatiles)
- `1Y` (aprox. 252 ruedas bursatiles)

## Requisitos

- Node.js 20+

## Ejecutar en local

```bash
npm install
npm run dev
```

Para mejorar la precision de perfil de empresa (industry, sector, anos operando), copia variables:

```bash
cp .env.example .env
```

y configura `FINNHUB_API_KEY` con una key gratuita de [Finnhub](https://finnhub.io/).

`npm run dev` levanta:

- frontend Vite en `http://localhost:5173`
- API local en `http://localhost:9001`

## Agente + Alpaca paper (sin IB Gateway)

Con `BROKER_PROVIDER=alpaca` y keys de **paper** en `.env`, el agente opera vía REST (deployable en Render/AWS sin Gateway).

```env
BROKER_PROVIDER=alpaca
ALPACA_API_KEY_ID=...
ALPACA_API_SECRET_KEY=...
ALPACA_PAPER=true
AGENT_ENABLED=true
AGENT_ALLOW_LIVE=false
IBKR_ENABLED=false
```

`GET /api/broker/status` y `GET /api/agent/status` muestran `brokerProvider: alpaca` y cuenta paper.

En **producción** (GitHub Pages) no hay pestaña Agente a propósito (`localOnly` en el broker). En
**Render**, con `AGENT_ENABLED=true`, el loop arranca solo (`RENDER=true` o `AGENT_AUTO_START=true`).

Reportes por mail (`AGENT_REPORT_EMAIL` + `RESEND_API_KEY`): resumen **diario** tras el cierre NY y
**semanal** los lunes vía workflow `weekly-agent-report.yml` (P&L, macro %, **top 10 tendencia vs macro**; mismo `NEWSLETTER_CRON_SECRET` que el newsletter).
Las reglas Buffett / noticias / Mr. Market siguen los `AGENT_*` del entorno (por defecto activas).

### Macro régimen (fase 1, solo lectura)

`AGENT_MACRO_REGIME=true` lee `config/macro-watchlist.json` y opcionalmente `MACRO_SIGNAL_*_PROB` (0–100 = % yes).
Ajusta el **ranking** del screener y puede **vetar** sectores (p. ej. tech con recesión alta). No opera contratos Kalshi.
Consulta: `GET /api/agent/macro-regime`.

## Day-trader-skill (complemento del agente)

Incluye el pack [day-trader-skill](https://github.com/jakeschincariol/day-trader-skill) en
`tools/day-trader-skill/` (Python 3.8+, solo stdlib). Sirve para noticias, scanner intradía,
simulación (time machine) y chequeos de riesgo offline. La ejecución automática sigue siendo
el agente IBKR en `server/agent/`.

```bash
node scripts/sync-trader-config.mjs   # alinea trader/config.json con AGENT_* / IBKR_*
npm run trader:test                   # tests offline del pack
```

En Cursor, la skill `stock-info-day-trader` explica cuándo usar cada herramienta respecto
de la meta semanal (`AGENT_WEEKLY_PROFIT_USD`). Opcional: `AGENT_NEWS_VETO=true` en `.env`
para pasar titulares recientes al veto de IA antes de cada entrada.

## Notas

- La API local construye el universo de acciones desde listados publicos de NASDAQ/NYSE y permite navegarlo con busqueda + paginacion.
- Para precio y variaciones, consulta historicos de [Stooq](https://stooq.com/) y calcula `1D`, `1M` y `1Y`.
- Para perfil corporativo, usa Finnhub como fuente primaria (si hay API key) con fallback a Yahoo/Wikipedia/Wikidata.
- En modo manual se permiten hasta 120 tickers por consulta.

## Newsletter semanal (Top 20)

Requiere `DATABASE_URL` configurada (usa las mismas tablas Postgres del screener).

1. Creá una cuenta en [Resend](https://resend.com/) y generá una API key.
2. En Render, seteá `RESEND_API_KEY`, `NEWSLETTER_FROM_EMAIL` (remitente verificado en Resend),
   `NEWSLETTER_CRON_SECRET` (string random) y `SITE_ORIGIN` (dominio público del sitio).
3. En GitHub → Settings → Secrets/Variables, seteá `API_ORIGIN` (URL de la API en Render) y
   `NEWSLETTER_CRON_SECRET` (mismo valor que en Render).
4. El workflow `.github/workflows/weekly-newsletter.yml` dispara el envío todos los lunes
   (`POST /api/newsletter/send-weekly`), o corrélo manualmente desde la pestaña Actions.

