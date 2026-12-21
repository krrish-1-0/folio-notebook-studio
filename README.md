# Folio Studio — Cloud-Synced Multi-Tab Real Paper Notebook

Folio Studio is a modular, browser-based real-paper notebook web application with a desktop-style **File Manager**, **Write Anywhere** notebook surface, **Multi-Tab Notebook Opener**, and a **Cloudflare Workers + D1** backend for automatic cloud saving across any device on the internet.

## Project Structure

```
folio-notebook-project/
├── index.html          # Main application entry point (with Multi-Tab bar & Cloud Sync controls)
├── vercel.json         # Vercel deployment configuration
├── css/
│   ├── themes.css      # Eye-comfort paper tints & cozy desk surfaces
│   ├── file-manager.css# Real File Explorer UI (breadcrumbs, folder icons, grid/list view, context menu)
│   └── notebook.css    # Physical notebook cover, binding, ruled lines, write-anywhere blocks & 3D flip
├── js/
│   ├── store.js        # Nested folders, unlimited notebooks/pages, localStorage + cloud auto-save
│   ├── cloudSync.js    # Cloudflare Worker API sync, Workspace ID sharing & BroadcastChannel cross-tab sync
│   ├── tabs.js         # Multi-tab notebook bar & "Open in New Browser Tab" (?notebook=<id>) router
│   ├── audio.js        # Web Audio API synthesized paper-flip sound
│   ├── fileManager.js  # File Explorer navigation, drag-and-drop move, right-click menu, modals
│   ├── notebook.js     # Write-anywhere click-to-type blocks, freehand pen/highlighter canvas, 3D page turn
│   └── app.js          # App bootstrap, global search, view switcher & keyboard shortcuts
├── worker/
│   ├── index.js        # Cloudflare Worker REST API (GET/PUT /api/state) with CORS
│   ├── schema.sql      # Cloudflare D1 SQL table schema
│   └── wrangler.toml   # Wrangler deployment config
└── README.md
```

## Features

- **Multi-Tab Notebook Opener**: Open multiple notebooks in the top in-app tab bar and switch or close them instantly. Click the **external link (`↗`)** icon on any tab, the notebook header, or right-click any notebook -> **Open in New Browser Tab** to open it in its own browser tab (`?notebook=<id>`).
- **Real-Time Cross-Tab & Cloud Auto-Save**: Every edit auto-saves locally (`localStorage`), syncs instantaneously between open browser tabs (`BroadcastChannel`), and auto-pushes to your **Cloudflare Worker + D1** backend so you can access your exact notebooks from **any device on the internet** using the same Workspace ID (`?ws=<workspace>`).
- **Real File Manager**: Create unlimited nested folders and unlimited notebooks, switch between Grid and Details List view, drag-and-drop to organize, and right-click for actions.
- **Write Anywhere on the Page**: Click any spot on ruled, dot-grid, graph, or blank paper to type, drag text blocks anywhere, or draw with **Pen / Highlighter / Eraser**.

## Deploy Cloudflare Backend (Workers + D1)

```bash
cd worker
npx wrangler login
npx wrangler d1 create folio-studio-db
# Copy the returned database_id into worker/wrangler.toml
npx wrangler d1 execute folio-studio-db --remote --file=./schema.sql
npx wrangler deploy
```

After deploying, click **Cloud Sync** in Folio Studio and paste your Worker URL (e.g. `https://folio-studio-backend.your-name.workers.dev`).

## Deploy Frontend to Vercel

```bash
npx vercel --prod
```

Or import this GitHub repository directly in the [Vercel Dashboard](https://vercel.com/new) — no build command needed (static site).
