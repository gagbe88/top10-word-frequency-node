# Top Ten Word Frequency Sprint

A byte level word counter for the make.fun contest `u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636`. Judged on exactness first and CPU second, so the counting avoids strings entirely and only builds the few words that can reach the top ten.

[![make.fun contest](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![contest rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/gagbe88/top10-word-frequency-node/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![contest reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/gagbe88/top10-word-frequency-node/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

## Usage

```
node main.ts                # reads the single .in file under /input/
node main.ts path.in        # explicit input, useful for testing
node main.ts --bench        # edge cases, a reference cross check, timings
```

Output goes to `/output/<id>.out`, with `output/<id>.out` as a fallback. Each line is a word and its count, highest count first, ties broken by the word itself in ascending order.

## Method

The whole file is read into one Buffer and scanned where it sits. Reading past the end of a Buffer gives `undefined`, and every comparison against `undefined` is false, so the scanner needs neither bounds checks nor a padded copy of the file. Separators are space, tab, line feed and carriage return, all at or below byte 32, while every word byte is above it, so a single unsigned comparison splits the stream.

Words are hashed with FNV-1a as they are scanned. Counts live in an open addressing table backed by typed arrays, keyed on the hash plus the word length, with a byte comparison on a hit, so no string is created per occurrence. Empty slots carry a reserved hash value, which saves an occupancy array on every probe. The table doubles when it passes a load factor of three fifths.

The top ten is a fixed size heap holding only the ten best entries seen so far, which is a partial selection rather than a full sort. A candidate is materialised as a string only when its count can still reach the heap, and the lexicographic tie break runs on those few.

`--bench` checks a list of edge cases against a Map based reference, compares the whole pipeline against that reference on a 400 thousand word text, then times six million words. On this machine the six million word run lands between 0.17 and 0.21 seconds, so between 30 and 36 million words per second. The timed section runs before the reference checks, because the map those checks build leaves a heap that pushed a major collection into the middle of the measurement.
