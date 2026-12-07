# kiosko-plugin-weather

Weather from Open-Meteo, shared with every widget, and a forecast card; the sun and the moon, worked out on this computer.

A plugin for [Kiosko](https://github.com/kiosko-lcd/kiosko), the widget mosaic for small USB LCD panels.

![Weather forecast](docs/forecast.png)

## Install

In Kiosko, **Plugins → Install from npm** → `kiosko-plugin-weather`, then restart Kiosko. Or from a terminal:

```sh
npm install --prefix ~/.config/kiosko/plugins kiosko-plugin-weather
```

(macOS: `~/Library/Application Support/Kiosko/plugins`, Windows: `%APPDATA%\Kiosko\plugins`.)

## Requirements

- Your location in Kiosko → Settings (Open-Meteo, no key needed).

## What it does on your machine

- **Internet**: contacts `api.open-meteo.com`, for the forecast only. The sun and the moon are worked out on the computer, with no network.

## Widgets

### Weather forecast — `weather/forecast`

Temperature and sky now, the next hours (temperature curve and rain) and days, and the moon when there is room.

![Weather forecast](docs/forecast.png)

Uses: `weather/current`.

| Option | Type | Default | |
|---|---|---|---|
| `hours` | number | `12` | Next hours. How far ahead the hourly chart goes, as many hours as fit. 0 hides it. |
| `hourStep` | number | `1` | One column every. 2 or 3 fit a whole day in a narrow tile. |
| `days` | number | `3` | Next days. Today included, as many as fit. 0 hides them. |
| `showMoon` | boolean | `true` | Moon phase. Only on wide tiles. |
| `showDetails` | boolean | `false` | Feels like, humidity and wind. Under the temperature, when there is room. |

### Sun — `weather/sun`

The sun's day at your place: its arc from midnight to midnight with the golden hours and where it is now, sunrise and sunset big, how long until the next one, and the length of the day against yesterday and the last solstice. Worked out on this computer, no internet.

![Sun](docs/sun.png)

![Sun, on a 1920×462 bar](docs/sun-bar.png)

| | | |
|---|---|---|
| ![Small tile](docs/sun-small.png) | ![Shanghai, in Chinese](docs/sun-zh.png) | ![Polar night in Tromsø](docs/sun-polar-night.png) |

![Sun, on a Kindle](docs/sun-kindle.png)

The golden hour is the sun between 6° above and 4° below the horizon. In the Arctic and the Antarctic it says *Polar night* or *Midnight sun* when the sun does not rise or set. The countdown turns amber in the last hour.

| Option | Type | Default | |
|---|---|---|---|
| `showGolden` | boolean | `true` | Golden hours. The sun low and warm, from 6° above the horizon to 4° below: on the arc in amber, and the next one in a line. |
| `showDaylight` | boolean | `true` | Length of the day. How long the sun is up, and the light gained or lost since yesterday and since the last solstice. |
| `latitude` | number | `0` | Latitude. Leave latitude and longitude at 0 to use the place in Settings. |
| `longitude` | number | `0` | Longitude |
| `placeName` | string | `""` | Place name. Empty: the one in Settings. |

### Moon — `weather/moon`

The moon at your place: its phase as it looks, how much is lit, when it next rises and sets, and the dates of the next new, first quarter, full and last quarter. Worked out on this computer, no internet.

![Moon](docs/moon.png)

![Moon, on a 1920×462 bar](docs/moon-bar.png)

| | |
|---|---|
| ![Small tile](docs/moon-small.png) | ![Taipei, on a Kindle, in Chinese](docs/moon-kindle.png) |

South of the equator the moon is drawn lit from the other side, as it looks there. On light themes (paper, a Kindle) the dark part is the one painted, as in printed calendars: a full moon is an empty circle. A time alone is the next one; *tomorrow* is said when it is a day or more away.

| Option | Type | Default | |
|---|---|---|---|
| `showRiseSet` | boolean | `true` | Moonrise and moonset. The next of each, at your place. |
| `showPhases` | boolean | `true` | Next phases. New moon, first quarter, full moon and last quarter, with their dates. |
| `latitude` | number | `0` | Latitude. Leave latitude and longitude at 0 to use the place in Settings. |
| `longitude` | number | `0` | Longitude |
| `placeName` | string | `""` | Place name. Empty: the one in Settings. |

Times are in the computer's time zone, as everywhere in Kiosko. The sun is within a couple of minutes of the US Naval Observatory's tables, the moon's rise and set within three and its phases within half an hour (the tests check it against recorded answers of the Observatory).

## Data sources

### Current weather — `weather/current`

Now, the next 48 hours and the next 7 days, from Open-Meteo (no key needed), for your place in Settings or the one set here. Read every 15 min while a widget uses it. Options are set once in Kiosko → Settings → Data sources.

| Option | Type | Default | |
|---|---|---|---|
| `units` | `metric` \| `imperial` | `"metric"` | Units |
| `latitude` | number | `0` | Latitude. Leave latitude and longitude at 0 to use the place in Settings. |
| `longitude` | number | `0` | Longitude |
| `placeName` | string | `""` | Place name. Empty: the one in Settings. |

## Development

```sh
npm install
npm test          # node:test
npm run check     # TypeScript
npm run build     # dist/index.js, what Kiosko loads
```

To try it in a running Kiosko without publishing: `kiosko plugins link .` and restart Kiosko.

Working on Kiosko and its plugins together: clone them side by side
(`kiosko/` and `kiosko-plugins/kiosko-plugin-weather/`) and run `npm install` in
`kiosko/`; its workspaces link every plugin found in `../kiosko-plugins`.

## License

MIT. See NOTICE for Open-Meteo's terms and the astronomy credits.
