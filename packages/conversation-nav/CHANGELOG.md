# Changelog

## [Unreleased]

- Show numbered image references and thumbnail strips in session drafts and sent prompts. Keep native file mentions for sending, editing and preview.
- Keep the timeline rail out of the conversation text in narrow windows and panes: reserve its left gutter in the conversation column's padding, shared with the dock so the composer and messages stay on the same keyline.
- Keep desktop wallpapers visible through Framelift’s Coding card, sidebar and title bar. The composer and terminal screen follow panel opacity without changing terminal text colours. Disabling wallpaper restores the theme.
- Add English documentation, covers, screenshots and a demo video. The Chinese documentation moves to `*.zh-CN.md`.
- Recommend in-app Git installation on desktop. Distinguish a missing terminal CLI from a Pi server without npm.

## [0.1.0]

Initial npm release of Conversation Toolkit, published as @wc57242263/pi-roam-conversation-toolkit.

- Rename the display title and npm package to Conversation Toolkit while preserving the existing plugin ID and storage keys.
- Add local timeline navigation, exact message placement, previews, autocomplete search and bookmarks.
- Add successful search history, searchable help and live shortcut descriptions.
- Add composer history, safe draft stashing, editing shortcuts and one-shot restore.
- Add a native sidebar settings entry and a full-page reload action with mandatory confirmation.
- Add desktop-only local image/MP4 backgrounds, autoplay previews, separate shell opacity and atomic replacement of cached media.
- Keep native menus and dialogs opaque; remove the dock fade only while wallpaper is active.
- Support English, Simplified Chinese and German, light/dark themes and reduced motion.
