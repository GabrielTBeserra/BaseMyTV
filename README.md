# BaseMyTV

Casca React para criar qualquer app de TV LG **webOS** — com navegação por foco
(D-pad / Magic Remote), ponte com os serviços da TV (Luna/SSAP), shelf de apps,
clima e empacotamento `.ipk` pronto para instalar via Developer Mode.

> Foco 100% em LG webOS. Sem Android, sem Tizen.

## O que vem pronto

| Peça | Onde | O que faz |
|---|---|---|
| Ponte webOS | `src/tv/webos.ts` | Apps instalados, inputs HDMI, launch, Settings, Back, fuso horário — via `PalmServiceBridge` (Luna) com fallback SSAP (`ws://127.0.0.1:3000`) |
| Motor de foco | `src/tv/focus.tsx` | `<FocusProvider>` + `<Focusable>`: setas movem o anel de foco espacialmente, OK seleciona, Back sai |
| Componentes | `src/components/` | `AppShelf` (apps + inputs + Settings), `Hero` (banner), `Clock`, `WeatherChip` |
| Dados | `src/data/` | `weather.ts` (Open-Meteo, sem chave), `trending.ts` (TMDB, com chave opcional) |
| Estado | `src/state/prefs.ts` | `localStorage` tipado que sobrevive a reboot da TV |
| Tema | `src/styles/tv.css` | 1920×1080, overscan 3.5%, vidro fosco, OLED-safe |
| Empacotador | `packaging/build_ipk.py` | Gera o `.ipk` em Python puro (ar + tar.gz), sem ferramentas LG |
| Instalador | `packaging/install.py` | Copia e instala via SSH + `luna-send-pub`, abre o app ao final |

## Começando

```bash
npm install
npm run dev        # preview no navegador (setas do teclado simulam o controle)
```

Edite `src/App.tsx` para montar sua tela — o `FocusProvider`, shelf e tema já
estão ligados. Qualquer elemento interativo é um `<Focusable onSelect={...}>`.

## Configuração

```bash
cp config.properties.example config.properties
```

Preencha `latitude`/`longitude`/`city` e, se quiser os "trending", uma chave
gratuita do TMDB (`tmdb_key=`). Sem chave tudo funciona, só os picks ficam off.
**Nunca commite `config.properties`** — a chave é secreta.

Identidade do app (id, versão, ícone, permissões): `packaging/app.config.json`.
Ícones vão em `packaging/assets/` (`icon.png`, `largeIcon.png`).

## Gerar e instalar na TV

Na TV: **LG Content Store → Developer Mode** → login (conta grátis em
webostv.developer.lge.com) → *Dev Mode Status* on → *Key Server* on.
Anote o IP e a passphrase.

```bash
npm run package:generic   # ou: npm run package (usa config.properties)
python packaging/install.py <IP_DA_TV>
```

A primeira instalação pede a passphrase da TV (digitada por você, nunca vai pro
chat nem pro repo). Depois a chave fica em `~/.ssh/basetv_webos_<IP>` e updates
são só repetir o comando. `--uninstall` remove.

Developer Mode expira em ~40 dias — abra o app Developer Mode na TV e aperte
**EXTEND**.

## API exportada (`src/index.ts`)

```ts
import {
  FocusProvider, Focusable, IS_TV,
  tvApps, tvLaunch, tvInputs, tvSettings, tvBack, tvZone,
  listApps, listInputs, launchApp, openSettings,
  prefs, fetchWeather, weatherLabel, trendingMovies, trendingShows, hasTMDB,
  AppShelf, Clock, WeatherChip, Hero, useHeroPick,
} from 'basemytv';
```

## Notas técnicas

- O build sai com `target: es2015` — webOS 3/4 roda Chromium de 2015-2017.
- `file://` dentro do `.ipk`: assets com path relativo (`base: './'`).
- Back do controle chega como `keyCode 461` e também chama `webOS.platformBack()`.
- Inspirado em [free-my-tv-upstream](https://github.com/) (MIT) — a ponte Luna/SSAP
  e o empacotador `.ipk` são portados de lá.

## Licença

MIT
