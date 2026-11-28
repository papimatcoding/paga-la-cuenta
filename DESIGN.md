# La Última Ronda — visual direction
Reference: OpenAI Frontend Design and Game UI Frontend (public guidance).
A contemporary izakaya menu: warm paper, dense evergreen felt, vermilion seals, restrained brass accents. A playing table, not a SaaS dashboard. Use an editorial serif only for brand and titles; system sans for UI and tabular digits for money/time. The cards are the visual focal point, with clear symbols, patterns and text rather than color alone. Reduce redundant panels and borders; use consistent 6/10/16/24px spacing and squared soft corners. Desktop lobby pairs an editorial brand area with a table-booking control area. On mobile keep the turn, players, table, total and hand visible; put social, install, settings, and rules outside the active playfield. No fabricated social data. Respect reduced motion, keyboard navigation, safe areas and touch input.

## 7.1 App Experience — design review
- P1: Social functionality was nested in the profile dialog, and the header shortcut was hidden on mobile. Replaced with persistent five-tab app navigation (Cartas, Amigos, Jugar, Logros, Perfil), using labelled, consistent SVG icons and request counts.
- P1: The persistent menu must not consume the playfield. Hide it on entering a match, restore it at the lobby; keep content scroll separate from the bottom navigation and account for safe-area insets.
- P2: The previous home screen exposed too many controls simultaneously. Prioritize create/join/practice and collapse match configuration. Keep a direct route to settings and history in Profile.
- P2: Library and avatar art should use real game assets, not emoji substitutes. Reuse the engine catalogue; retain symbols, names and numeric values independent of colour. Refine the grill and fried-food illustrations with consistent 96x80 framing, outlines, porcelain and garnish.
- P1: A new PWA release must never reload an active match. Build-specific shell cache, waiting-worker activation when the menu is safe, storage preserved. Check for updates on foreground, network restoration and periodically.

Guidance consulted: OpenAI Game UI Frontend, Game Playtest, Frontend prompting. Draw Better SVG was identified but its complete skill file could not be fetched; no external skill installation was performed.

Evidence: JavaScript syntax checked, DOM identifier references checked, 37 unique card variants and their SVG tag structure checked. Browser QA covers five navigation screens, four viewports, gameplay, online connection and two-release PWA update lifecycle. A live visual pass is still outstanding: browser navigation and public Pages access were blocked in the current environment. Review the Actions screenshots and fix any visual regressions before calling the design audit complete.
