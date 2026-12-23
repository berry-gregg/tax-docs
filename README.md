<div align="center">

<img src="design-system/gb-favicon.png" width="72" alt="">

# Tax Docs

**Client tax documents in. Reviewed, export-ready data out.**

Clients upload PDFs. AI identifies each one and reads the values. You check them beside the original, and nothing is exported until you confirm.

[![Build](https://github.com/berry-gregg/tax-docs/actions/workflows/build.yml/badge.svg)](https://github.com/berry-gregg/tax-docs/actions/workflows/build.yml)
![Windows 10 | 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?style=flat-square)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Bun](https://img.shields.io/badge/runtime-Bun-000000?style=flat-square&logo=bun&logoColor=white)
![MongoDB](https://img.shields.io/badge/store-MongoDB-47A248?style=flat-square&logo=mongodb&logoColor=white)

### [⬇ Download for Windows](https://github.com/berry-gregg/tax-docs/releases/latest/download/TaxDocs-Setup.exe)

[Features](#features) | [How it works](#how-it-works) | [Install](#install) | [Privacy](#privacy) | [Docs](#docs)

<img src="docs/images/demo.gif" width="900" alt="A client uploads a profit and loss statement, AI reads it, a person reviews the values beside the PDF, checks run, and the export is confirmed">

<sub>A real run with a fictional document. AI processing took about 10 seconds; the wait is shortened here.</sub>

</div>

## Features

| Feature | What it does |
|---|---|
| 📥 **Client portal** | A private link with a checklist, drag-and-drop upload and messages |
| 🔎 **AI reading** | Identifies the document, then reads each value with a confidence score and its source text |
| ✅ **Human review** | Every value is editable beside the original PDF. A person marks it trusted |
| 🧮 **Cross-checks** | Flags missing documents and totals that don't tie, such as payroll against the P&L |
| 📤 **Export** | Maps trusted values to form lines for 1120-S and 1065, sent only after you confirm |
| 🚫 **Honest failures** | Rejects irrelevant files and says when it doesn't recognize one, instead of guessing |

<div align="center">

| Review beside the original | Track each engagement | Give clients a simple portal |
|:---:|:---:|:---:|
| <img src="docs/images/review.png" width="290" alt="Review screen with a PDF beside the extracted values"> | <img src="docs/images/engagement.png" width="290" alt="Engagement screen with validation checks and a document checklist"> | <img src="docs/images/portal.png" width="290" alt="Client portal with checklist, upload area and messages"> |

</div>

## How it works

Amber steps need a person. Everything else runs on its own.

```mermaid
flowchart LR
    U(["PDF upload"]) --> A["received"]
    A --> B["quality-review"]
    B --> C["classifying"]
    C --> D["extracting"]
    D --> E["needs-review"]
    E ==>|"person reviews<br/>every field"| T["trusted"]
    T --> G["export draft"]
    G ==>|"person confirms"| S["sent to engine"]
    S ~~~ space[" "] ~~~ space2[" "]

    B -.->|"irrelevant or<br/>unreadable"| REJ["rejected"]
    C -.->|"no confident<br/>type match"| UNC["unclassified"]

    classDef gate fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#78350f
    classDef bad fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
    classDef ok fill:#eff6ff,stroke:#3b82f6,color:#1e3a8a
    class T,S gate
    style space fill:none,stroke:none
    style space2 fill:none,stroke:none
    class REJ,UNC bad
    class A,B,C,D,E,G ok
```

Files that fail, are rejected or aren't recognized can be run again. If a document type is new, AI drafts a definition for you to approve.

### Architecture

```mermaid
flowchart LR
    subgraph client["Client"]
        V["Vite shell<br/>param router"]
    end
    subgraph server["Server, on your PC"]
        API["Hono routes"]
        PIPE["Pipeline<br/>quality, classify, extract"]
    end

    V -->|"/api"| API
    API --> PIPE
    PIPE --> OR["OpenRouter<br/>multimodal PDF"]
    API --> DB[("MongoDB")]
    PIPE --> DB
    OR ~~~ space[" "]

    classDef ext fill:#f5f3ff,stroke:#7c3aed,color:#4c1d95
    class OR ext
    style space fill:none,stroke:none
```

Every request, database read and AI response is checked against a shared [Zod](https://zod.dev) schema. Uploaded documents are treated as untrusted data, never as instructions to the AI.

## Install

1. **[Download TaxDocs-Setup.exe](https://github.com/berry-gregg/tax-docs/releases/latest/download/TaxDocs-Setup.exe)** and open it. No admin rights needed.
2. Look around: the app opens with three fictional clients and their documents.
3. To read new documents, add an [OpenRouter key](https://openrouter.ai/keys) in **Settings > AI**. OpenRouter charges you for usage. Sample PDFs to upload are in `%LOCALAPPDATA%\Programs\TaxDocs\demo-docs`.

The installer isn't code-signed yet, so Windows may show a SmartScreen warning. You can compare the file with `SHA256SUMS.txt` on the [release page](https://github.com/berry-gregg/tax-docs/releases/latest).

To remove it, use **Windows Settings > Apps**. It asks before deleting your documents.

<details>
<summary><b>Run from source</b> (Windows, macOS or Linux)</summary>

With [Bun](https://bun.sh) installed:

```bash
git clone https://github.com/berry-gregg/tax-docs
cd tax-docs
bun install
bun run dev        # http://localhost:5173
```

</details>

## Privacy

- **Stored on your PC.** Clients, documents and exports stay in `%LOCALAPPDATA%\TaxDocs`.
- **Sent to AI.** Each uploaded PDF goes to OpenRouter and its model provider to be read. Nothing is sent until you add a key and upload.
- **Your key** is kept in Windows Credential Manager and is never shown again.

> [!IMPORTANT]
> Tax Docs is a prototype. It has no sign-in and only answers on your own PC, so portal links don't work from a client's computer yet. "Send to tax engine" creates a file to download; it isn't connected to tax software. Try it with the included demo documents, not real client data.

## Docs

| Guide | What's inside |
|---|---|
| [Demo walkthrough](docs/walkthrough.md) | Every feature in ten minutes, including documents built to fail |
| [Development](docs/development.md) | Setup, configuration, tests, and building the Windows app |
| [API reference](docs/api.md) | All endpoints |
| [Design system](design-system/docs/DESIGN.md) | Colors, type and components |
| [Demo documents](demo-docs/README.md) | The 19 fictional PDFs and where they came from |
| [Contributing rules](AGENTS.md) | How code in this repo is written and tested |

<sub>The Windows app includes [MongoDB Community Server](https://www.mongodb.com/legal/licensing/community-edition), under its own license (SSPL). Every client, EIN, address and figure in this repository is fictional.</sub>
