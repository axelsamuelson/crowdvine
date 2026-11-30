# Analytics overview time series

The chart is the real `TimeseriesChart` used on `/admin/analytics`. These shots are from the dev-only fixture `/dev/analytics-timeseries` (same component, sample series) because the admin route requires a platform-admin session. The fixture returns 404 in production.

Day grain, 1–28 nov 2026. Sessioner is selected. Release annotations start hidden. The last segment is dashed because 28 nov is still in progress. The dashed gray line is the previous period.

## Screenshots (1440)

| Theme | File |
| --- | --- |
| Light | `overview-1440-light.png` |
| Dark | `overview-1440-dark.png` |

## Checked on the rendered chart

- Card: white / `#0F0F12`, border gray-200 / `#1F1F23`
- Primary line: gray-900 / white. Previous line: gray-400 / zinc-600, dashed
- Daily dots: gray-300 / zinc-700. Moving average starts on day 7
- Active measure and Kampanj use the admin tab pill. Release stays inactive
