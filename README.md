<a href="https://dotmoon.vercel.app/snapsack"><img src="site/card.png" width="100%" alt="Snapsack. Describe a screenshot. Snapsack finds it."></a>

<div align="center">

# Describe a screenshot. Snapsack finds it.

Free, for Windows and Android.

[**Try it on the site**](https://dotmoon.vercel.app/snapsack) · [Download](https://github.com/dotmoonAI/snapsack/releases/latest)

</div>

You know the feeling. You took a screenshot of it, you are sure, and now there are two thousand of them. Write what you remember:

> that message I sent on Thursday

> the wifi password

> those red shoes

Days, names, places, what somebody wrote, what color it was. Typos are fine. The best one jumps out of the sack, and the next best stand beside it.

## How it works

Each screenshot is looked at once. A small copy goes to an AI, which writes down what is on it, and that note stays on your computer or your phone. When you search, an AI reads what you mean, your device looks through its notes, and if it’s a close call the AI picks the best of a few. It sees their notes for that, never your pictures.

Our server passes things on. It keeps no pictures and no notes. It only counts how many somebody used today. More in the [privacy page](https://dotmoon.vercel.app/privacy#snapsack).

Without internet it still finds what it already looked at. New screenshots fall in by themselves.

## Clear the sack

**Clear Sack** throws everything out at once, and it makes a show of it. It asks first, and you get a moment to bring them all back. After that the files are in your Recycle Bin, or in the trash of your phone.

## With your other apps

Pull the bow, turn on **Let your AI look in here**, and copy the setup. Then Moonwalk, or any app that speaks MCP, can ask Snapsack for a screenshot. It is off until you do, and it is for Windows.

## Keys

| | |
| --- | --- |
| <kbd>Enter</kbd> | Look for it. Again, and it gets big |
| <kbd>←</kbd> <kbd>→</kbd> | The next one |
| <kbd>Ctrl</kbd> <kbd>C</kbd> | Copy the picture |
| <kbd>Ctrl</kbd> <kbd>,</kbd> | Colors, folders and you |
| <kbd>Esc</kbd> | Back |

## Build it

```
cargo build --release
cd android && ./gradlew assembleRelease
```

`node tests/seek.test.mjs` checks the finding. `node tools/contest.mjs` lets AI models compete on the same screenshots, so the best free one gets the job.

Made by [DotMoon](https://dotmoon.vercel.app).
