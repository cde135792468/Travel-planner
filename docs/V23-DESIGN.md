# 旅途 Travel Planner V2.3 UI/UX
Approved direction: Apple-inspired simplicity + Japanese travel journal + premium dark mode.
Tagline: 每一段旅程，都是故事。
## Design tokens
Light #F7F7F2, sage #A5B8A7, forest #294C40, dark #172520, gold #C8A976. Use accessible foreground contrast, 8px spacing rhythm, 12–24px card radii, system Traditional Chinese typography, consistent outline icons. Respect reduced motion and safe areas.
## Navigation
Mobile five-tab bottom navigation: 首頁、行程、探索、旅費、我的. Desktop sidebar, tablet adaptive. Independent login/register/recovery screens. Preserve guest and account boundaries.
## Screens
Home: trip cover, countdown, recent trips, create trip, shortcuts. Itinerary: day selector, timeline, existing edit/print actions, transport and lodging. Explore: existing Leaflet map, pins and day filters, search and favorites where implemented. Expenses: existing budget and expense features, totals and categories. Account: sync status, conflict resolution, backup/restore, security, theme. Auth: localized errors, resend cooldown, password visibility, accessible inputs. Do not display fake sync or successful email status.
## Implementation order
1. Separate static UI prototype with fictional data and no auth/network writes.
2. Design tokens and responsive navigation.
3. Integrate existing features without changing data schema or sync semantics.
4. Regression tests and mobile/desktop visual checks.
5. Sharing and external navigation only after separate functional review; advanced map and booking features remain roadmap.
## Safety and acceptance
Do not merge main, modify production database, change SMTP, or deploy production without explicit approval. Keep V2.2 staging acceptance independent. No mainland Chinese map providers or paid APIs without approval. Use licensed imagery or user-provided images; no unlicensed hotlinks. Preserve all existing data and functions, conflict safeguards, offline behavior, account isolation, backups and print. Test Chromium/WebKit, light/dark contrast, mobile safe areas, keyboard access, responsive layouts, existing V2.2 regression suite. Do not represent mock data as real. Before integration rebase/reconcile with accepted V2.2. No production rollout until explicit approval.
