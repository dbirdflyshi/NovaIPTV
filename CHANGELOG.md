# Release v1.0.31 (Channels Misfiled as Movies)

## Fixes

- **Live vs movie classification**: Extensionless IPTV URLs no longer default to `.mp4`, which was filing live channels under Movies. Channels now stay in Live TV.
- **Catalog repartition on sync**: Streams marked live (or with live URLs/extensions) are moved out of the movie library into Live TV during sync.
- **Playback routing**: Opening a misclassified channel from Movies now uses the live player instead of the VOD player.

# Release v1.0.30 (Live Channels Restore)

## Fixes

- **Live TV uses synced catalog**: The Live Guide now reads channels from the synced playlist store (with an All Channels view) instead of depending on fragile per-category API calls that could return empty.
- **Hardened live parsing**: Live stream IDs, category IDs, and provider response wrappers are normalized more defensively so channels are not dropped.
- **Live playback URLs**: Channel surfing and playback prefer the live stream URL (and direct sources when present) instead of accidentally building movie URLs.

# Release v1.0.29 (Poster Titles & Live Channels)

## Fixes

- **Better poster matching**: Movie and series titles are cleaned before artwork search so provider tags, years, and quality markers do not break TMDB lookups.
- **Titles under posters**: Added a Settings toggle (on by default) to show the name below each poster.
- **Live TV channels restored**: Live channel lists no longer disappear after a provider switch, and M3U live streams stay classified as Live TV instead of movies.

# Release v1.0.28 (VOD Catalog & Fullscreen Playback)

## Fixes

- **Provider switch reloads VOD**: Switching playlists now resyncs that account instead of reusing the previous provider's cache or category. Movie and series lists load the new catalog, including providers that return categories as objects instead of arrays.
- **M3U movies and series**: M3U playlists now separate live, movies, and series, so VOD from an M3U provider shows up and can be played.
- **Edge-to-edge video**: Removed the inset frame around live and VOD playback. Fullscreen fills the screen with no padding or rounded border.

# Release v1.0.27 (Build Fix)

## Fixes

- **TypeScript Compatibility**: Fixed IPCLoader class interface implementation (public vs private properties).
- **Type Safety**: Fixed toggleFavorite parameter order and GuideSidebar props.
- **Build Pipeline**: Resolved all TypeScript errors that were causing CI/CD build failures.

# Release v1.0.26 (VOD Proxy & Player Improvements)

## New Features

- **mpegts.js Integration**: Added mpegts.js for direct TS stream playback, prioritized for live TV to improve reliability and reduce latency.
- **VOD Streaming Proxy**: Implemented local proxy server to bypass CORS restrictions for movie/series playback, enabling in-app VOD without external players.
- **Playback Status Notifications**: Real-time status indicators showing connection state (Connecting, Buffering, Playing) with playback method display (mpegts/HLS/direct).

## Improvements

- **Player Fallback Chain**: LivePlayer now tries mpegts.js first, then falls back to HLS.js for maximum compatibility.
- **Multi-Extension VOD Support**: VODPlayer tries multiple extensions (mp4, mkv, avi) in sequence for broader provider compatibility.
- **Fixed VOD URL Extensions**: Corrected movie/series URLs to use proper extensions (mp4 instead of ts).
- **Retry Mechanism**: Added retry button on playback errors for quick recovery.
- **Method Indicator**: Shows which playback method is being used in the player UI.

# Release v1.0.25 (Critical 403 Fixes)

## Fixes & Improvements

- **Aggressive Header Sanitization**: Implemented strict, case-insensitive removal of all browser fingerprinting headers (`Origin`, `Sec-Ch-Ua`, etc.) that were causing persistent 403 Forbidden errors on some Windows systems.
- **Xtream Codes Compatibility**: Expanded stream detection to support numeric-only video IDs and additional formats (`.mkv`, `.avi`), ensuring consistent playback across all provider types.

# Release v1.0.24 (HLS & VOD Stability)

## Fixes & Improvements

- **Fragloaderror Resolution**: Adjusted HLS configuration to aggressively mitigate `fragloaderror` on Windows by increasing fragment loading retries and timeouts.
- **VOD Stability**: Standardized the VOD player's HLS configuration to match the robust network settings of the Live TV player, ensuring consistent playback reliability.
- **Enhanced Error Recovery**: Implemented advanced error recovery mechanisms for both Live and VOD players to automatically recover from transient network failures without user intervention.
- **Network Interception**: Refined the main process network interception logic to correctly handle a wider range of stream segment formats and prevent 403 Forbidden errors.

# Release v1.0.23 (Synchronized Stream Proxying)

## Fixes & Improvements

- **Synchronized Header Filters**: Aligned outgoing and incoming network hooks for all stream routes (`/live/`, `/movie/`, `/series/`, `/hls/`, `/mpegts/`).
- **Critical Origin Suppression**: Enforced `Origin` removal for all detected stream segments. This is a common requirement for IPTV CDNs that reject cross-origin requests with `403 Forbidden`.
- **Enhanced Diagnostics**: Improved player error logging to capture specific HTTP response codes (e.g., 403, 500) for faster debugging.
- **Header Cleaning**: Stripped additional browser metadata headers (`Sec-Fetch-*`, `X-Requested-With`) from media requests to prevent provider blocks.

