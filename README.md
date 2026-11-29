# Español FSRS (Expo / React Native)

Illustrated conversational Spanish cloze flashcard app powered by an **FSRS-4.5** spaced repetition engine, **25 custom watercolor/gouache scene illustrations**, native Spanish text-to-speech (`expo-speech`), haptic feedback, and offline persistence (`AsyncStorage`).

## Quick Start (Expo Go)

```bash
cd spanish-fsrs-expo
npm install
npx expo start
```

Scan the QR code with **Expo Go** on iOS or Android, or press `w` to run in a web browser.

## Push to GitHub

```bash
git init
git add .
git commit -m "Initial illustrated Spanish FSRS Expo app"
git branch -M main
git remote add origin https://github.com/<your-username>/spanish-fsrs-expo.git
git push -u origin main
```

## Project Structure

- `app/_layout.tsx` — Root SafeArea + DeckProvider + Expo Router stack
- `app/(tabs)/index.tsx` — Study screen (Type Answer + Flip modes, accent bar, audio, lightbox, FSRS ratings, Undo, Cram Mode)
- `app/(tabs)/deck.tsx` — Searchable & filterable illustrated gallery of all 25 cards
- `app/(tabs)/stats.tsx` — FSRS desired retention controls, deck mastery bar, memory metrics, JSON Share/Import
- `src/lib/fsrs.ts` — Typed FSRS-4.5 scheduler matching `ts-fsrs` / `py-fsrs` card schema
- `src/data/cards.ts` — Top 25 conversational Spanish dataset + Metro static image map
- `assets/cards/es_0001.jpg`–`es_0025.jpg` — 25 custom 16:9 illustrations (optimized for mobile)
