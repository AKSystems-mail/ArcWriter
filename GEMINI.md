# GEMINI.md

## Model Status (January 1, 2027) — POST-DEPRECATION AUDIT
- **Image Engine**: `gemini-nano-banana-3` (Nano Banana 3, GA 2026-12-08) via the Interactions API (`interactions.create`, `response_format` `type: image` + `aspect_ratio`) for posters and character anchors (`asset_studio.py` `_generate_image`, `IMAGE_MODEL`). Same per-image price as NB2 ($0.0336/1K); 3:4 posters, 1:1 anchors. **Replaced `gemini-3.1-flash-image`** (Nano Banana 2, now deprecated), which had replaced Imagen 4.0 (`imagen-4.0-generate-001`, shut down 2026-08-17).
- **Motion Engine**: `gemini-omni-1.2-flash` via `client.interactions.create` for 8-second teasers with native audio (≈ $0.07/sec at 720p). **Replaced `veo-3.1-fast-generate-preview`**, which shut down 2026-10-22.
- **Text/LLM Engine**: `gemini-3.5-flash` for all analysis (Macro Audit, Scene Diagnostic, Hook Scan, JSON generation). **Migrated from Gemini 2.5 Flash**, which shuts down 2026-10-20.

## Project Status (March 10, 2026) - PRODUCTION HARDENED & VISUAL UPGRADE
- **Visual Engine Upgrade COMPLETE**: 
    - Switched to **Gemini 3.1 Flash Image Preview** for posters and character anchors.
    - Upgraded to **Veo 3.0 Standard** (`veo-3.0-generate-001`) for reliable, 8-second cinematic motion teasers with native audio.
    - Implemented **Visual DNA Mandates**: `LogicEngine` now requires physical and racial details in character descriptions to ensure 100% accurate AI rendering.
    - **Legal Safeguards**: Added strict negative constraints to prevent celebrity likenesses or real studio logos in generated assets.
- **Authentication & Security COMPLETE**:
    - Resolved Google Sign-In issues on the custom domain by migrating `authDomain` to `arcwriter.us`.
    - Fixed the "Dangerous Site" warning chain by finalizing domain authorization in Firebase and Cloud Console.
    - **Security Policy**: Updated `firebase.json` to `same-origin-allow-popups-to-escape-sandbox` to fix the OAuth popup blocking issue.
    - **Storage Rules**: Updated to allow direct client-side uploads to `/posters` and `/character_anchors` for authenticated users.
- **Instant Help System COMPLETE**:
    - Implemented in-memory caching for the Screenwriter's Guide PDF (near-zero latency download).
    - Added background pre-fetching for all help icons; screenplay-style help sections now appear instantly.
    - **Code Stability**: Renamed `ContextualHelp.tsx` to `.jsx` to resolve production bundling `ReferenceError`.
- **Insight Persistence COMPLETE**:
    -   Implemented state synchronization for all script analysis tools (Scene Diagnostic, Macro Structural Audit, Hook Scan).
    -   Results are now stored in Firestore under the `insights` field of the project document.
- **Fortress Protocol & Secure Sharing COMPLETE (Local)**:
    -   **Industry Title Page**: Professional Courier-font title pages with WGA registration and legal footers.
    -   **Dynamic Watermarking**: Anti-leak diagonal watermarks embedded in PDF exports and web viewer.
    -   **Interactive Pitch Deck**: Standalone mobile-optimized web viewer (`/pitch/:hash`) with cinematic hero assets and distraction-free script reader.
    -   **Anti-Copy Engine**: Frontend protection blocking right-click, text selection, and keyboard shortcuts.
    -   **Share Logic**: Random hash-based URLs with optional password protection and expiration dates.
- **UI/UX Polishing**:
    - **Login**: Added "Back to Landing" navigation and clickable logo.
    - **Dashboard**: Fixed "Active Assets" visibility with real-time `onSnapshot` listeners and resolved visual clipping on the header.
    - **Credits**: Standardized to **25 Starter Credits** across the entire stack.

## Technical Architecture
- **Motion Engine**: Gemini Omni 1.2 Flash (`gemini-omni-1.2-flash`) via `google-genai` `interactions.create`.
- **Image Engine**: Nano Banana 3 (`gemini-nano-banana-3`) via `google-genai` `interactions.create`.
- **Text Engine**: Gemini 3.5 Flash (`gemini-3.5-flash`).
- **Async Strategy**: Backend returns `operation_id`; positional argument syntax implemented for `operations.get()`.
- **Auth**: Production-ready 1st-party domain setup (`arcwriter.us`).

## Documentation Maintenance
- **Screenwriter's Guide**: The file `backend/Screenwriter_Guide.md` serves as the single source of truth for the studio's help system. Whenever a new feature is added or a workflow is modified, this file **MUST** be updated.
- **Consistency**: Maintain the established screenplay format (INT./EXT. sluglines, character names, dialogue blocks) within the guide to ensure the automated PDF generator and contextual help system function correctly.

## How to Run
1. **Backend**: `cd backend && uvicorn main:app --host 0.0.0.0 --port 5000`
2. **Frontend**: `cd frontend && npm run build && npx firebase-tools deploy`

## Next Steps
- Implement 'Page Break' visual lines in the Editor for the 40-line pagination standard.
- Audit and remove remaining development `console.log` statements.
- Monitor Gemini Omni teaser spend for the "Studio Pass" (600 credits) tier.
