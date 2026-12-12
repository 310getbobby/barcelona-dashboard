# BCN Nights

A phone dashboard of what's on in Barcelona tonight and over the next week, ranked to our taste.

- **Sources:** the Ajuntament agenda ([Open Data BCN](https://opendata-ajuntament.barcelona.cat), same listings as [Guia BCN](https://guia.barcelona.cat)) (concerts, festivals, markets, expos, theatre) and [WePartyNow](https://wepartynow.com/en/es/barcelona) club listings (minimum age, ticket tiers incl. drinks, dress code, genres).
- **Always hidden:** gay bars & clubs, reggaeton, afro / African techno (`scraper/filters.mjs`).
- **Everything else is ranked, not hidden:** the in-app setup (⚙) sets favourite music, kinds of night out, crowd age, budget, distance and home. All of that stays on the phone (localStorage).
- **Refresh:** GitHub Actions scrapes 4× a day and publishes to GitHub Pages (`.github/workflows/refresh.yml`).

## Run locally

```sh
npm install
npm test          # parser + filter tests
npm run scrape    # writes site/data/events.json
npx serve site    # or any static server
```
