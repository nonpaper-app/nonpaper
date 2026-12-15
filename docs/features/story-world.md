# The world of the story

Board, drawings, notebook, concept maps, timeline, places and maps. Code: `src/components/`, `src/maps/`.

## The world of the story (beyond the text)
Decided on 2026-12-04:
- **Board**: opening a folder shows its items as index cards (red line, blue lines) that can be reordered by dragging, plus free-floating colored sticky notes.
- **Voice and video notes**: the Board's Cards view can record or import audio, play it back and keep a written note alongside it. Local Qwen3-ASR dictation adds transcription on request for an empty note. Video cards play local files or supported YouTube, Vimeo and Google Drive links. Local video files also appear in Research.
- **Drawings** (Italian: *Tavole*): drawings, house floor plans, maps and diagrams with **Excalidraw** (MIT, compatible with the AGPL, hand-sketched look). No real CAD: that is a different category of software. Excalidraw's fonts are served locally, not from a CDN.
- **Photos and PDFs**: dragged in or added to Research, viewable next to the text.
- **Notebook**: notes for every binder item, also available in Writing mode (door closed). The AI advisor reads it only with the author's permission.
- tldraw rejected: its license is not purely open source.
- **Concept maps** (React Flow, MIT): free ideas (yellow sticky notes) and binder items (characters, places, scenes) connected by threads with a label ("calls her Katerina", "suspicion"). Double-clicking a binder item opens it.
- **View switcher** at the top: Page / Board / Timeline / Maps / Places, as in Scrivener. Board opens the folder of the current scene.
- **Timeline:** read top to bottom, one line for the story with a dot per scene and its date in the story (`when` on the scene). Plotlines are the colours of the cards; clicking one in the bar picks out its scenes. **Story / Chronology** switches between reading order and the order things happen, and the cards slide between the two. **"What if…?"** branches leave a scene on a curve and run alongside the story with hypothetical scenes (title and synopsis, written by the author); a branch can be archived, or adopted, which adds its scenes, empty, to the manuscript. Saved in `timeline.json`.
- **Notebook** pages also exist for Places and Timeline, which have no binder item of their own.
- **Places on the map** (OpenStreetMap with Leaflet, BSD-2): every place has a pin that can be moved with a click, and there is a map of all the project's places. No react-leaflet (Hippocratic license, not OSI).
- **Traveling to places**: links without API keys to Panoramax (street-level photos, open), Mapillary and Google Street View; a **Today / In <year of the story>** comparison with integrated OpenHistoricalMap.
- **Offline map of the places** (December 2026, `src/maps/area.ts`). tile.openstreetmap.org forbids offline use and "save this area" features, so the saved area does not come from there. In the desktop app, the Atlas offers to save the area of the places in the project:
  - a box around the placed places, with a 2 km margin, at most 30 km a side;
  - taken from the Protomaps daily planet build (one PMTiles file, data © OpenStreetMap contributors, ODbL) with range requests, the way `pmtiles extract` does it, zoom 0–15;
  - written as a PMTiles v3 archive in `atlas/places.pmtiles` (Trieste in the sample: 98 tiles, 4.3 MB, about 25 s);
  - drawn on this computer by protomaps-leaflet (BSD-3), with the same print-like filter as the online map.
  Inside the area the map works without a connection and travels with the project. Outside it, the online OpenStreetMap tiles are only browsed interactively, which their policy allows. The download is desktop-only because the build sends no CORS headers. `format.test` covers the round trip.
- **Search on the map** (December 2026, `src/maps/geocode.ts`, `MapSearch`). The box over every map takes an address or a place name, searched with Nominatim on Enter only: at most one request a second, and the desktop app sends an identifying User-Agent. It also takes coordinates or a Google Maps or OpenStreetMap link. On a place's card the pin moves there. In the atlas the map goes there, with "New place here". The card shows the coordinates, with a copy button.
- Later: the integrated Panoramax viewer (@panoramax/web-viewer, MIT).
