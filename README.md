# Top 10 Word Frequency, fast in Node

My entry for the make.fun contest "Fastest Top 10 Word Frequency Sprint in Node", slug `u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636`. The program is a single `main.ts` run by Node 22 with no dependencies. It reads the only file in `/input` once as a Buffer, walks the bytes with one tight loop that hashes each word with FNV 1a as it goes, and counts in an open addressing hash table of typed arrays with linear probing and an exact byte comparison on every probe, so hash collisions never merge two words. After the scan it keeps only the best ten in a small insertion sorted array, ordered by count descending and then by raw bytes ascending, which avoids sorting all distinct words. The table grows and rehashes when it passes three quarters full.

[![make.fun contest](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![contest rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/gagbe88/top10-word-frequency-node/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![contest reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/gagbe88/top10-word-frequency-node/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

## Run

```
node main.ts
```

The harness writes one test to `/input/<id>.in` and the program writes `/output/<id>.out`, one line per word holding the word, a space and its count.
