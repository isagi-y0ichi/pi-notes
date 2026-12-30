// The notes on the server: each person's own, and gone with their session.
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	sessionOf,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner,
	type PagePerson,
	person,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { FONTS_MAX, Fonts, type Note, Notes } from "../contract.ts";
import { agentText } from "../worker.ts";
import { installed } from "./chat.ts";

const NOTE: Note = {
	key: "k1",
	id: "batch-job",
	text: "Batch job",
	quote: "",
	color: "Lemon",
	side: "left",
	inset: 0.5,
	conversation: "1",
	anchor: "entry:8",
	offset: 12,
};

let t: TestServer;
let ann: PagePerson;
let session: SessionId;
let home: WorkspaceId;
beforeEach(async () => {
	t = await testServer({ plugins: [await installed()] }, context);
	ann = await owner(t, context);
	const folder = ids.folder(await mkdtemp(join(tmpdir(), "pi-notes-")));
	session = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: ann.person } as const;
		const pi = await things.pi({}, ctx);
		({ workspace: home } = await makeWorkspace(
			things,
			Project,
			{ workspace: pi, name: "Home", input: { folder }, by },
			ctx,
		));
		const made = await makeWorkspace(things, SessionWorkspace, { workspace: home, name: "Lag", input: {}, by }, ctx);
		return sessionOf(made.workspace);
	}, context);
});
afterEach(() => t?.close(context));

/** `who`'s notes in the session once `done` says they are as expected. */
async function notesOf(who: PagePerson, done: (notes: readonly Note[]) => boolean): Promise<readonly Note[]> {
	return (await t.client(who, context)).root(
		async (ctx) => until((await ctx.get(Notes, { session })).notes, done, within("the notes", ctx)),
		context,
	);
}

async function as(who: PagePerson, act: "put" | "remove", note: Note): Promise<void> {
	await (await t.client(who, context)).root(async (ctx) => {
		const notes = await ctx.get(Notes, { session });
		await (act === "put" ? notes.put(note, ctx) : notes.remove({ key: note.key }, ctx));
	}, context);
}

it("keeps, changes and removes a person's note, which nobody else gets", async () => {
	const bob = await person(t, { name: "Bob" }, context);
	await as(ann, "put", NOTE);
	assert.deepEqual(await notesOf(ann, (notes) => notes.length === 1), [NOTE]);
	assert.deepEqual(await notesOf(bob, () => true), []);
	await as(bob, "remove", NOTE);
	await as(ann, "put", { ...NOTE, text: "Batch job owner" });
	assert.equal((await notesOf(ann, (notes) => notes[0]?.text !== "Batch job"))[0]?.text, "Batch job owner");
	await as(ann, "remove", NOTE);
	assert.deepEqual(await notesOf(ann, (notes) => notes.length === 0), []);
});

it("forgets a session's notes with the session", async () => {
	await as(ann, "put", NOTE);
	await (await t.client(ann, context)).root(async (ctx) => {
		const move = withTicks(await ctx.get(Workspace, { workspace: home }), "move")!;
		await move.removeWorkspace({ workspace: session }, ctx);
	}, context);
	assert.deepEqual(await notesOf(ann, (notes) => notes.length === 0), []);
});

it("tells the agent the note and the text it is about", () => {
	const text = agentText({ ...NOTE, quote: "each write queues" });
	assert.match(text, /sticky note: Batch job\n.*"each write queues"/);
});

it("keeps a person's fonts for them alone, up to the limit", async () => {
	const bob = await person(t, { name: "Bob" }, context);
	const font = (n: number) => ({ id: `f${n}`, name: `Font ${n}`, data: "AAEC" });
	await (await t.client(ann, context)).root(async (ctx) => {
		const fonts = await ctx.get(Fonts, {});
		for (let n = 0; n < FONTS_MAX; n++) await fonts.add(font(n), ctx);
		await assert.rejects(async () => fonts.add(font(99), ctx));
		await until(fonts.fonts, (all) => all.length === FONTS_MAX, within("the fonts", ctx));
		assert.equal(await fonts.data({ id: "f3" }, ctx), "AAEC");
		await fonts.remove({ id: "f3" }, ctx);
		await until(fonts.fonts, (all) => all.length === FONTS_MAX - 1, within("one fewer", ctx));
	}, context);
	await (await t.client(bob, context)).root(async (ctx) => {
		const fonts = await ctx.get(Fonts, {});
		assert.deepEqual(await until(fonts.fonts, () => true, within("no fonts", ctx)), []);
		await assert.rejects(async () => fonts.data({ id: "f4" }, ctx));
	}, context);
});
