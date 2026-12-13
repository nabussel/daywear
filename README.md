# Daywear

Daywear is a personal wardrobe app for desktop and mobile browsers. It helps me decide what to wear with the clothes I already own and see how a new purchase would fit into my wardrobe.

## Demo video

[Download the original Daywear walkthrough (MOV)](https://github.com/nabussel/daywear/releases/download/final-project-demo/Agentic.Programming.Video.Part.2.mov)

## Main features

- **Closet** — Add photos and edit garment details like color, type, and warmth.
- **Today** — Get outfit suggestions based on the weather, or build around a specific piece.
- **Outfits** — Create, edit, favorite, and keep outfits for later.
- **Shop Check and Ideas** — Compare a photographed item with your closet, or find products that go with what you own and save their links.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run build
npm run preview -- --port 4182
```

Open [localhost:4182](http://localhost:4182/). To try it with sample data, download [sample-closet.json](sample-closet.json) and use **Settings → Import closet**. The sample garment images are AI-generated. Closet management and Quick picks work without signing in. For AI outfit suggestions, open **Settings → ChatGPT settings** while running Daywear on a Mac.

## Tests

Run `npm test` to check rules like duplicate detection and outfit compatibility. Playwright tests walk through the app in Chromium and WebKit, including saving outfits and importing a backup. To run the full suite, install the test browsers with `npx playwright install chromium webkit`, then run `npm run validate`. See the [validation results](VALIDATION.md).

## Credits

- Weather data comes from [Open-Meteo](https://open-meteo.com/). Local photo tagging uses [CLIP](https://huggingface.co/Xenova/clip-vit-base-patch32). See the [CLIP license](CLIP-LICENSE.txt).
- The sign-in button and SDK come from the [Sign in with ChatGPT DevKit](https://github.com/openai/sign-in-with-chatgpt-devkit/tree/0a36fefeb913055c8c7a1a29b63d82b96b2e841a). The modified source, license, and notices are in the [vendored package](vendor/siwc-local-0.1.0-daywear.2.tgz).
- Sample assets used by the app and tests include the [clothing rail](https://images.unsplash.com/photo-1490481651871-ab68de25d43d) and [test shirt](https://images.unsplash.com/photo-1521572163474-6864f9cf17ab) from Unsplash.
