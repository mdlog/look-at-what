# Does the second look catch wrong lines?

The agent wrote 53 lines for eleven Clark family clips. All of them had passed the first version of the second look. On 31 December we compared every line with the frames of its moment and asked: do these frames show it? Four lines failed (`wrong-lines.txt`). Then both versions judged all 53.

| Second look | Wrong lines refused | Right lines refused |
|---|---|---|
| Is told the line, then looks (`told-the-line.txt`) | 2 of 4 | 3 of 49 |
| Looks without being told, then another call compares (`blind-witness.txt`) | 4 of 4 | 9 of 49 |

In `basket#2` the first version wrote that the boy "blows bubbles". There are none. It had read that in the line it was checking.

We use the second version. A right line that is refused leaves a quiet moment. A wrong line misleads somebody who cannot check it.

## How far to trust this

- Four wrong lines is very few. One more or less changes the picture.
- The marking was done by the AI coding assistant that helped build this project. No person has checked it yet.
- The first marking was poor. It used three frames for each line and called seven lines wrong. With eight frames, enlarged where needed, three of those turned out to be right: in `hats#2` the boy does salute, between the three frames. The notes in `lines.json` say which. We corrected this after seeing both results, and only looked again at the seven, so some of the 49 may be wrong too.
- One run each, on free models that changed between runs.
- The word WRONG or right in the two log files is the first marking. The table uses the corrected one.

`node scripts/judge-the-judge.ts` runs it again.
