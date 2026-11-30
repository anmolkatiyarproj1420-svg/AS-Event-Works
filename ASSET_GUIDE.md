# AS Event Works Asset Guide

## Official logo

The official logo is installed at `assets/logo/as-event-works-logo.png`.

- The logo is configurable and is loaded by the navbar and footer.
- The site automatically falls back to the text brand “AS EVENT WORKS” if the file is missing.
- The navbar and footer show the logo in a circular frame with a subtle floating motion and slow gold orbit; the source image keeps its aspect ratio.
- Reduced-motion preferences disable the logo animation. No loading screen is used.
- Do not create or substitute a replacement logo.
- No favicon is generated because no official source logo file was provided.

## Contact brand icons

The support buttons and footer show separate crops of the WhatsApp and Gmail marks supplied in a combined graphic. The original source and licence were not provided; see `ASSET_LICENSES.md`. The marks identify contact methods and do not imply endorsement.

## Image policy

The 16 downloaded photographs are stored locally in `assets/images/`, alongside three original SVG illustrations created for Puja, housewarming and event-production planning. Content images use descriptive alt text and lazy loading except the hero image, which uses high fetch priority. The homepage labels its photographs as illustrative references, not a portfolio of confirmed AS Event Works projects. The SVG artwork is original to this site.

No Google Images content is used. Photographs are sourced from Unsplash CDN and downloaded at a responsive 1400-pixel width. No individual Unsplash source page was verified; CDN URLs and a description of the visible content are retained in `ASSET_LICENSES.md` for traceability. Confirm individual image rights before production use.

## Frontend and API planning features

The single-page site includes event enquiries with state, district and local destination fields; event-specific AI blueprint choices; a frontend-demo invitation card builder; budget planner; guest list with CSV import/export; sample service discovery and comparison checklist; event task timeline; local report and memory notes; gallery filters and previews; chatbot; support links; and exactly 10 FAQs.

The state/district selector uses a bundled public India location list from [CodingMation's Indian States & Districts dataset](https://github.com/CodingMation/indian-states-districts), provided under the MIT License; its license notice is included in `assets/data/LICENSE`. The bundled data contains 36 states/union territories and 779 districts, works offline and sends no customer details to the dataset source. If the bundled list is missing, the district can still be entered manually. Local destination suggestions are general venue ideas, not live local search results or verified providers.

The Event Blueprint Maker uses Gemini as its primary provider and Groq as a configured fallback. OpenAI remains optional for separate AI assistant and focused planning tools. Provider keys stay server-side and are never included in browser code or returned by the health endpoint. See [API_SETUP.md](./API_SETUP.md) for setup and limitations.

Without configured providers, the assistant and planning tools use clearly labelled local demo behavior; the blueprint maker offers a separate, explicitly labelled local template preview. The invitation builder creates a locally generated, event-aware card preview; optional AI wording is available only through the configured secure backend. Guest lists, budgets, invitations and event tasks are stored in browser `LocalStorage` and are not backed up or shared across devices. Submitted enquiries are sent to the backend and stored in its encrypted outbox before email notification; the browser report retains only the reference and event summary. Avoid sensitive information on shared devices; the Event Studio report includes a clear-local-data action.

Vendor cards are examples, not real provider listings. No vendor availability, quote, booking, email notification, payment, Supabase database or WhatsApp Business API is connected. Enquiry references and quote-interest notes are generated locally and must be followed up by email or WhatsApp.

To preview the static page only, run a local server from this directory:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.