# Release v1.0.22 (Restoration & Final Stability)

## Fixes & Improvements

- **Restored Network Compatibility**: Added low-level Electron command-line switches (`AutoupgradeMixedContent`, `BlockInsecurePrivateNetworkRequests`) to prevent Windows from blocking non-standard IPTV streams.
- **Refined Interception**: Simplified header proxying to be less aggressive. Removed the forced `Range` header and added explicit isolation for media segments to avoid interference with API calls.
- **Renderer Hardening**: Disabled HLS.js workers to avoid cross-origin thread issues on some Windows environments and increased load timeouts.

# Release v1.0.21 (Absolute Windows Stability)

## Fixes & Improvements

- **Complete CORS Bypass**: Implemented response header interception to force `Access-Control-Allow-Origin: *` on all stream fragments. This prevents Chromium/Windows from blocking segments due to CORS restrictions.
- **Ultra-Aggressive Header Cleaning**: Stripped fingerprinting headers (`Sec-Ch-Ua`) and ensured a `Range` header is present on all fragment requests for maximum compatibility.
- **Security Hardening**: Removed restrictive response headers (`CSP`, `X-Content-Type-Options`) that could interfere with fragment loading in the renderer.

# Release v1.0.20 (Windows Stability & Version Fix)

## Fixes & Improvements

- **Windows Playback**: Further refined header interception for Windows, removing the `Origin` header on stream requests to bypass CDN restrictions and ensure `Referer` consistency.
- **Robust HLS**: Increased HLS.js retry delays (2s) and max retries (8) to provide extreme resilience against fragment loading failures (`Fragloaderror`).
- **Dynamic Versioning**: Fixed the Diagnostic Console version mismatch; it now dynamically displays the current app version.

# Release v1.0.19 (Windows Playback Stability)

## Fixes & Improvements

- **Playback Reliability**: Enhanced HLS fragment loading logic to prevent `NETWORKERROR` and `Fragloaderror` on Windows.
- **Robust Headers**: Improved the main process networking stack to catch and handle diverse stream segment formats, ensuring the correct `User-Agent` and `Referer` are always used.
- **Resilient Buffering**: Increased HLS.js retry mechanisms and timeouts for better performance on slower connections.

# Release v1.0.18 (Production Fix)

## Fixes & Improvements

- **Build System**: Fixed a TypeScript induction error that caused the v1.0.17 build to fail on CI/CD pipelines.

# Release v1.0.17 (Initialization & UX Optimizations)

## Fixes & Improvements

- **Prioritized Updates**: The app now checks for updates at the very start of launch. Even if the sync process is slow or hangs, you'll still see an update notification and can bypass it.
- **Update Bypass UI**: Added a prominent "Update Available" button directly on the loading screen to allow immediate updates and bypass any synchronization delays.
- **Improved Category Switching**: Added localized loading states to Live TV, Movies, and Series pages. Now when you switch categories, you'll see a descriptive loader instead of the previous category's data.

# Release v1.0.16 (Network Robustness)

## Fixes & Improvements

- **Socket Hang Up Fix**: Addressed the `ECONNRESET` (Socket Hang Up) error commonly reported on PC builds by optimizing HTTP/HTTPS agent settings and connection pooling.
- **Retry Logic**: Implemented automatic retries for transient network failures to ensure smoother performance with unstable IPTV servers.

# Release v1.0.10 (Stability Hotfix)

## v1.0.10 Fixes

- **Build Blockers**: Resolved critical TypeScript errors in `XStreamClient` and `DetailsModal`.
- **UI Integrity**: Fixed structural regressions in `GuideSidebar` and `EPGChart`.
- **Code Health**: Removed unused variables and imports across the renderer process.

# Release v1.0.9

## Features

- **Advanced Player UI**: New overlay controls, better animations, and improved stream information display.
- **Picture-in-Picture (PiP)**: Full support for PiP mode including dragging and resizing (top-left corner).
- **Live EPG Guide**: New sidebar guide letting you see what's on other channels without leaving the player.
- **EPG Chart**: Visual timeline for program schedules.
- **M3U Support**: Added the ability to connect via M3U playlist links.
- **Smart Account Fallback**: Deleting a connection now automatically switches you to the next available account.

## Fixes & Improvements

- **EPG Base64 Decoding**: Automatically decodes encoded show names sent by some providers (e.g. CNN 4K).
- **Network Compatibility**: Refined request headers to fix "channels not loading" issues with certain providers.
- **Improved Performance**: Increased request concurrency to prevent the app from hanging during synchronization.
- **Console Cleanup**: Silenced harmless DevTools `Autofill` errors.
- **Stream Format Memory**: Improved handling of HLS/TS preferences during account switches.
