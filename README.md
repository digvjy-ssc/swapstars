# SwapStars FC ⚽🃏

A safe, kid-friendly website where young football-card collectors (about 9–15) can list their spare cards, browse other traders' cards and chat to agree swaps. It is a fan site for collectors of cards like Topps Match Attax, and it is not affiliated with Topps.

It's a plain static site (HTML, CSS and JavaScript, with no build step), so it runs on **GitHub Pages**.

## Features

- **Trade Market**: browse, search and filter cards by type. "Specials only" and "My cards" filters.
- **Add Card**: upload a card photo with a live card preview. Photos are shrunk to 640 px and re-saved as JPEG, which removes EXIF/GPS location data.
- **Special card frames** (original designs): Hall of Fame (gold glow), Infinite (animated holographic), Black Edge (black with a gold line), 100 Club (crimson and silver). There are also Base, Star Player, Man of the Match and Limited Edition frames.
- **Messaging**: one private chat per pair of traders, with quick-message buttons, unread badges, Block and Report.
- **Designer background**: a night stadium with aurora glow, floodlights, pitch lines and twinkles. It respects "reduce motion".
- **Visitor counter** (odometer style) in the footer.
- **Disclaimer & privacy page**, a Golden Rules safety page and a footer disclaimer.

## Safety features

| What | How |
|---|---|
| No real names | Nicknames are made from a word list plus a number, and an emoji avatar is picked from a list. Kids can't type a name. |
| Join gate | Kids tick that they're 9–15, that a parent knows, and that they'll follow the rules. Then there's a "grown-up check" sum. |
| Text filter | Blocks phone numbers, emails/@handles, links, other apps (WhatsApp, Insta, Snap, Discord…), addresses/school/"meet", requests for personal info or photos, money words (swaps only) and rude words, including English and Hindi slang and l33t-speak. It also stops SHOUTING. |
| Server-side rules | `firestore.rules` enforces the key checks again on the server, so they can't be bypassed: field whitelists, lengths, no digits runs, no `@`, no links, valid card types, owner-only edits, and only the two members can read a chat. |
| No code injection | All user text is inserted with `textContent`, never `innerHTML`. There's a strict Content-Security-Policy, `<>{}` are blocked, and `no-referrer` is set. |
| Anti-spam | A 3-second message cooldown, a 15-second card cooldown and a maximum of 20 open cards per trader. |
| Block & Report | Block hides a trader everywhere. Reports go to a write-only `reports` collection that you read in the Firebase Console. |
| No photos in chat | Chat is text only. Card photos only appear on listings. |
| Not indexed | `noindex, nofollow` keeps it out of search engines (remove it if you want it findable). |

> ⚠️ No filter is perfect. You (the site owner) should check the `reports` collection regularly and delete anything bad. See *Moderating* below.

## 1 · Try it locally (demo mode)

Out of the box the site runs in **demo mode**. Everything is saved in the visitor's own browser, with three pretend traders who auto-reply. ES modules need a web server, so:

```powershell
python -m http.server 8080
```

Then open http://localhost:8080.

## 2 · Put it on GitHub Pages

1. Create a repository (for example `swapstars`) and upload **all** the files, including `.nojekyll`.
2. Go to **Settings → Pages → Build and deployment**, choose *Deploy from a branch*, then pick `main` and `/ (root)`, and click **Save**.
3. After a minute it's live at `https://<your-username>.github.io/swapstars/`.

At this point it's still demo mode. Each visitor only sees their own cards and the demo traders.

## 3 · Turn on live trading (free Firebase)

Real trading between different kids needs a small database. Firebase's free *Spark* plan is enough. This setup doesn't use Firebase Storage, because photos are stored small inside Firestore.

1. Go to https://console.firebase.google.com and click **Add project**. Analytics are not needed, so turn them off.
2. **Build → Authentication → Get started → Sign-in method**, then enable **Anonymous**.
3. In **Authentication → Settings → Authorized domains**, add `<your-username>.github.io`.
4. **Build → Firestore Database → Create database**. Pick a nearby location (for example `asia-south1` for India) and start in **production mode**.
5. In **Firestore → Rules**, paste the whole contents of `firestore.rules` and click **Publish**.
6. In **Project settings → General → Your apps**, add a **Web app** (`</>`) and copy the `firebaseConfig` object.
7. Paste it into `js/config.js`:
   ```js
   export const FIREBASE_CONFIG = {
     apiKey: "…",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     appId: "…"
   };
   ```
8. Edit `SITE.contact` in the same file so it shows how parents can reach you. Never use a child's details there.
9. Commit and push. The yellow "Demo mode" banner disappears when live mode connects.

The Firebase web `apiKey` is not a secret, because security comes from the rules. For extra protection, you can enable **App Check** with reCAPTCHA v3 in Firebase and restrict the API key to your GitHub Pages domain in Google Cloud Console → Credentials.

## Moderating

In the Firebase Console → Firestore:

- **reports**: each report has `kind` (listing/chat), `refId` (the listing ID or chat ID), `targetUid` and `reason`.
- Delete a bad card in `listings/<id>`. Delete a bad chat in `conversations/<chatId>`, along with its `messages` sub-collection.
- To ban someone, disable or delete their anonymous user in **Authentication → Users**. They'd need a new browser profile to come back.

## Files

```
index.html        pages, dialogs, CSP
css/style.css     background, layout, card frames
js/config.js      Firebase config + site settings  ← edit this
js/app.js         UI: router, market, add card, chat, gate, counter
js/cards.js       card types, card renderer, photo shrinker
js/safety.js      kid-safety text filter
js/store.js       demo store (localStorage) + Firebase store
firestore.rules   server security rules            ← publish this in Firebase
favicon.svg, .nojekyll
```

## Legal note for the owner

This site is used by children, so take care. In India, the DPDP Act 2023 requires *verifiable parental consent* before processing a child's personal data. In the US, COPPA covers under-13s, and the UK has its Children's Code. This site keeps data to a minimum: no emails, no names, and an anonymous ID only. The gate also asks for a parent's knowledge. That still isn't legal advice. If the site grows beyond friends and a local club, get proper advice and consider requiring a parent's account to sign up.

"Match Attax", "Topps" and the card-type names are trademarks of their owners. They are used here only to describe what collectors own. The card frames are original designs. Don't add official logos or scanned official artwork to the site's own design.
