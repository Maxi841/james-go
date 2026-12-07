# Game Mechanics — JAMES GO: The Alberta Hunt

All balancing numbers are stored centrally in `advertisement_categories`, `ability_definitions`, `challenges`, `achievements`, and `application_settings` so administrators can tune rewards without code deployments.

## 1. Advertisement Categories & Rarity Table

| Category | Encounter Type | Default Rarity | Base XP | Base Coins | Territory Claimable? |
|---|---|---|---:|---:|---|
| Bus Shelter Advertisement | Stationary | Common | 100 | 10 | Yes |
| Bus Stop Advertisement | Stationary | Common | 100 | 10 | Yes |
| Indoor Poster | Stationary | Common | 100 | 10 | Yes |
| Bus-Side Advertisement | Roaming | Uncommon | 200 | 20 | **No** |
| Bus-Rear Advertisement | Roaming | Uncommon | 200 | 20 | **No** |
| Roadside Billboard | Stationary | Rare | 300 | 30 | Yes |
| Building Advertisement | Stationary | Rare | 350 | 35 | Yes |
| Digital Billboard | Stationary | Epic | 450 | 45 | Yes |
| Unusual Advertisement Format | Stationary | Epic | 500 | 50 | Yes |
| Fully Wrapped Bus | Roaming | Legendary | 750 | 75 | **No** |
| Fully Wrapped Train | Roaming | Mythical | 1,000 | 100 | **No** |

### Configurable Milestone Bonuses (`application_settings.bonus_xp`)
- **First Verified Capture:** +250 XP
- **First Discovery Within Private Law Firm:** +500 XP
- **First Capture of an Advertisement Category:** +200 XP
- **Complete Jamesdex Collection:** +1,000 XP

## 2. Duplicate Detection & Encounter Distinction

- **Exact & Perceptual Image Block:** Identical SHA-256 uploads or perceptually matching photos (Hamming distance `<= 8` bits on 64-bit dHash) are rejected immediately with zero rewards.
- **Global Discovery vs. Firm Discovery vs. Personal Collection:** Different players can independently collect the same real-world stationary advertisement.
- **Repeat Encounter Cooldown:** Re-capturing an advertisement you already collected yields reduced reconfirmation rewards (15% within the 24-hour cooldown window, 40% after cooldown expires) and updates the map's `last_confirmed_at` freshness timestamp.

## 3. Progression Curve & Ranks

Cumulative XP required to reach level $L$ is:
$$\text{XP}(L) = 250(L - 1) + 65(L - 1)^2$$

Rank titles unlock at levels: **1** Legal Intern, **3** Legal Assistant, **5** Paralegal, **10** Junior Associate, **15** Associate, **20** Attorney, **25** Senior Counsel, **30** Junior Partner, **40** Managing Partner, **50** Supreme James, **75** Legendary Litigator, **100** The Ultimate Heavy Hitter.

## 4. Virtual James'd Multiplayer Abilities

Playful, opt-in digital abilities usable strictly inside private Law Firms:

- **James'd (Common):** Sends a virtual notification (+15 pts).
- **Objection! (Common):** Blocks an incoming strike.
- **Counterclaim (Uncommon):** Reverses an incoming strike back to the sender.
- **Double Damages (Rare):** Sends a double-value strike (+30 pts).
- **Case Dismissed (Rare):** Cleanly cancels an active incoming effect.
- **Legal Immunity (Epic):** Grants 6 hours of virtual immunity.
- **Class Action (Legendary):** Serves all participating, non-immune members of your Law Firm.
- **Supreme Ruling (Mythical):** Grants +50 competitive Virtual James score.

Protections: daily interaction cap (15/day), per-ability cooldowns, firm-level opt-out, global Virtual James opt-out, member muting, and member blocking.

## 5. Weekly Territory Seasons, Challenges, 3×3 Bingo & Store

- **Territory Conquest:** Stationary ads only, scoped to each private Law Firm. Rival firm members can contest after a 6-hour hold cooldown. Weekly seasons can be rotated by administrators while preserving historical stats.
- **3×3 James Bingo:** Deterministically generated weekly board with center **Free James** square; awards +250 XP / +35 Coins per completed row/column/diagonal and +750 XP / +120 Coins for a full board.
- **The Legal Department Store:** Uses earned fictional James Coins exclusively—no real-money purchases, loot boxes, or cash-outs.
