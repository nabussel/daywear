# Daywear final project validation results

## What passed on December 12, 2026

I tested the production build on macOS with Node.js 24.12.0. Playwright opened Daywear in Chromium and WebKit and used fresh browser profiles with test data.

| Check | Result |
| --- | --- |
| Node.js tests of Daywear logic | 31 passed |
| Playwright smoke tests | 7 scenarios per browser, 14 passed |
| Expanded Playwright workflows | 20 scenarios per browser, 40 passed |
| Full Playwright walkthrough | Passed in both browsers |
| Production build | Passed |

The expanded suite brought browser coverage to **27 individually named scenarios in each browser**, plus a longer walkthrough in each. Several scenarios intentionally triggered errors and checked that Daywear stayed usable. The weather outage in the walkthrough is an intentionally simulated HTTP 503.

## What happened in the browser tests

Every scenario below passed in both Chromium and WebKit.

| Area | Scenario | Observed result |
| --- | --- | --- |
| Startup | Opened all five tabs in a 320-pixel-wide browser. | Each tab had a heading, the page fit the viewport, and opening the app made no stylist request. |
| Sample closet | Imported the public sample backup and tried Quick picks with the jeans. | Six distinct garment photos appeared. Both saved collections loaded, and Quick picks kept the selected jeans without a stylist sign-in. |
| Closet | Selected Tops, an empty category, then All. | Only matching cards appeared. The empty category had an explanation, and All restored the full grid. |
| Closet | Searched for a garment from Ideas using mixed case and multiple terms. | Search narrowed to the correct item and opened its detail card. |
| Closet | Filled in tags and tried to save without a photo. | Daywear requested a photo and left the closet empty. |
| Closet | Selected a damaged photo and then a readable replacement. | Daywear showed an error, recovered, and saved one garment from the replacement. |
| Closet | Changed the name and description, closed the editor, and reloaded. | The original card and description remained in the closet. |
| Closet | Deleted a garment in a second tab while the first tab was editing it. | The stale editor showed a message and could not recreate the deleted item. |
| Backup | Imported a renamed garment twice using its original ID. | The existing card was updated, unrelated items were preserved, and the total count stayed the same. |
| Backup | Closed the confirmation for an import. | The proposed changes did not appear in the closet. |
| Today | Simulated a lost connection, retried, then reloaded the page. | The first request showed an error. The retry produced an outfit that remained visible after reload. |
| Weather | Searched for a city, chose it, reloaded, removed it, and reloaded again. | The location and forecast persisted until removal, after which the forecast disappeared. |
| Weather | Returned a forecast with missing fields. | Today showed that weather was unavailable and kept the outfit button usable. |
| Today | Refreshed a batch with multiple matches in both saved collections. | One request replaced both saved picks and all three fresh looks. The refresh request included both previous saved choices. |
| Quick picks | Opened local suggestions with the stylist offline. | Every displayed outfit included the selected garment, with zero stylist requests. |
| Outfit editor | Tried to save a one-piece draft, then added a second item. | Daywear rejected the short draft and persisted the completed combination. |
| Outfit feedback | Disliked a favorited outfit, then undid the dislike. | The feedback cleared, and the outfit stayed in Favorited. |
| Outfit anchors | Set different pieces for Today and Create with AI, then cleared one. | Each view kept its own selected piece. Clearing one left the other in place. |
| Create with AI | Sent a follow-up, then started a New chat. | The follow-up included the earlier question. The new chat sent an empty history. |
| Shop Check | Captured a photo and received zero results, then discarded it. | Both empty states explained what happened. Closet count stayed the same. |
| Shop Check | Uploaded an unreadable photo and retried. | The app showed the photo error and accepted the replacement without opening the details form. |
| Shop Check | Discarded a candidate while its response was still pending. | The response arrived after discard and stayed out of the interface. |
| Shop Check | Opened Add to closet, typed a name, and closed the form. | The candidate remained available to check, and no closet card was saved. |
| Shopping cart | Liked a product, reloaded, checked its link, then removed it. | The exact retailer URL survived reload. Removing it restored the empty cart. |
| Shopping Ideas | Made separate requests in Shoes and Pants and switched back. | Each department kept its own conversation. |
| Outfit previews | Downloaded a reference sheet and simulated a Gemini allowance error. | The downloaded file had a JPEG header. The app showed the allowance error and enabled the button again. |
| Phone pairing | Paired from Settings with an empty closet, then reloaded. | Pairing worked from the interface and the same browser tab retained the device session after reload. |

## What the longer walkthrough verified

The walkthrough exercised features in sequence, so later checks also depended on data saved earlier in the run.

- The real on-device model suggested **white T-shirt** for the checked-in sample in both engines. The test corrected the tag, saved the card, edited it, and verified that the change survived reload.
- The browser imported **100 synthetic closet records** from one sample image. A malformed backup was rejected. A separate backup transferred garment photos, Favorites, For later outfits, and an outfit preview into a fresh browser profile.
- It pinned garments for weather-based and occasion outfits, rejected a deliberately reordered duplicate, and checked the request after advancing the browser clock to the next day.
- It edited an outfit without deleting its garment, preserved remaining collection memberships, and kept deleted garments out of the closet while marking the affected outfits as missing a piece.
- It completed Shop Check’s capture and save flow, verified shopping links and replacement feedback, and checked widths from 320 to 1280 pixels.

## What the 31 Node.js tests verified

These tests called the application’s rules and response processing directly. They confirmed that Daywear rejects invalid garment indices, a missing required item, duplicate outfits, and combinations that violate its style rules. They also checked that outfit dislikes affect only fresh Today suggestions, a Shop Check response is capped at three similar pieces and three valid outfits, and shopping suggestions require supported retailer links. Other tests verified pairing code expiry and reuse, token revocation, and Gemini cache and allowance behavior.

## Scope of the results

The tests drove the actual interface and used real browser storage, uploads, downloads, and local photo tagging. ChatGPT, Gemini, and weather responses were simulated so that the tests could repeat successes, errors, and empty responses reliably. The outfit suggestions were checked for application rules and behavior. A physical iPhone’s native camera, live provider generation, retailer inventory, and billing were outside these automated runs.

The result was recorded with `npm run validate`. Test source is in [tests/smoke.js](tests/smoke.js), [tests/workflows.js](tests/workflows.js), [tests/browser.js](tests/browser.js), and the Node test files in [tests](tests/).
