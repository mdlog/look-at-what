# Look at what?

When someone in a family video shouts "look at that!", this tells a blind listener what that was, using the name the family gave.

Family videos are full of pointing. "Oh, look at him!" Everyone laughs, and nobody says what happened. If you can't see the picture, the best moment of the video is the one you miss.

This agent lives on a [Fly.io Sprite](https://sprites.dev). It listens for those moments, looks at the frames, and answers in the first quiet second. If there is no quiet second, it holds the picture, speaks, and lets the video go on.

**Try it:** [look-at-what-capw4.sprites.app](https://look-at-what-capw4.sprites.app/), on the Sprite itself. Close your eyes and press play.

If the Sprite is asleep for good, there is a [copy that needs no server](https://mdlog.github.io/look-at-what/). It can only say one name, R.B., and it cannot search.

Made for Fly.io Hack-mas, December 2026.

## What a family does

1. Drop videos into a Box folder.
2. Later, find described copies in a second folder, next to a page called `Who is who.txt`.
3. Write a name on that page:

   ```
   beach.mp4 | p1 | a boy in a striped shirt, 1:12 = Dani
   ```

The next round, the agent says Dani instead of "a boy in a striped shirt". When it meets someone who sounds like Dani in another video, it writes `Dani?` on the page. That is a guess, and it never says a guess out loud. The family deletes the question mark, or writes the right name.

## How it works

| Step | Who does it |
|---|---|
| Fetch new videos, return described ones | Box connector |
| Write down every word with its time | Deepgram connector |
| Find "look at that", "what is that?", "there he goes", and the quiet around them | plain code, `src/moments.ts` |
| Say what was on screen at that moment | Gemini connector |
| Look again without knowing the line, then compare the two | Gemini connector |
| Refuse lines that point again, name a feeling, or use a name the family did not confirm | plain code, `src/lines.ts` |
| Speak it, measure it, find it a place or hold the picture | Deepgram connector, `src/place.ts`, `src/mix.ts` |
| Remember each moment in words, and find who it might be elsewhere | Pinecone connector |

The model suggests. Code decides what is spoken, when, and with whose name.

People are slots in every line (`{p1} sits on a pony`), so a new name changes old videos without asking the vision model again.

Pinecone holds one document per moment in a document index. The same text field is searched by meaning and by exact words, and Pinecone does the embedding.

## What it will not do

- **Recognise faces.** We tested it on ten family reels from the 1950s. It matched adults with children, so we took it out. Names come from the family, one video at a time.
- **Say how someone feels.** It says what they do.
- **Fill silence with guesses.** If the second check does not support a line, the moment stays unanswered and the page says so.

It can still be wrong. No blind listener has tested it yet, and that matters more than anything on this page.

## Does the second look help?

A model that is told the line first tends to see what it was told, so our second look never sees the line. It reports what is in the frames, and another call compares the two. On 53 lines from the demo films it refused all 4 wrong ones, where the version that read the line first refused 2. The price is real: it also refused 9 of the 49 right ones, against 3. We take that, because a refused line is a quiet moment and a wrong one misleads somebody who cannot check it. Four wrong lines is a small number, and later that day it let a wrong one through, out of seven new lines. Read [how we counted](docs/second-look/README.md) before you trust it.

For the demo films we then removed wrong lines by hand and put back right ones. Videos that come in through Box get no such help.

Things to know before you use it with your own videos: frames go to Google's Gemini and sound goes to Deepgram. On Gemini's free tier, Google may use what you send to improve its products. The Sprite holds no keys, but anything running on it can use the connectors it was given, so use a Box account that holds nothing else.

## Others who do this well

[Seeing AI](https://www.seeingai.com), [PiccyBot](https://www.piccybot.com) and [ViddyScribe](https://viddyscribe.com) describe a video you hand them. We found none that listens for the moment somebody points, and carries a confirmed name into the other videos. In the demo, we marked by eye which boy is the same in nine films.

## Run it

You need a Sprite with four connectors: Box, Deepgram, Gemini and Pinecone. Inside it:

```sh
sudo apt-get install -y ffmpeg
npm test                       # needs no connector
sh scripts/family-reels.sh     # prepares the demo clips
npm start                      # the player, on port 8080
node src/night.ts              # one round of Box work
```

The Pinecone index is called `look-moments`, with two string fields: `seen` (full-text search and `llama-text-embed-v2`) and `said` (full-text search).

There are no dependencies to install. Node runs the TypeScript as it is.

## The films

The first clip is from a [NOAA deep-sea dive](https://archive.org/details/noaa-oe-video-video-playlist-ex1304-greenlandshark) (NOAA Ocean Exploration, Northeast U.S. Canyons Expedition 2013, public domain). It is not a family video. We chose it because the shouting is real: "What is that? Wow. Wow." In the whole recording nobody says what it is. We cut off the title card, which gives it away, so the agent had to look.

The other clips are from the [Clark Family Home Movies](https://archive.org/search?query=clark+family+home+movies), 8 mm reels from 1949 to 1957, digitised by California Revealed and marked public domain at the Internet Archive. They have no sound, so every voice on them is ours. Names in the titles are the archive's.

Text is set in [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) by the Braille Institute, under the SIL Open Font License.

Code: MIT.
