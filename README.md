# Productivity Tracker

A personal training and bulk coach that brings Garmin, Google Calendar and lifting data together. It is one web app that installs on Android and iOS.

> **Status: early.** The Today screen runs on made-up demo data. No accounts or real data yet.

## Run it

Needs Node.js 22 or newer.

```sh
npm install
npm run dev     # open the printed address; uses demo data
npm run check   # types, lint and tests
npm run e2e     # browser tests (first time: npx playwright install chromium)
```

- [What it does](docs/product.md)
- [How it is built](docs/architecture.md)
- [Roadmap](docs/roadmap.md)

It is made for one person per install. Once it works, you will be able to clone it and run your own.

Not affiliated with Garmin or Google. Not medical advice.

## License

[MIT](LICENSE)
