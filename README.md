# kiosko-plugin-weather

Weather from Open-Meteo, shared with every widget, and a forecast card; today in context (normal for the date? what to wear, rain in the next two hours, UV); the sun and the moon, worked out on this computer.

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

- **Internet**: contacts `api.open-meteo.com` for the forecasts and, once per place and only if *Today in context* is on a screen, `archive-api.open-meteo.com` for 30 years of its weather (the normals, then kept in the plugin's data folder). The sun and the moon are worked out on the computer, with no network.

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

### Today in context — `weather/today`

Is today normal for the date? The high against 30 years of the place’s weather, what to wear for the next twelve hours, and the UV index when it matters. From Open-Meteo.

![Today in context](docs/today.png)

![Today in context, on a 1920×462 bar](docs/today-bar.png)

| | |
|---|---|
| ![Small tile, Taipei](docs/today-small.png) | ![On a Kindle, in German](docs/today-kindle.png) |

- **Normal for the date**: the day's high against the place's highs within a week of the date in 1991–2020 (the World Meteorological Organization's standard period). Outside the band nine years in ten fall in, it is *unusually* warm or cold (amber or blue); within a degree and a half of the average, *normal*; otherwise so many degrees warmer or cooler than usual. The band is drawn under it, the average marked, the day's high a dot. From 20:00 it speaks of tomorrow. Until the normals are in (the first time, or while the archive doesn't answer), the card says the rest.
- **What to wear** for the next twelve hours, by how cold they will feel at their coldest (feels like ≤ 0 °C: warm coat, hat and gloves; ≤ 7: coat; ≤ 13: jacket; ≤ 18: sweater; ≤ 23: long sleeves; above: T-shirt), in layers if they swing ten degrees or more, an umbrella from an even chance of rain or a millimetre (maybe one from 30 %; Open-Meteo gives an hour's rain and gusts at its end, so the hours counted are those that end after now), sunglasses from UV 3 and sunscreen from 6, something windproof in gusts of 50 km/h. A rule of thumb, not a forecast of anyone's taste.
- **UV index** now (as the WHO names it: low, moderate, high, very high, extreme) and until when it stays at 3 or more; or how high it will get later today. Nothing when it will not reach 3.

Uses: `weather/context`, `weather/normals`.

| Option | Type | Default | |
|---|---|---|---|
| `showWear` | boolean | `true` | What to wear. For the next twelve hours, by how cold it will feel. |
| `showUv` | boolean | `true` | UV index. Only when it reaches 3 today, when protection starts to matter. |

### Rain in the next two hours — `weather/rain`

Whether it will rain in the next two hours, from when and until when, and how hard, quarter by quarter. Quiet when it will not. From Open-Meteo.

![Rain in the next two hours](docs/rain.png)

![Rain, on a 1920×462 bar](docs/rain-bar.png)

![Small tile, Shanghai](docs/rain-small.png)

Light under 2.5 mm an hour, heavy from 7.6 (amber); snow when most of its water falls as snow (Open-Meteo's centimetres of snow are 0.7 times the millimetres of water they make). A quarter counts as wet from 0.1 mm; Open-Meteo dates each quarter by its end, so the one under way is the next one it gives. Where Open-Meteo has no 15-minute model (outside Europe and North America), its quarters come from the hourly forecast. While the next two hours are dry the widget is idle (a panel may sleep), and hidden if asked.

Uses: `weather/context`.

| Option | Type | Default | |
|---|---|---|---|
| `onlyWhenRaining` | boolean | `false` | Only when it will rain. Hidden while the next two hours are dry: the tile goes to the other widgets. |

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

### Weather in context — `weather/context`

Today’s highs and lows, the next 24 hours for what to wear and the UV index, and the rain of the next two hours by quarters, from Open-Meteo (no key). Its place is also the one of the normals. Read every 15 min while a widget uses it. Options are set once in Kiosko → Settings → Data sources.

| Option | Type | Default | |
|---|---|---|---|
| `units` | `metric` \| `imperial` | `"metric"` | Units |
| `latitude` | number | `0` | Latitude. Leave latitude and longitude at 0 to use the place in Settings. |
| `longitude` | number | `0` | Longitude |
| `placeName` | string | `""` | Place name. Empty: the one in Settings. |

### Normals for the date — `weather/normals`

The place’s usual highs and lows for each date, from 30 years of its weather, for *Today in context* only: with just the rain widget on the screens, it doesn't run and the archive is never asked. No options: the place is the one `weather/context` reads (Kiosko 0.2.17 or later passes it).

The 30 years (1991–2020, some 250 kB) are asked to Open-Meteo's historical archive once per place, the first time; what is kept is each day's normals, a few kilobytes, in the plugin's data folder (`normals-<lat>_<lon>.json`). The place is rounded to a tenth of a degree, so moving a few hundred metres does not ask again. If the archive fails, the rest works and it is asked again six hours later (or when it says); a read Kiosko gives up (the widget went away) is asked again at the next one.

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

MIT. See NOTICE for Open-Meteo's terms, the data behind its archive and the astronomy credits.
