# Alabaster — The Household Ledger

[![make.fun](https://make.fun/badge/best-household-budget-site-20261126-1457.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457)
[![rank](https://make.fun/badge/best-household-budget-site-20261126-1457/albertod12-ops/alabaster-household-ledger/rank.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457)
[![reward](https://make.fun/badge/best-household-budget-site-20261126-1457/albertod12-ops/alabaster-household-ledger/reward.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457)

A zero-based household budget site in an editorial, quiet-luxury style: warm paper, deep ink, one emerald, one amber, one crimson. Built for the Mercer household, November 2026 — $6,400 in, every dollar assigned, $540 still ready to assign.

Five working views, all synced to one local store: a Command Desk with the 50/30/20 gauge, budget envelopes you can edit, an income-vs-spending chart and three moves for the week; a searchable Transaction Ledger with quick-add, inline category editing and CSV export; a Bills & Cash-Flow Calendar for December with mark-as-paid toggles; Sinking Funds plus a true Snowball-vs-Avalanche debt simulator; and a What-If Stress Test that answers in months of emergency-fund runway.

Everything runs offline from static files — no framework, no build step, no network calls, no external fonts. First load is index.html, one stylesheet and a tiny router; every view loads on demand. All figures are derived from one seed dataset and re-added by `node check.mjs`.

Run it locally: `node serve.ts`, then open http://localhost:8080. Check the seed: `node check.mjs`. Hand it in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

License: MIT.
