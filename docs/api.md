# API reference

The server accepts requests from this PC only, unless `HOST` is set.

## Health and samples

- `GET /api/health` - service and database status
- `GET /api/records` and `POST /api/records`

## Clients

- `GET /api/clients` and `POST /api/clients`
- `GET /api/clients/:id` - client plus engagements
- `PATCH /api/clients/:id`

## Engagements

- `GET /api/engagements` - list with client name and counts
- `POST /api/engagements` - create, with optional checklist items; a checklist opens the client conversation with the request as the first message
- `GET /api/engagements/:id` - detail: client, items, documents, activity
- `PATCH /api/engagements/:id` - update status
- `POST /api/engagements/:id/request-items`
- `PATCH` and `DELETE /api/engagements/:id/request-items/:itemId`
- `GET /api/engagements/:id/validations` - warn-only cross-document checks

## Exports

- `POST /api/engagements/:id/export` - build a draft
- `GET /api/engagements/:id/export` - latest export; an outstanding draft is remapped from the currently trusted documents on read, a `sent` export is returned verbatim
- `POST /api/exports/:id/confirm` - human-confirmed send
- `GET /api/exports/:id/payload` - download the confirmed JSON

## Documents

- `GET /api/documents` - `group=needs-review|approved|all`
- `POST /api/documents` - CPA upload (`file`, `engagementId`, optional `requestItemId`)
- `GET /api/documents/:id` - document plus type when classified
- `GET /api/documents/:id/file` - stored PDF bytes
- `PATCH /api/documents/:id/fields/:key` - edit a field (`{ action: "edit", value }`)
- `POST /api/documents/:id/trust` - mark trusted; auto-finalizes unreviewed fields as accepted
- `POST /api/documents/:id/rerun` - `failed`, `unclassified`, or `rejected`
- `POST /api/documents/:id/reclassify` - reviewer overrides a mis-classification with `{ documentTypeId }` (`needs-review` or `unclassified` only); clears extraction and re-extracts against the chosen type without re-running classify
- `POST /api/documents/:id/draft-type` - propose a schema, not persisted

## Types and templates

- `GET /api/document-types` and `POST /api/document-types`
- `GET /api/document-types/:id` and `PATCH /api/document-types/:id`
- `GET /api/request-templates` and `PATCH /api/request-templates/:id`

## Portal

- `GET /api/portal/:token` - checklist state (items required-first, then title) with per-item nested `documents`, top-level `unmatched` uploads, and the full `messages` thread oldest-first; serving it marks the firm's messages read; 404 on unknown token
- `POST /api/portal/:token/upload`
- `POST /api/portal/:token/items/:itemId/waive` - client marks an item not needed, optional note (409 unless the item is open)
- `POST /api/portal/:token/messages` - client sends a message `{ body }` (1-2000 chars), 201 with the created message
- `GET /api/portal/:token/documents/:documentId/file` - token-scoped PDF, 404 outside the token's engagement

## Settings

- `GET /api/settings/ai` - where the OpenRouter key comes from (`environment`, `saved` or `none`) and the model; never the key itself
- `POST /api/settings/ai` - save a key `{ apiKey }` in the operating system's credential store
- `DELETE /api/settings/ai` - remove the saved key

## Inbox and metrics

- `GET /api/inbox` - conversation threads (one per engagement with messages or visible activity): client/engagement head fields, a chronological timeline of messages interleaved with quiet system events, and the engagement's `documents` (newest first) for the files panel
- `GET /api/inbox/unread-count` - count of threads with unread client messages or unread inbound activity (the CPA's own outbound never counts)
- `POST /api/inbox/threads/:engagementId/messages` - CPA sends a message `{ body }`, 201 with the created message
- `POST /api/inbox/threads/:engagementId/read` - marks the thread's client messages and visible activity read, 204
- `GET /api/metrics` - `documentsAutoProcessed`, `fieldsAwaitingReview`, `straightThroughRate`, `needsReviewCount`, `outstandingRequests`, `activeClients`

## Search

- `GET /api/search?q=` - powers the command palette (Ctrl+K): case-insensitive literal substring match across clients (name, EIN), engagements (client, year, filing type), documents (filename, type, client), and document types (name, description), capped at 8 rows per group

`documentsAutoProcessed` and `straightThroughRate` count **trusted** documents only. Straight-through is `round(100 * trusted / terminal-ish)`, and `0` on an empty denominator; terminal-ish is `needs-review`, `trusted`, `rejected`, `unclassified`, `failed`.
