# What Moneta does

The user interface is German; everything a developer touches — identifiers, GraphQL fields,
URL paths, query parameters — is English. `?tab=activity`, not `?tab=aktivitaet`.

## The screens

| Route | Nav label | What it is |
| --- | --- | --- |
| `/` | — | the start page |
| `/analysis` | Auswertung | seven tabs of analysis, [documented separately](analysis-dashboard.md) |
| `/analysis/[year]/[[month]]` | — | one month, or one year, in detail |
| `/expenses` | Ausgaben | the expense list |
| `/balances` | Kontostände | recorded balances |
| `/categories` | Kategorien | the category tree |
| `/accounts` | Konten | accounts, ownership and synchronization |
| `/rules` | Regeln | periodic and automation rules, in two tabs |
| `/deliveries` | Lieferungen | bank statement lines that have been handed in |
| `/login` | — | name and password |
| `/api-keys` | API-Schlüssel | user-owned machine credentials |

`src/lib/navigation.ts` holds the navbar entries and is also where page titles come from, so
the two cannot drift apart.

## Start page

Opens on the number the whole application exists to produce: **net worth**, the change against
a month ago, and the curve that got there.

Below it, three things:

- **Was ansteht** — a short stack of cards, each a link to the thing it is talking about, and
  each hidden when there is nothing to say: enter a new expense, deliveries that no rule
  claimed, expenses flagged for review, walk through last month.
- **The running month** — a category donut with a toggle between spending and income, compared
  against the same point in the previous month. Carries the value-date/accrual toggle too, on
  desktop only.
- **The activity feed** — what changed since your last visit, falling back to the most recent
  changes when nothing is new (and saying so, since the two look identical otherwise).

"Since your last visit" comes from `users.visit`, a mutation the page opens with: it records
that you are here and returns when you were here before, and that second answer stops being
available the moment the first is written.

## API keys

