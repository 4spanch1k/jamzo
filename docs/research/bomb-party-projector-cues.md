# Bomb Party: read the handoff from across the room

The floating 3D star marks a character. The projector callout answers a different question: which **person** holds it? A static badge and a two-line label persist until the server reports another public event.

| Public event | Badge | Small line | Big line |
| --- | --- | --- | --- |
| Start | Star | Holding the star | Holder |
| Pass | Arrow | Pass from sender | Recipient |
| Pop | Burst | Pop! Out this round | Eliminated player |
| Finish | Star | Game over | Winning team(s) |

English, Russian and Kazakh are included. The badge is decorative to screen readers; the complete status is announced together. Color is supplementary. This UI adds no Three.js geometry, animation loop, timer, network request or fuse estimate. It does not change controller mechanics.

Design references: [Xbox Accessibility Guideline 103, redundant cues](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/103), [WCAG, use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html). The symbols, persistent names and status region apply the principles; these are not claims of a full accessibility audit.

The browser regression in `apps/web/e2e/bomb-handoff.e2e.ts` starts a host and four independently joined mobile browser contexts against the real server. It exercises a targeted pass, elimination and score on completion. The companion `bomb-party.e2e.ts` reloads the owner’s phone and checks that the private fuse is absent from public state. Browser emulation is not a physical-phone or projector test.
