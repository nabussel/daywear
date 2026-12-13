# Daywear

Daywear is a personal wardrobe web app for a phone or desktop browser. I built it to help me decide what to wear each day using clothes I already own. It builds outfits from my wardrobe, accounts for the forecast, and helps me decide whether a new purchase would work with my clothes.

## Demo video

The 7-minute walkthrough covers the closet, daily outfit suggestions, outfit editing, Shopping Ideas, and Shop Check on an iPhone. [Download the original Daywear demo (MOV)](https://github.com/nabussel/daywear/releases/download/final-project-demo/Agentic.Programming.Video.Part.2.mov).

## Run locally

Use Node 24 and npm. From this directory run

```sh
npm ci
npm run build
npm run preview -- --port 4182
```

Open the printed Network URL on a phone connected to the same trusted Wi-Fi. Keep the computer awake and the server running. For local development use `npm run dev`. The first build or development start downloads the model if needed and verifies its SHA-256 checksum. The image model and WebAssembly runtime total about 100 MB. Model caching depends on the browser and available storage. Closet management and Quick picks work without signing in. The ChatGPT stylist runs through the macOS server and requires a connected ChatGPT account.

The static build supports closet management and Quick picks on hosts that accept the model file. Use the macOS server for the ChatGPT stylist and phone pairing. Keep the same address for ongoing use. Each browser and site origin has its own wardrobe, including when the address or port changes. Before moving, use **Settings → Export closet**, keep the file somewhere safe, then use **Import closet** at the new address. Backup files contain personal garment photos and tags, saved outfits, and any previews for those outfits. Import validates the file, updates matching records, and preserves unrelated items and outfits. The city is a local preference and can be set again.

## Try it with a sample closet

Download [sample-closet.json](sample-closet.json) from GitHub using **Download raw file**. Open Daywear in a fresh browser profile and choose **Settings → Import closet**. Confirm the import to load six sample garments and two saved outfits. The sample photos are AI-generated.

- Open the jeans in **Closet → Quick picks** and check that every result includes them.
- Open **Outfits** and edit a sample outfit. Remove a piece, then check that the garment is still available in **Closet**.
- Open **Favorited** or **For later** to see how the saved outfits are organized. These checks work without a ChatGPT sign-in.

## How it works

- **Closet** resizes photos to a maximum edge of 1,100 pixels and stores JPEG copies and tags in IndexedDB. Photo recognition runs inside a worker on your device. The app centers a square crop and compares the CLIP image embedding with precomputed label vectors in `src/labels.json`. The vectors represent product, person-wearing and plain photo prompts for each label. Select a different suggestion or correct the fields manually. The name and short description default to the confirmed tags. For mirror shots, crop to the garment of interest before selecting the photo. Warmth and rain suitability start as category defaults.
- **Today** looks up the selected city through Open-Meteo. One requested ChatGPT call can choose an outfit from Favorited, one from For later, and up to three fresh looks from owned garments. **Build around a piece** requires that item across all five slots. **Quick picks**, available on a closet card, uses local rules.
- **Shop Check** shows the captured photo first. Choose **Add to closet** to enter details and save it, or choose **Check similar pieces and outfit ideas** to compare the photo with your closet.
- **Ideas** uses ChatGPT web search to find specific products that fill a closet gap. Each accepted recommendation has a sourced retailer link and three outfits. Liked products go into the Shopping cart.

## Validation

See [Validation results](VALIDATION.md) for the completed browser workflows and their results. Run `npm ci`, then `npx playwright install chromium webkit`, then `npm run validate` from this directory to rerun the checks.

## Sources

- [CLIP vision model](https://huggingface.co/Xenova/clip-vit-base-patch32) from OpenAI, quantized by Xenova. See CLIP-LICENSE.txt. ONNX Runtime Web runs inference.
- [Open-Meteo](https://open-meteo.com/) provides forecast and location data. City search uses GeoNames through Open-Meteo.
- [Clothing rail](https://images.unsplash.com/photo-1490481651871-ab68de25d43d) and [shirt test photo](https://images.unsplash.com/photo-1521572163474-6864f9cf17ab) from Unsplash. Interface icons from Lucide. Typefaces are DM Sans and Bricolage Grotesque.

## Optional ChatGPT stylist on macOS

Run the preview on the Mac, then open http://localhost:4182/?stylist and sign in. Allow ChatGPT plan usage to enable requests. Manage weekly app limits at https://chatgpt.com/settings/usage. Check the credit-use switch there if you want to use only your included allowance. On Today, press Get today’s outfits to select saved matches and request up to three fresh looks. Select Build around this on any closet card to require that item. The stylist uses GPT-6.1 Sol at medium effort, with GPT-6.1 Terra as the only fallback when Sol is absent. A request includes the local date, available forecast, item names, descriptions and tags, up to 20 recent favorite combinations and up to eight recent exchanges. Favorite outfits persist in browser storage and chats last for the page session. No automatic daily model calls run.

In Shop Check, press **Check similar pieces and outfit ideas** to send the resized photo with your closet tags in one request. ChatGPT returns up to three similar closet pieces and up to three outfits including the photographed item. Shop Check ignores weather. Ideas searches the web on each send. Today and Create with AI have an optional search checkbox. The app accepts product links from the search response and discards unsupported URLs. Search and image access depend on plan capabilities. The stylist maps owned pieces back to local photos. The layering guidance draws on [MR PORTER](https://www.mrporter.com/en-ca/journal/fashion/how-to-layer-clothes-25105698) and [The Art of Manliness](https://www.artofmanliness.com/style/clothing/how-to-layer-clothing-men/). Your plan and model access determine availability.

On trusted Wi-Fi, select Pair phone from the connected Mac, then open ChatGPT settings on the phone at the printed Network URL and enter the two-minute code. The phone session ends when the tab closes or the server restarts. This preview uses local HTTP. Use the Mac loopback URL for account controls. Each device has its own closet. Use the backup import when switching addresses. The Mac stores the connection encrypted under Library/Application Support/Daywear with a key in Keychain. Disconnect on the Mac to revoke the connection and clear paired devices.

The Daywear variant of the SDK in vendor adds optional photo input, medium reasoning and web search citation handling (including streamed completed search items) to responses.ts and types.ts. The modified sources, noncommercial license and notices are in the archive. It was built from OpenAI's [Sign in with ChatGPT DevKit](https://github.com/openai/sign-in-with-chatgpt-devkit/tree/0a36fefeb913055c8c7a1a29b63d82b96b2e841a) with npm ci and npm run build -w @siwc/local, then npm pack on packages/local. Its noncommercial license and notices are in the archive. The sign-in button comes from the same DevKit. Keep private closet JSON files outside any public deployment.

## Outfit compatibility and shopping results

Both quick picks and AI replies apply the same style checks. Athletic bottoms cannot pair with boots, loafers, dress shoes or blazers. Boots require long pants, and running shoes or sports jerseys do not pair with dress pants. Multiple bottoms and stacked hoodies are rejected. These rules encode the owner's stated style preference. Individual taste and clothing fit still need personal review.

Shopping Ideas requests up to two specific sourced products. Each product must demonstrate three distinct complete outfits with owned pieces and pass the same compatibility checks. Unsupported product links and incomplete combinations are omitted. Each product's looks show the purchase as a labeled proposed piece alongside the existing clothing cards. Shopping Ideas is organized by garment category and remembers results and feedback on the device. Like a product to keep its exact retailer link in the Shopping cart. Dislike a product to record optional feedback, then choose whether to search for an alternative. Daywear includes the feedback in future requests and filters previously suggested products by retailer link or name.

**Today** uses the forecast. **Outfits** holds Created outfits, For later, Favorited, and Create with AI. Create with AI styles for an occasion independent of the forecast. Today and Create with AI each have a Build around a piece picker. Use the header search to find items from any page.

**Create image preview** downloads a reference sheet assembled from the saved garment photos and provides a styling prompt. Upload the sheet and paste the prompt in [ChatGPT Images](https://chatgpt.com/images) or [Gemini](https://gemini.google.com/), then add the resulting picture back to the look. The reference sheet labels proposed purchases whose photos are unavailable. Daywear stores imported previews on this device. The ChatGPT subscription connection supports outfit advice but does not expose an image-generation tool.

## Daily outfit rotation and Gemini previews

Get today’s outfits and Refresh outfit ideas each use one call to choose up to one weather-suitable Favorite, one distinct For later option, and up to three fresh looks. Selecting an anchor applies to all five slots. Empty slots explain when the forecast or a matching outfit is unavailable. Fresh suggestions exclude exact combinations already shown in Today and combinations already in any outfit collection. Recent outfits also serve as context so different silhouettes and focal pieces are represented. The request allows fewer than three when there are too few suitable fresh combinations. Daily history and results are stored in the browser. Keep for later is available only on fresh daily suggestions.

Created outfits lists all saved looks, including the For later and Favorited collections. Removing one membership preserves the others. Create with AI offers one idea per request and checks saved combinations for exact duplicates. Outfit dislike notes and the full combinations accompany only the three fresh Today ideas. Review or remove the notes from Outfits. The two saved Today slots ignore outfit dislike notes.

Gemini previews use gemini-3.1-flash-lite-image, 1K, one candidate and a bounded output token budget. On the Mac, open Create image preview then Image budget and key to store a Gemini API key in Keychain. The key is never returned to the browser. The app reserves $0.10 per new request against a $1 total allowance and limits requests to three per local calendar day. A reserved request stays counted after a failure because it may already have incurred a Google charge. Daywear reuses cached identical requests without spending. These are conservative app reservations, separate from Google's actual account balance and usage. Google's published image output price is about $0.0336 per 1K image plus input tokens. Pricing and access must be checked at https://ai.google.dev/gemini-api/docs/pricing.

No live Gemini request was made during verification without a configured key. Automated tests use a simulated provider and cover caching, request limits, total allowance and explicit generation.