The API-Schlüssel page creates named credentials for Ferret and other machine clients.
An operator can also [create one with `moneta api-key create`](operations.md#cli) for an
existing user without signing in as them. [api.md](api.md) shows how to use a key.
Choose **Nur lesen** for Ferret: it allows authenticated queries, not mutations. **Lesen
und schreiben** also allows ordinary domain mutations, with exactly the browser user's
existing ownership and visibility restrictions. Keys cannot manage credentials, log in/out,
change identity, or write the human visit marker.

Expiry is optional and defaults to none. The secret is shown once with a copy button, never
recoverable later. Lists show its nonsecret prefix, permission, creation, optional expiry and
last-use time. Expired credentials remain visible as **Abgelaufen**. Removing a key requires
confirmation, physically deletes it, and makes the next request fail. There is no revocation
history, reactivation, renewal or in-place permission upgrade.

Password changes do not invalidate API keys. To replace one, create a new key and remove the
old one. Last use is successful authentication, updated at most once per minute, even when
the GraphQL operation itself is rejected. It is not an audit log.

## Expenses

The list is the workhorse. Server-side **search, filtering and sorting** throughout — the
client names a column from a per-entity enum and a direction, and nothing on the wire is a
query language.

Filters: free-text search, accounts, categories, the five flags, and a period. The search
covers the text fields, the positions, the bank's statement text on each transaction, and an
amount in either sign. The period filter and the date column both follow whichever of the
three dates is selected — accrual, value or booking. The list opens on the value date, since it
is mostly opened to find a booking; a page that hands a period over (the analysis drilldowns)
names its axis in `?axis=`. Active filters show as removable chips.

On desktop, Geschäft, Beschreibung and the bank's statement text share one **Details** column:
the store and the description, or the statement line when neither is set. None of the three is
sortable there; the search covers them, and the open row shows each in full.

Clicking a row opens it in place: the transactions with their per-account amounts, the
categorizations and their weights, receipts, positions, and the **changelog** with a rendered
diff of every change the expense has been through. The open row also shows the expense's id, in
monospace, selected whole with one click and with a button that copies it, for naming the expense
to an agent working on the books. The analysis pages show an expense in `ExpenseDetailModal` instead, which has no id.

Creating and editing happen in a modal too. A transaction takes either an amount or a fraction
of the expense's reference amount, which is how a shared purchase is entered without doing the
division by hand. Beside the reference amount stands the sum of the fixed amounts, and a click
takes it over. The footer says what the expense comes to for the reader as it stands in the form,
with the sign and colour the list will give it, and a dash while a transaction is incomplete.

**An open row is the selection.** *Bearbeiten* and *Duplizieren* want exactly one; *Bestätigen*,
*Löschen*, *Einsortieren* and *Zusammenführen* act on all of them, and the last three confirm
against a list of what they are about to touch, named rather than counted. Six statement lines
filed by the wrong rule are six rows to open and one press.

*Bestätigen* clears the *Unbestätigt* flag and nothing else (`expenses.confirm`), so reviewing an
automatically filed booking that was right does not mean a round trip through the form. In the
toolbar it confirms every open row that is unconfirmed, in one call, and is disabled when there
is none; an open row's own action group, at the top of its detail, starts with it whenever that
row is unconfirmed. The mutation takes a list of ids and is all or nothing; an expense already
confirmed is left alone and gets no changelog entry.

**On a phone the list is a list**: each expense is two lines (title, shop and signed amount; then
the date, its main account and category as colour dots, and the icons of its states), and a tap
opens the same detail in one column. The open item starts with *Bestätigen*, *Bearbeiten* and
*Löschen*, because a quick look on the phone is mostly for confirming what an automation filed.
The multi-row actions stay on the larger screens.

*Zusammenführen* is the one that needs more than one, and the toolbar only offers it once two
rows are open: a refund, a repayment or an instalment arrives from the bank as an expense of its
own, because that is what a statement line looks like, and it is really a second movement of a
purchase already in the books. The modal picks
which expense absorbs the others — the oldest by default, since that is usually the purchase —
and `expenses.merge` moves their transactions, receipts and positions across in one
transaction. A fraction is resolved to cents on the way: it is a share of *its own* expense's
reference amount, and against the target's it would silently be a different sum. The accrual
period is deliberately not extended, because a refund does not lengthen what a purchase was
for and instalments do, so the edit modal opens straight afterwards.

### Expense metadata for API clients

`expenses.setMetadata(id, key, value)` writes one key without replacing other clients' keys.
Send a JSON-encoded string (up to 16 KiB of compact UTF-8 JSON and 32 levels of nesting) or
GraphQL `null` to remove the key. `Expense.metadata(key)` returns a JSON-encoded string or
`null` for a missing key.
Everyone who can see the expense shares the same data. API keys need write access to change it.

Metadata survives ordinary edits and export/import. It does not change the booking, its
changelog or the analysis. Rules do not copy template metadata. Merging keeps only the
survivor's metadata, so clients may need to recheck the merged expense.

## Balances

A balance is a reading somebody took, not a derived figure — see
[concepts.md](concepts.md#the-entities). This page is where they are entered and corrected.
The analysis reconciles its integrated totals against them, so a wrong one here shows up as a
*Fehler* on the statement and the monthly overview rather than being quietly absorbed.

## Accounts and categories

Accounts carry a kind, an **availability** (immediately … decades — how quickly the money can
be reached, which is the axis the wealth chart stacks on), a **risk**, an opening and closing
date, and an **ownership fraction**. Two accounts belonging to different users can be
**synchronized** so each user's books show the other's entry against their own account, with an
optional sign inversion; that is how a debt between two people is modelled. Sync is set up from
the CLI (`moneta account --sync`).

Categories are a tree, can carry a monthly limit, and an expense can be filed under several
with weights. Both accounts and categories carry a `usageCount` over the last year, which is
what the pickers sort on — the five accounts you actually use are five of dozens, and
alphabetical order buries them.

## Depots, and what they are worth today

A depot is an account like any other, and its balance is a reading somebody took on purpose —
which for a depot happens about once a year, at year end, with a conservative haircut on the
gains. That is deliberate: the monthly analysis is about spending habits, and a stock market
moving those figures around would ruin it as an answer to that question.

[renditier](https://github.com/thiesgerken/renditier) knows what the same depots are worth at
today's prices. `accounts.renditierAccountId` links the two, `users.renditier_token` is the API
token that reads it (`moneta user --renditier-token`), and `investments` — its own query, beside
`analysis` rather than inside it — is where the two numbers meet. It is an overlay and never a
write:

- nothing is stored, in `balances` or anywhere else
- it never enters `simulate_balances` or the analysis SQL, and it is not part of the memoized
  analysis payload, so a renditier that is down costs one null rather than the dashboard
- no *flow* is offered it — monthly totals, categories, the calendar, prepayments — not even
  behind a toggle. Only the start page and the Vermögen tab, which are a stock of wealth right
  now, and on the Vermögen tab only for today's Stichtag: laying this afternoon's price over a
  balance computed for a day in 2019 answers nothing

The start page keeps the booked total in large type and puts the market figure under it as a
smaller line, marked `LIVE`, with the date of the price and a way over to Renditier. No toggle:
it only ever added a line, and a control that hides a number is one whose state you have to
remember. The Vermögen tab does have one, because there the market value *replaces* the booked
figure in the table and in the total, which is a choice rather than a disclosure.

An expanded depot on the accounts page adds what went in, the IRR, a link over to Renditier, and
the gain nobody has committed yet — the one figure the start page deliberately leaves out,
since that is where it is a number to act on.

The one path from a market value into the books is a button there that opens the ordinary
balance dialog with the figure filled in. What gets saved is still typed by hand.

## Rules

Two kinds, both of which create expenses by copying a **template** expense. Logic in
`backend/src/rules.rs`; the page holds both in tabs.

**Periodic rules** fire on a schedule (daily, weekly, monthly, yearly). Occurrences are
anchored on the template's `accrualStart`, so a monthly rule keeps its day of month however
long it lay dormant. `titleReplacement` substitutes `%d`/`%m`/`%y`. The amount is the
template's own: nothing else supplies one, and a rent that goes up is written where the rest
of the expense is written.

Everything an occurrence carries moves by whole periods rather than by the number of days
between the two dates, and it moves in the frame the template was written in. A template
spanning whole months therefore spans whole months wherever it lands — a rule written as
`01.01.–31.01.` covers February to the 28th, not to a fixed count of days into March — and a
booking keeps the day of the month it was written on instead of wandering with the length of
the month, so it cannot walk out of its own period. A booking that sits *outside* the period
does so on purpose: paying in advance or in arrears is a phase, and it survives the move. A
template that does not span whole months keeps its span of days, which is what one booked
across a handful of days wants.

Occurrences are counted from the template rather than stepped one at a time, because a month
end clamps: a rule anchored on the 31st has to fire on the 28th in February and on the 31st
again in March, and stepping would leave it on the 28th for good.

Generation runs from `moneta periodic --run`, the `periodicRules.run` mutation, or the button
on the page. In production it is a scheduled job (a k8s CronJob); the compose stack runs the
same command from a `periodic` sidecar so both paths stay identical. Deliberately **not** an
in-process timer: that would fire once per backend replica and hide its failures in the server
log. It is idempotent — a rule's `lastCreation` only advances once its expenses are stored,
and it stops at the first occurrence a template cannot produce rather than skipping past it,
so repairing the template resumes where the run left off instead of losing that month.

**Automation rules** match a delivered bank statement line on any combination of statement
regex, date regex, exact amount and account. The highest `priority` match wins, and its
template is copied with the delivered data imposed on it. The rule editor highlights what a
regex captures against real statement text as you type.

An automation template holds a **blank booking**: one transaction of exactly zero, standing
where a payment goes. `impose` drops it and puts the delivered line in its place, so one `REWE`
rule serves the card payment and the cash purchase alike — the delivery decides the account and
the amount, and nothing on the template competes with it. The placeholder is recognised by its
zero rather than by position, so editing a template cannot quietly make a rule book a different
line. A template made by hand has no such line — you duplicate an expense and tick *Vorlage*,
and it keeps the booking it came from — so failing the placeholder the delivery replaces the
line on its own account, and failing that the first. It always replaces exactly one, or the
money would be booked twice: worst on a split, where a booking is written as `fraction = 1` and
a second one of those comes to 200 % of the bill without breaking any invariant.

It is kept rather than left out for two reasons. Its **date** is the phase — how far into the
period it pays for a payment falls, which is what puts a Kita fee debited on the 30th into the
month it pays for and is the one thing neither the rule nor the delivery knows. And an expense
with no transactions belongs to no user at all: `expense_users` derives ownership from the
accounts its transactions touch, so a template without one would render in no view and could
not be opened.

Everything else on the template is what the delivery gets wrapped in: the title, the categories,
the counter-bookings and the shares — **including `isUnchecked`**, the same way a periodic rule
inherits it. That flag is the rule author's answer to "is a delivery enough to finish this?".
For `Spotify` or the rent it is: the line resolves the whole expense and there is nothing to
confirm. For a supermarket it is not — the amount is right and the positions still want typing
in — so that template is ticked and every expense it produces arrives asking for attention.
Marking all of them unchecked would make the flag mean "arrived" rather than "needs you", and
then nobody reads it.

Three accounts are in play and they do different jobs:

| | |
| --- | --- |
| the **delivery's** account | decides where the generated expense books. Not a preference — the delivered line is added as it stands. |
| the **blank booking's** account | read by nothing on an automation template; it is there because a transaction has to name one and because that is what makes the template belong to somebody. On a *periodic* template the booking is not blank and its account is authoritative: there is no delivery, and nothing else names one. |
| the rule's **`filterAccountId`** | filters, and only filters: "only deliveries from this account". |

The accounts on counter-bookings and shares are real in both kinds: `Kreditkartenabrechnung`
genuinely books Commerzbank Girokonto against Commerzbank Kreditkarte. Only the blank booking
is a placeholder.

So a template that serves deliveries on *any* account is written by setting its three dates and
leaving the rule's account filter empty. `accrualStart` gives the grid — its day of the month is
the anchor and its month puts a quarterly or half-yearly grid in phase — the span to
`accrualEnd` gives the length, and the blank booking's date minus `accrualStart` gives the
phase. Whichever account it names does not matter.

**A rule may only point at an expense flagged `isTemplate`**, enforced when a rule is saved.
Anything else is a real booking: it is in the balances and in the Auswertung, and a rule
pointing at one turns the rule dialog into a way of rewriting money that has already been
spent. A template counts in no balance, no total and no analysis, and the expense list hides
them unless the *Vorlage* filter is switched on.

The *Status* filter lists an expense when it carries any ticked flag. Ticking only *Vorlage*
therefore lists every template, also those that are unchecked or tax-relevant, which is the
same question the rule editor's picker asks. With *Vorlage* off a template stays hidden whatever
else it carries.

## Deliveries

Bank statement lines are handed in through the `deliveries.submit` mutation. Each line comes
back as one of four statuses:

| | |
| --- | --- |
| `CREATED` | a rule matched and an expense was created |
| `DUPLICATE` | already delivered before, nothing done |
| `UNMATCHED` | no rule matched; the line is remembered but produced no expense |
| `FAILED` | a rule matched but could not be applied — **not** remembered, so fixing the rule and re-uploading picks it up |

**Dedup is amount + account + a 24-hour window, and deliberately not the statement text**:
banks reword it between a provisional and a final booking of the same payment. The cost is that
a genuine second identical payment on the same day reads as a duplicate, which is the safer
way round to be wrong.

Every line is remembered whether or not a rule matched, so re-uploading an overlapping
statement is cheap. The page lists what has arrived with a **"Nur ohne Regel"** filter, and
that filtered list is the queue of rules still to be written.

**A delivery is judged against `seen_deliveries` alone, never against the expenses that are
already there.** That is what makes the dedup cheap and predictable, and it means the table has
to be told about any bank lines recorded by another route as well. Only the last 400 days are
ever compared.

**There is no upload client here.** Nothing in this repository feeds `deliveries.submit` from a
real bank export; that is deliberately someone else's program, since it is per-bank and needs
credentials, and it lives outside this repo. The API, the matching and the seen-delivery
tracking are done.

## Analysis

Seven tabs at `/analysis`, and its own document: **[analysis-dashboard.md](analysis-dashboard.md)**.

## Not built

Receipts in the UI, push notifications, and budget tracking for recurring expenses. `TODO.md`
is the current list.
