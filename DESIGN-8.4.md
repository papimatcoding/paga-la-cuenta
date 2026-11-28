# 8.4 — Global HUD & Table Experience

## Direction
La Última Ronda is a multicultural culinary journey, not an exclusively Japanese game. Shared app identity: atlas, passport, warm paper, brass, ink, travel stamps, restrained deep-green and terracotta accents. Each restaurant owns its table art, menu, sound and exclusive rules. Keep category symbols, names, readable contrast and reduced motion. Do not rely on color alone.

## Phase A — global app (high priority)
- Home: world travel hero, current playable destination (Izakaya), upcoming destinations visibly marked, clear play and group controls.
- Navigation: five coherent tabs, active labels, safe-area padding; no duplicate navigation or cramped actions.
- Collection: restaurant label, filters, full card faces.
- Social: friend invitations, persistent group, profile passport, consistent panels.
- Progress: permanent route first, wallet, missions, daily shop, collection, ranking; preserve existing XP, coins, offers, and accounts.
- Settings and update center remain reachable. No reload during play.

## Phase B — table (high priority)
- Tip face and inspector show the current lowest effective food amount (including Premium). Zero if no dish; no change to legal play. Use server snapshot, not inferred hidden information.
- Hand: fit 1–10 cards without horizontal scrolling. Equal card size, overlap as needed, selected/focused card lifted and fully readable; keyboard and touch support. Preserve selected target when room updates.
- Opponents: show number of card backs, never hidden faces. Classic default. In a subsequent step, server must resolve authenticated equipped backs from verified inventory; clients must not impersonate ownership. Local fallback must be labeled honestly.
- Payment receipt: itemized live bill and exact final paid amounts, requester, token recipient; retain final receipt when round resets. Do not block next turn with a forced modal.
- Keep group persistence and server-authoritative gameplay unchanged.
- Verify at 360×640, 390×844, 873×393, 1366×768; 3–8 players; hands 1–10; no horizontal overflow; keyboard focus; local and online. Execute existing rules and update regression before release.

## Phase C — 8.5 Izakaya identity
Approved environmental rule: Kanpai! (乾杯, a toast). On third, sixth and ninth sake in the same round, the player who played that bottle draws one card if available and below their hand limit. No permanent hand increase; no cost modification; no extra turn. Use same authoritative engine offline and online. Counter, optional sound, reduced-motion feedback. Test empty deck, reshuffle, max hand, round reset and concurrent requests. Do not implement as part of visual-only 8.4.

## Phase D — later card expansion, pending balancing
90/100 euro dishes, Paga el rico (requester 30%, richest other player 70% even if in WC; birthday immunity and tie handling to confirm), Tarjeta denegada (4+ players, payment reassignment to confirm), Préstamo bancario (proposed 25% discount, pending balance). Paga el niño discarded. Restaurant-exclusive cards: Menú degustación, Fuera de carta, Sake de la casa, Invitación del chef are proposals. Do not add them silently.
Starting cash already scales by participant count: 600 + 100*n (900–1400 euros). Keep unchanged until balance testing.

## Delivery gate
First visual slice can be reviewed on the branch. Browser/mobile render and live Pages must be verified before claiming visual QA; no unsupported screenshots. Preserve main until release checks are ready.
