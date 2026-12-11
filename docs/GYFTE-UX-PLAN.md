# Gyfte member experience: plan

Proposed 2026-12-02. Each step needs Hudson's go before it's built. **Done:** PR 3 claims (warbag PR 121) and PR 6 reuse (warbag PR 122), both live 2026-12-02. PR 1 (warbag PR 123) and PR 2 (PR 125) built in the Gyfte chat; PR 4 built 2026-12-03. Starting point: the "Gyfte: member-experience cleanup" brief (Dec 2), checked against main at PR 119 and the decisions already on record.

Goal: before the family is invited, a member's Gyfte is as plain as Mosey: open the link, get in, see lists, add gifts, claim gifts. The organizer tools are still there, folded under **Manage**.

## What the check found

The brief is mostly right. Where the code says otherwise:

| Brief says | Code says | So |
|---|---|---|
| Unconnected names on the family link have no button, and the header tells them to tap one | True (`src/app/j/[token]/page.tsx`: `ThisIsMe` only when `r.userId`) | Fix first (L2) |
| Approving Ask to join sends nothing | True (`approveJoinRequest` calls `invitePerson` with `sendEmail: false`). Mosey's approval *does* email (`src/lib/mosey/invites.ts`, `sendEmail: true`) | Fix, and it matches Mosey (L1) |
| Own list stacks 9+ controls | Partly. List settings and Delete are already folded, sharing is already a one-line status, Bring forward appears only on an empty new list, Copy to {year} only on a past list. On a current list a member sees Add, gifts, Got it, the sharing line and "List settings" | Smaller fix than the brief suggests (P0-1) |
| Gift edit shows Link 1 to Link 5 | No. It shows the saved links plus one empty one. A new gift shows 6 fields: Name, Size, Color, Price, Link, Notes | Still worth trimming (P0-3) |
| Three overlapping ways to reuse last year | Two ways to do one job, from opposite ends: Bring forward (new, empty list) and Copy to {year} (past list). Edit history is a different job (fixing the record) | Merge the two, leave Edit history alone (P1-4) |
| Family rows have duplicate targets | True on rows without a list this year: the name and "2025 list ›" both open the same list, and "No account yet · 2025 list ›" puts a status inside a link | Fix (P1-5) |

Three steps reverse a recorded decision. Hudson decides each one (marked **Decision** below):

- Claims mode per list: Off / Named / Anonymous (DECISIONS, Gyfte PR B, 2026-11-21).
- Sharing levels on a list, "See and claim" and "Can edit" (same entry).
- Copy to this year from past lists, owner only.

## Research behind it

