# Mortgage Scenario Lab

A React + Vite mortgage projection tool for comparing an NZHL-matched current mortgage projection against extra repayment scenarios.

## Features

- Calibrates the current projection to match the NZHL countdown shown in the source screenshots.
- Lets you test extra weekly, fortnightly, or monthly repayments.
- Shows payoff timing, approximate interest impact, and visual payoff difference charts.
- Uses the loan account figures from the NZHL screenshots as default data.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Deployment

This repo is configured to deploy `dist/` to GitHub Pages via GitHub Actions on every push to `main`.
