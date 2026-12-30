# River Level Outlook

River level forecasts for 1,957 gauges in England and Wales, up to three days ahead: **[flood.habrt.com](https://flood.habrt.com)**

![River Level Outlook](public/og.png)

This is a hobby project, not a flood warning service. Official warnings are on [GOV.UK](https://check-for-flooding.service.gov.uk) and [Natural Resources Wales](https://naturalresources.wales/flooding).

This repository is the website. The forecasting model and its data pipeline are separate and not published.

## How it works

- Each morning the pipeline writes the day's forecast as JSON to `public/data/v1`, and the site is rebuilt from it. Every page is static.
- Hourly forecasts, issued four times a day, are fetched by the browser from a separate static deployment, so they need no rebuild.
- The browser also reads the Environment Agency's open API for the latest 15-minute levels and the flood messages in force.
- Saved gauges stay in the browser. There are no accounts and no cookies.

Built with Next.js, React, TypeScript and MapLibre GL.

## Run it

Needs Node 22.18 or later.

```bash
npm install
npm run dev     # http://localhost:3000
npm test
npm run build
```

The repository holds one day's forecast as sample data. To load today's:

```bash
for f in latest stations forecast detail river_state skill skill_new; do
  curl -sf "https://flood.habrt.com/data/v1/$f.json" -o "public/data/v1/$f.json"
done
```

## Layout

| Path | Contents |
|---|---|
| `src/app` | Pages |
| `src/components/map` | The map, its panel, search and popups |
| `src/components/gauge` | A gauge's chart, status and levels |
| `src/components/river` | A river's gauges, source to mouth |
| `src/lib` | The rules behind what is shown, free of React and covered by `test` |
| `scripts` | Derived data, basemap tiles and place lookups |
| `public/data/v1` | The forecast, also served as an open JSON feed |

## Licence

The code is under the [MIT licence](LICENSE).

The forecasts are under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/): credit River Level Outlook (flood.habrt.com) and share adaptations under the same terms.

The source data keeps its own terms:

- Environment Agency: levels, flood messages and flood areas. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
- Natural Resources Wales: levels in Wales. Contains Natural Resources Wales information © Natural Resources Wales and Database Right. Open Government Licence v3.0.
- [RiverLevels.uk](https://riverlevels.uk): historical daily levels behind the thresholds of gauges marked provisional, CC BY-SA 2.0 UK.
- Met Office UKV rainfall forecasts: British Crown copyright, the Met Office, CC BY-SA 4.0. NOAA GEFS rainfall forecasts.
- CAMELS-GB (UK Centre for Ecology & Hydrology) and HadUK-Grid (Met Office): Open Government Licence v3.0.
- OS Open Rivers: contains OS data © Crown copyright and database right 2026.
- GeoNames: places and postcode districts, CC BY 4.0.
- Basemap: © OpenStreetMap contributors (ODbL), OpenMapTiles, OpenFreeMap.
