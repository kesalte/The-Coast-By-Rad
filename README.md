# The Coast by RAD — Final

Original homepage hero → cinematic Three.js + GSAP ScrollTrigger journey (6 chapters, 18 photographs, portal gates, depth of field) → original footer.
The contact and reservation inquiry forms send through Google Apps Script after the endpoint is configured below.

## Run locally (VS Code)
1. Open this folder in VS Code → install the **Live Server** extension.
2. Right-click `index.html` → **Open with Live Server**. (Or run `python -m http.server 8000` here and open http://localhost:8000.)
   Three.js, GSAP and fonts are self-hosted (no CDN, no install step), but the full 3D experience needs a web server
   (Live Server / `python -m http.server`). **Double-clicking `index.html` (file://) shows the simplified static layout**:
   browsers block WebGL textures and web fonts from file:// pages.

## Publish (only when you approve)
**GitHub Pages:** push this folder's contents to a repo → Settings → Pages → Deploy from branch `main` / root.
**Netlify:** drag-and-drop this folder at app.netlify.com/drop (no build step).

## Enable automatic inquiry emails
The reservation and contact forms send inquiries through Google Apps Script, so visitors do not need to open an email app.

The existing Apps Script web app is deployed, and its `/exec` URL is configured in `js/script.js`. Follow these steps only when setting up a replacement deployment.

1. Sign in to the Google account that should send the email and open the existing [The Coast - Inquiry Email Apps Script project](https://script.google.com/home/projects/1W1Rp_meYEePiStDaDoWEIpWK9wxZ3blFnsI7_NaRbFwGjfS4xupp44Dn/edit).
2. In that project, select `InquiryEmail.gs` and replace its contents with `apps-script/Code.gs` from this repository. Do not edit the unrelated quiz project.
3. Open **Project settings → Script properties**, add `INQUIRY_RECIPIENT`, and set its value to the Gmail inbox that should receive inquiries. This keeps the address out of the public website source.
4. Choose **Deploy → New deployment → Web app**. Set **Execute as** to your account and access to **Anyone**, then deploy and authorize the requested email permission. Google may restrict public web apps for some Workspace accounts.
5. Copy the deployed web app URL ending in `/exec` into `INQUIRY_ENDPOINT` near the top of `js/script.js`, between the quotes.
6. Publish the updated website. Submit a test contact inquiry and confirm it arrives at the configured Gmail inbox.

The endpoint only sends to the configured recipient and validates submitted fields. Because it is publicly reachable, monitor email activity and your Google Apps Script sending quota. Do not share deployment credentials or add account passwords/API keys to the website.

## Test switches
`?journey=static` forces the fallback layout · reduced-motion and no-WebGL fall back automatically.

## Structure
- `index.html`, `css/style.css`, `js/script.js` — site pages, styling, routing, and inquiry forms
- `css/journey.css`, `js/journey.js`, `js/journey-manifest.js` — the 3D journey
- `js/vendor/` — three.js r158, GSAP 3.12.5, ScrollTrigger (self-hosted)
- `fonts/`, `css/fonts.css` — self-hosted fonts (Bodoni Moda, DM Sans for the original; Cormorant Garamond, Jost for the journey)
- `images/journey/` — 18 photos × 2 sizes (WebP)
- `images/hero-video.mp4` — original hero video re-encoded (16.4 MB → 7.7 MB, same resolution, audio track removed; the hero video is muted)
- `screenshots/` — captured from the real running site (original hero, all six chapters, tablet, mobile, hand-off sequence, fallbacks)
- `scroll-recording.mp4` — 26 s frame-by-frame capture of the real page scrolling hero → footer (960×540). It was captured in a software-rendered browser, so each frame is a real rendered state, assembled at 10 fps; it is not a live 60 fps screen capture.
