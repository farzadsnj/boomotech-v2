# PTEpath integration correction

1. Stop the earlier Codex task before it makes more changes.
2. Extract this package into a temporary reference folder inside your local boomotech-v2 checkout, for example reference/ptepath-integration/. Do not replace the repository's root files with the reference files.
3. Open CODEX_REPLACEMENT_PROMPT.md, copy its full contents and send it to the same Codex session. Tell Codex the location of this extracted folder.
4. The reference/ptepath-original folder contains the real original application UI. Preserve its design while integrating existing BoomoTech accounts and PostgreSQL persistence.
5. Ask Codex to complete local checks and leave changes uncommitted for your review. This package itself does not undo code on your PC or change the live sites.

The prompt replaces the previous marketing-template, browser-only storage and fixed 20-day direction. It adds shared login, account-based progress, duration onboarding, more Reading/Writing material and a feature slideshow.

Source: original PTEpath publication version 2, commit 882065842be02ecbd298fdb9c63266f9c01d5d3a. The screenshot is the owner's supplied design reference. Original code is reference material, not a ready-to-run BoomoTech patch; its legacy browser identity and Workers/D1 runtime must be replaced.
