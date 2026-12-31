# Notes

Sticky notes on the sides of your [Pi Roam](https://github.com/earendil-works/pi/tree/main/apps/roam) chats. Quote what the
agent said, drag notes around, and drop one on the message box to hand it to the agent.

[![Adding a note, quoting text, dragging it across and dropping it on the message](docs/demo.gif)](docs/demo.mp4)

[Watch it in full quality](docs/demo.mp4). The demo runs on a throwaway Pi with made-up data and scripted answers.

## Install

You need [Pi Roam](https://github.com/earendil-works/pi/tree/main/apps/roam) 1.12 or later. On the Plugins page choose
**Add plugin**, or run this while Pi Roam is running:

```sh
pi-roam plugin install git:github.com/isagi-y0ichi/pi-notes
```

To update it later: `pi-roam plugin update git:github.com/isagi-y0ichi/pi-notes`.

## What it does

- **Add a note.** Right-click (two-finger click) in the chat and pick "Add note" or a colour. ⌘K has "Add note" too.
- **Quote.** Select text first. The note carries the quote, and the text stays marked in the chat.
- **Move it.** Drag a note to either side. It sticks to the message beside it and flutters as you scroll.
- **Hand it to the agent.** Drop the note on the message box, type `~`, or press @ under an open note. The agent reads the
  note and its quote.
- **Find it again.** The Notes pane, under the "+" of the session's tabs, lists them all. Search, or step with ↑ and ↓.
- **Pile them up.** Notes on one spot show as a pile with a count. Press the count for the next.
- **Put them away.** The eye in the pane hides every note until you want them back.

![Two notes beside a chat, one with its quote marked in the text](docs/notes.png)

### Writing

Click a note to write. Enter or a click elsewhere saves, Shift+Enter starts a new line, and an empty note goes away.
Shift with a right-click gives the browser's own menu.

### Make it yours

The gear in the Notes pane opens the settings:

- **Colours:** press + to mix one, or press a colour to take it off. Words turn light on a dark note.
- **Text:** the size, and where it stands on the note.
- **Font:** the handwriting it comes with, Pi Roam's own, or your own WOFF2, WOFF, TTF or OTF of at most 1 MB.

![Mixing a new note colour in the settings](docs/settings.png)

## Good to know

- Notes are yours alone, kept by your own Pi. The agent sees only the ones you hand it.
- Handing over a note is a snapshot: changing the note later doesn't change a message already sent.
- A session holds up to 200 notes. Deleting a session for good deletes its notes; archiving keeps them.
- With the system's "reduce motion" on, notes stay still.

## Develop

```sh
npm install --ignore-scripts
npm run check
npm test        # needs Node 26.15 and Chrome or Chromium (CHROMIUM_BIN names one it doesn't find)
```

`board.ts` is the notes beside the chat (placing, dragging, writing, wind), `paper.ts` one sheet of paper, `server.ts`
the store, `worker.ts` what the agent reads. The board finds the chat by Pi Roam's `data-transcript-scroller`,
`data-scroll-anchor` and `data-composer` attributes, which are not part of its plugin API: look there first if a Pi
Roam update breaks it. Tested with Pi Roam 1.12.0.

## License

[MIT](LICENSE). The handwriting is [Shantell Sans](https://github.com/arrowtype/shantell-sans), under the
[SIL Open Font License](fonts/LICENSE). This is a community plugin, not made or endorsed by Earendil.
