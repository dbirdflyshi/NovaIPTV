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