- **Claims:** Giftster and Elfster have no per-list setting. Marks are hidden from the list maker and shown to other shoppers ([Giftster](https://help.giftster.com/article/72-will-list-maker-see-reserved-purchased), [Elfster](https://help.elfster.com/knowledge/how-do-i-mark-an-item-as-purchased-on-someones-wish-list)). Giftster's one exception is lists a parent manages for a child, where the parent sees the marks. That's the same question Gyfte answers for kids' lists today, so leave it as is.
- **Progressive disclosure** ([NN/g](https://www.nngroup.com/articles/progressive-disclosure/)): put what most people need first and the rest behind one clearly labeled control, never several ways in. The risk NN/g names is guessing wrong about what's secondary. So nothing a member uses weekly gets folded, and a field that already has a value is never hidden.
- **Email sign-in on phones:** a sign-in link opened from the Gmail app signs in its built-in browser, not Safari, so the person arrives signed in in the wrong place. A 6-digit code avoids that, because they type it into the page they started on ([Hanko](https://www.hanko.io/blog/magic-links-vs-email-passcodes), [Scalekit](https://www.scalekit.com/blog/otp-vs-magic-links-passwordless-authentication); vendor blogs, not controlled studies). warbag's sign-in page already uses codes. "This is me" sends a link only.
- **Fewer choices per screen** ([Hick's law](https://lawsofux.com/hicks-law/)), **one thing per page and ask only what you need** ([GOV.UK](https://www.gov.uk/service-manual/design/form-structure)), **consistency** ([NN/g #4](https://www.nngroup.com/articles/ten-usability-heuristics/)): these back P0-3 and P1-5.

## The plan

Each PR is small and stands alone. Follow CLAUDE.md for every one: phone width first, side by side with live, LANGUAGE.md for labels, DESIGN.md and DECISIONS.md when a rule changes, tests for any access rule, and STATUS.md after shipping.

### PR 1 · Family link: no dead ends (L1 + L2) · **Done** (PR 123)

1. **The approval email.** Approving an Ask to join sends the This-is-me sign-in email to the person, reusing `sendThisIsMe`'s email from `src/lib/gyfte/groups.ts`. Like Mosey, approving always emails. The Ask-to-join confirmation says "We'll email you when you're in."
2. **Rows without an account** get a quiet "Ask to join" link on the row. It opens the Ask form with the name filled in. If the name is a placeholder parent, the request carries the name, and approving it connects them to that placeholder with the Connect step from PR 110.
3. **Header:** "Find your name. Tap This is me and we'll email you a sign-in link. Not there yet? Ask to join." No em dashes.
4. **Tests:** approval emails once, even when Approve is pressed twice; an Ask from a placeholder row connects the right person; rows without an account show Ask to join, and the Ask form opens with the name filled in.

Size S. Do it before inviting the family.

### PR 2 · The list page: Manage list (P0-1) · **Done** (PR 125)

1. On your own list, keep showing: Add (with Paste a list), the gifts, Got it, and the sharing status line. Viewing anyone else's list stays exactly as it is (the brief says don't regress it).
2. One `<details>` called **Manage list**, matching Mosey's and Family's "Manage" (LANGUAGE.md: "A closed section for organizer tools"). Inside it go sharing changes, Who it's for and Date, Copy to {year} (past lists), Move to someone else (admins) and Delete. Today these are four separate sections.
3. The sharing line stays visible ("Shared with Ford Family"); changing who it's shared with moves into Manage list. Nothing about sharing itself changes.
4. **Tests:** e2e selectors that open "List settings" or the share panel now open Manage list first.

Size S/M. Do it before inviting the family.

### PR 3 · Claims mode: one rule, no per-list setting (P0-2) · **Done** (PR 121)

Recommendation: every list is **Anonymous** (claimed, not by whom). Remove the per-list control. Keep the `claims_mode` column, so nothing is lost and undoing this is easy.

- Still to do: a read-only count of lists in production whose mode isn't `anonymous` (Hudson merged without it; nothing was changed in the data). If any exist, tell Hudson which lists (not whose gifts) and ask whether to keep their mode or move them to Anonymous.
- Named and Off stay in the database but have no button. If they come back, they belong to the family (admin, under Manage), not to each list.
- The person a list is for still never sees claims (`claimsVisibleTo`). That doesn't change.

Size S. Do it before inviting the family if Hudson agrees.

### PR 4 · Adding and editing a gift: three fields (P0-3) · **Done**

1. The edit form shows **Name, Link, Notes**. **Size, color, price** sits behind one disclosure that opens by itself when any of the three has a value. Extra links appear one at a time, as today.
2. Kids' clothes need sizes, so size is never more than one tap away. If import data shows sizes on most kids' gifts, open the disclosure by default on kids' lists.
3. **Tests:** saving keeps every field, hidden or not; a gift with a price opens with the disclosure open.

Size S. Do it before inviting the family.

### PR 5 · Family page: one tap per person (P1-5, P1-6) · **Done** (2026-12-03)

1. Each row is one link (the name, plus a quiet line under it) and at most one action button, chosen by the row's state:
   - You, no list this year: **Start my list**.
   - Your kid, no list: **Start list**.
   - Someone with a past list only: one link, "2025 list ›" under the name.
   - Placeholder: "Not joined yet", as plain text, never inside a link.
2. "Start a joint list" and "Add a kid" move into the Kids section (they're about kids, not about any one row).
3. **Years:** this year, plus one **Past years** disclosure listing the years. Same on the family link (`/j/…`).
4. "0 gifts ›" stays on your own row (it opens your empty list to add to). Other people's empty lists read "No gifts yet", without the arrow.

Size M. Same release as PRs 1 to 4 if there's time; otherwise right after.

### PR 6 · Reuse last year: one flow (P1-4) · **Done** (PR 122; past lists kept their own "Add to 2026" form rather than a link, so no empty list is made by tapping)

1. On a current list: **Add gifts from {year}** (the most recent earlier year, with a picker if there are several), using the existing checkbox form with unreceived gifts ticked. This replaces Bring forward, which today appears only on an empty list.
2. On a past list, Copy to {year} becomes a link, "Add these to {year}'s list ›", that opens the same picker on the current list, and makes that list first if needed (today's rule).
3. Edit history stays as it is: it fixes the record and has nothing to do with reuse.
4. Owner-only and kid-follows rules stay as recorded (DECISIONS, Gyfte history).

Size M. After invitations is fine.

### PR 7 · Words (P2-7) · **Done** (2026-12-03; "Undo Got it" rather than a bare "Undo", which next to Delete didn't say what it undoes)

One pass with LANGUAGE.md:

- **Got it:** the tray is "Got it (3)", the action on a gift is "Got it", and undoing it is "Undo", not "Move back to the list".
- No statuses inside links.
- One verb per action across Gyfte and Mosey: Add, Save, Undo, Delete.

Size S. Any time.

### Later · Email everyone their sign-in (L3) · **Replaced** by personal links texted from Family → Manage (2026-12-04)

A **Send sign-in emails** button under Family → Manage, used once at invitation time. It sends to connected members only and shows how many before anything is sent. It needs its own limit, separate from This-is-me's 3 per person and 30 per family per 15 minutes. Build it when Hudson sets the invite date.

Possible follow-up (needs a spike): put the 6-digit code in the This-is-me email next to the link, so an iPhone Gmail user can type it into Safari instead of landing signed in in Gmail's browser. Better Auth's email-code plugin can make the code; the work is wording the email so one of the two is obviously the main way.

## Order and timing

- **Before the family is invited:** PR 1, PR 2, PR 3 (if Hudson agrees), PR 4.
- **Same release if there's time:** PR 5.
- **After:** PR 6, PR 7, L3 at invite time.

The Mosey trial starts Dec 17. These are Gyfte-only and don't touch Mosey's code, so they can ship before it.

## For the other apps

- **Mosey:** no UI changes before the trial (Dec 17 to 24) other than bugs. It already does what this plan moves Gyfte toward: approving Ask to join emails the person (`approveTripJoin`), organizer tools sit under Manage, and settings save themselves. After the trial, check three things against this plan: one tap target per row, no statuses inside links, and the PR 7 verbs. Paste the "Mosey" line below into the Mosey chat.
- **Jot, Room Tuner:** single-person apps with no member side, so nothing to do. The PR 7 word pass applies wherever they share a verb.
- **Shared:** when PR 2 lands, add "Manage list" to LANGUAGE.md next to "Manage", so every app uses one word for "the folded organizer tools".

### Lines to paste

**Gyfte chat:** Read docs/GYFTE-UX-PLAN.md on main. Build PR 1 (family link: approval email + Ask to join on rows without an account). Open a PR, don't merge; tell me what to test on my phone. Wait for my go on PR 3 (claims) and PR 6 (reuse).

**Mosey chat:** Read the "For the other apps" section of docs/GYFTE-UX-PLAN.md. No Mosey UI changes before the trial. After Dec 24, check Mosey for rows with more than one tap target, statuses inside links, and the shared verbs (Add, Save, Undo, Delete), and report findings only.
