# Does the second look catch wrong lines?

On 31 December the AI coding assistant used to build this project compared all 53 lines the agent had written for eleven Clark family clips with the frames, and marked 7 as wrong (`wrong-lines.txt`). No person has checked that marking yet. Most gave an action to the wrong person. All 7 had passed the first version of the check.

| Second look | Wrong lines refused | Right lines refused |
|---|---|---|
| Is told the line, then looks (`told-the-line.txt`) | 3 of 7 | 2 of 46 |
| Looks without being told, then another call compares (`blind-witness.txt`) | 6 of 7 | 7 of 46 |

A checker that reads the line first tends to see what it read. In `basket#2` it even wrote that the boy "blows bubbles", and there are none.

We use the second version. A right line that is refused leaves a quiet moment. A wrong line misleads somebody who cannot check it.

Limits: 53 lines, marked by an AI and not by a person, one run each, free models that changed between runs. In `hats#2` the line was refused for the wrong reason: the witness made the same mistake about who raised a hand.
