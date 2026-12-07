# Daywear

Daywear is a personal wardrobe for a phone browser. Photograph a garment, confirm its suggested tags and save a card. Add a top, bottoms and shoes, or a one-piece and shoes. Pick a city to see up to three outfits for the forecast.

## Run locally

Use Node 24 and npm. From this directory run

```sh
npm ci
npm run build
npm run preview -- --port 4182
```

Open the printed Network URL on a phone connected to the same trusted Wi-Fi. Keep the computer awake and the server running. For local development use `npm run dev`. The first build or development start downloads the model if needed and verifies its SHA-256 checksum. The image model and WebAssembly runtime total about 100 MB. Model caching depends on the browser and available storage. No API key or login is required.

For a stable address, serve the contents of `dist/` on an HTTPS static host that accepts an 89 MB model file. Keep the same address for ongoing use. Each browser and site origin has its own wardrobe, including when the address or port changes. Before moving, use **Settings → Export closet**, keep the file somewhere safe, then use **Import closet** at the new address. Backup files contain personal photos and tags. Import merges by item ID after validation and updates matching records. The city is a local preference and can be set again.

## How it works

- **Closet** resizes photos to a maximum edge of 1,100 pixels and stores JPEG copies and tags in IndexedDB. Photo recognition runs inside a worker on your device. The app centers a square crop and compares the CLIP image embedding with precomputed label vectors in `src/labels.json`. The vectors represent product, person-wearing and plain photo prompts for each label. Select a different suggestion or correct the fields manually. The name and short description default to the confirmed tags. For mirror shots, crop to the garment of interest before selecting the photo. Warmth and rain suitability start as category defaults.
- **Today** looks up the selected city through Open-Meteo, sending the city query and forecast coordinates. It ranks combinations using the daily high and low, rain probability, warmth, rain readiness, color and style rules. A date-based tie breaker rotates results. Repeated pieces reduce a combination's rank when selecting additional looks. Without a forecast, it shows general combinations. **Style this** pins the selected item.
- **Shop Check** uses the same editable tags. It flags a duplicate when type, color, warmth and rain rating match. It suggests considering a piece when it makes at least two looks without that match. Otherwise the recommendation is uncertain. Review the similar pieces yourself because fit, price and texture are outside these rules. Only **Add to closet** saves the candidate.
- **Ideas** tries a short list of wardrobe staples and ranks missing types and combinations. The online shopping link opens a search for the suggested type and color. The app does not check stock or prices.

## Validation

```sh
npm test
npx playwright install webkit
npm run build
npm run test:browser
```

The browser suite uses installed Google Chrome and Playwright WebKit. It starts an isolated preview of the build. Tests cover photo tagging and corrections, editing, persistence, export, deletion, restoration, a malformed backup, a 100-record import, pinned pieces, duplicate checks, shopping links, mocked forecasts, a simulated weather outage and widths from 320 to 1280 pixels. The simulated 503 is intentional. The 100-item check reuses one photo with different records. The rule tests also exercise empty closets, hot, cold and wet weather, one-piece outfits, all supported anchors and purchase recommendations.

During review, a mild-weather outfit mentioned a layer that was still in the closet. The explanation now checks the selected layer and a regression test covers this case. A white T-shirt and a red running shoe were recognized in local checks. Folded jeans were mistaken for cargo pants, so the editor now offers alternate labels. These examples are spot checks. For personal validation, compare the suggested tags to your own labels on several garments, review the three recommendations on a rainy and a warm day, and record what you would actually wear. Test capture and backup on the intended phone before entering the full closet.

## Sources

- [CLIP vision model](https://huggingface.co/Xenova/clip-vit-base-patch32) from OpenAI, quantized by Xenova. See CLIP-LICENSE.txt. ONNX Runtime Web runs inference.
- [Open-Meteo](https://open-meteo.com/) provides forecast and location data. City search uses GeoNames through Open-Meteo.
- [Clothing rail](https://images.unsplash.com/photo-1490481651871-ab68de25d43d) and [shirt test photo](https://images.unsplash.com/photo-1521572163474-6864f9cf17ab) from Unsplash. Interface icons from Lucide. Typefaces are DM Sans and Bricolage Grotesque.
