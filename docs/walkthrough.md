# Demo walkthrough

Ten minutes, end to end. Steps 1-4 and 8-9 need no API key; 5-7 upload documents and do. Links below use the development address; in the Windows app, use the sidebar and **Copy portal link** instead.

```mermaid
flowchart LR
    H["Home<br/>live metrics"] --> D["Documents<br/>review queue"]
    D --> R["Review<br/>accept, edit, trust"]
    E["Engagement<br/>checklist"] --> P["Portal<br/>client uploads"]
    P --> R
    R --> X["Export<br/>confirm and send"]

    classDef human fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#78350f
    classDef auto fill:#eff6ff,stroke:#3b82f6,color:#1e3a8a
    class R,X human
    class H,D,E,P auto
```

Amber steps need a person. Everything else runs on its own.

### 1. Home

Open <http://localhost:5173>. Metrics are computed live from the database. `documentsAutoProcessed` and the straight-through rate count **trusted** documents only, so a document in review never inflates them.

### 2. Documents

The review queue at `?tab=needs-review`. Three seeded Alder Creek documents are waiting: a P&L and two Schedule K-1s.

### 3. Review

Open `alder-creek-profit-and-loss-2025.pdf`. Every field carries a value, a confidence bucket, and a citation in an editable input. Fix anything that is wrong, then **Mark trusted** (top right); unedited values are accepted as extracted. The model proposes, a person decides.

### 4. Engagement workspace

**Engagements > Northgate Millwork, Inc.** (1120-S, 2025). Seven-item checklist, two trusted documents, validation summary, **Copy portal link**.

### 5. Client portal

Open <http://localhost:5173/portal/portal-northgate-millwork-inc-2025>. Deliberately chromeless: no sidebar, no other clients. An unknown token returns 404, not 403. The Messages panel on the right carries the same thread as the firm's Inbox.

Drop `northgate-profit-and-loss-2025.pdf` on it, from `demo-docs/` or, for the installed app, `%LOCALAPPDATA%\Programs\TaxDocs\demo-docs`. Watch the status advance; the checklist item flips to `received` and the document joins the review queue.

### 6. The bait documents

A pipeline that only ever succeeds is not worth trusting.

| Upload | Outcome | What to see |
|--------|---------|-------------|
| `lease-agreement.pdf` | `rejected` | A real lease with no tax figures. Quality review rejects it as `irrelevant` and says why. |
| `state-apportionment-schedule.pdf` | `unclassified` | A real working paper with no registered type. Nothing is force-fitted - click **Define document type** and the model drafts a schema, then re-runs. |

### 7. Validations

Upload and trust the four Northgate Forms 941, then return to the engagement. `Payroll ties to P&L` now warns: 1,218,500 of wages against 1,200,000 of payroll, the pack's one planted discrepancy. Validations warn; they never block.

### 8. Export

The draft is a live view of the trusted documents, not a snapshot: every line you trusted in the steps above is mapped by the time you open it, and lines with no trusted source stay honestly empty. Then **Confirm & send to tax engine**. The engagement moves to `exported` and the JSON payload becomes downloadable. Nothing reaches an engine without this click.

### 9. Inbox and Settings

The client conversation threads (reply to Northgate's unread question live from the compose box), and the eight seeded document types plus anything you drafted in step 6.

### 10. Verify the live pipeline

`bun run smoke` pushes the P&L, the lease, and the apportionment schedule through the real pipeline and asserts all three outcomes. It spends real tokens, so it stays out of `bun test`.

## The demo book

Seeded from `demo-docs/figures.json`, so seeded values match the figures printed on the tracked PDFs. Every entity, EIN, and amount is fictional.

| Client | Filing | State | Role |
|--------|--------|-------|------|
| Northgate Millwork, Inc. | 1120-S, 2025 | `collecting` | Hero - full source package, books tie |
| Alder Creek Design Studio LLC | 1065, 2025 | `in-review` | Documents already awaiting review |
| Summit Forge Components LLC | 1065, 2025 | `exported` | A finished engagement for contrast |

19 tracked PDFs live in `demo-docs/`. Regeneration is byte-for-byte idempotent: edit `scripts/generate-demo-docs.ts` and run `bun run demo-docs` - never edit the PDFs. Full inventory in [demo-docs/README.md](../demo-docs/README.md).
