// The boards on the page by session, so the notes pane and a note's chip reach the notes beside the chat.

import type { Board } from "./board.ts";

type State = { readonly board: Board | undefined; readonly current: string | undefined };
const NONE: State = { board: undefined, current: undefined };
const states = new Map<string, State>();
const readers = new Set<() => void>();

export function stateOf(session: string): State {
	return states.get(session) ?? NONE;
}

export function setState(session: string, next: Partial<State>): void {
	const state = { ...stateOf(session), ...next };
	if (state.board === undefined) states.delete(session);
	else states.set(session, state);
	for (const reader of readers) reader();
}

export function subscribe(reader: () => void): () => void {
	readers.add(reader);
	return () => readers.delete(reader);
}
