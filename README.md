# Notes

Sticky notes on the sides of a chat, a plugin for [Pi Roam](https://www.npmjs.com/package/@earendil-works/pi-roam).

![A note tucked beside a chat, with its quote marked in the text](docs/notes.png)

## Install

With Pi Roam running:

```sh
git clone https://github.com/isagi-y0ichi/pi-notes
pi-roam plugin install "$PWD/pi-notes"
```

## Use

- **Add:** two-finger click (right-click) in the chat, then "Add note" or a colour. ⌘K has "Add note" too.
  Shift with the click gives the browser's own menu; links, pictures and fields always keep theirs.
- **Quote:** select text first. The note carries it, and the text stays marked in the chat.
- **Write:** click a note. Enter or a click elsewhere saves, Shift+Enter starts a line, and an empty note goes away.
- **Move:** drag it. It sticks to the nearer side, and to the message beside it. Where the margin is too narrow it
  tucks into the edge and slides out under the pointer.
- **Give it to the agent:** type `~` in the message, drop the note on the message box, or press Reference. The agent
  reads the note's words and its quote. Paste text puts the words in the message instead.
- **Step through:** the Notes pane, from the "+" of the session's tabs. ↑ and ↓ go from note to note.

Notes flutter with the speed of the scroll. With the system's "reduce motion" on, they stay still.

## Colours and font

Your settings have a Notes section (the account menu, or the gear in the Notes pane):

- **Colours:** add any colour, or press one to take it off. Words turn light on a dark one. Notes keep their colour
  even after it is taken off.
- **Font:** the handwriting it comes with, Pi Roam's own, or your own WOFF2, WOFF, TTF or OTF of at most 1 MB.

![The Notes section of the settings](docs/settings.png)

Both are yours alone and follow you to every browser.

## Good to know

- Notes are yours alone, kept by your Pi per session, at most 200 each. The agent sees only those you reference.
- A reference is a snapshot: changing the note later doesn't change a message already written.
- A note's id comes from its first words and never changes.
- Deleting a session for good deletes its notes; archiving keeps them.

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

The handwriting is [Shantell Sans](https://github.com/arrowtype/shantell-sans), under the [SIL Open Font License](fonts/LICENSE).
