// Keeps each person's notes by session, and forgets them with the session or the person.

import {
	allow,
	and,
	arr,
	constant,
	contribute,
	defineFacet,
	deny,
	eq,
	inArray,
	invalid,
	json,
	method,
	obj,
	PersonId,
	queries,
	query,
	SessionId,
	str,
} from "@earendil-works/pi-roam/v1";
import { PersonsRemoved } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { FONTS_MAX, FontData, FontId, FontName, Fonts, NOTES_MAX, Note, Notes } from "./contract.ts";
import { notesPlugin } from "./plugin.ts";
import { FontChoice, Hidden, Swatches, TextChoice } from "./preferences.ts";

const Whose = { person: PersonId, session: SessionId };

const Rows = notesPlugin.table("notes", {
	version: 1,
	columns: { ...Whose, key: str(), note: json(Note, { version: 1 }) },
	key: ["person", "session", "key"],
});

const FontRows = notesPlugin.table("fonts", {
	version: 1,
	columns: { person: PersonId, id: str(), name: str(), data: str() },
	key: ["person", "id"],
});

const FontFace = obj({ id: FontId, name: FontName });

const FontStore = notesPlugin.local("font-store", {
	version: 1,
	params: {},
	members: {
		fonts: queries(FontFace, { of: PersonId }),
		add: method(obj({ person: PersonId, id: FontId, name: FontName, data: FontData })),
		remove: method(obj({ person: PersonId, id: FontId })),
		data: method(obj({ person: PersonId, id: FontId }), str()),
		forgetPersons: method(obj({ persons: arr(PersonId) })),
	},
});

const Store = notesPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		notes: queries(Note, { of: obj(Whose) }),
		put: method(obj({ ...Whose, note: Note })),
		remove: method(obj({ ...Whose, key: str() })),
		forgetSession: method(obj({ session: SessionId })),
		forgetPersons: method(obj({ persons: arr(PersonId) })),
	},
});

export default defineFacet((host) => {
	host.serve(Store, (_params, self) => {
		const rows = self.table(Rows);
		return {
			notes: self.queries(
				rows,
				{ map: ({ note }) => note },
				{
					of: ({ person, session }: { person: PersonId; session: SessionId }) =>
						query(Rows).where((row) => and(eq(row.person, person), eq(row.session, session))),
				},
			),
			put: ({ person, session, note }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(rows, { person, session, key: note.key })) === undefined) {
						const mine = query(Rows).where((row) => and(eq(row.person, person), eq(row.session, session)));
						const kept = await tx.page(rows, mine, NOTES_MAX);
						if (kept.items.length >= NOTES_MAX) throw invalid("args", `notes: at most ${NOTES_MAX} in a session`);
					}
					tx.put(rows, { person, session, key: note.key, note });
					return null;
				}, ctx),
			remove: ({ person, session, key }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(rows, { person, session, key });
					return null;
				}, ctx),
			forgetSession: ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(rows, (row) => eq(row.session, session));
					return null;
				}, ctx),
			forgetPersons: ({ persons }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(rows, (row) => inArray(row.person, persons));
					return null;
				}, ctx),
		};
	});
	host.serve(
		Notes,
		({ session }, _principal, { person }, self) => {
			const store = self.get(Store, {});
			const mine = self.liveQuery(store.notes.of, { person, session }, { first: NOTES_MAX });
			return {
				notes: self.derive([mine], ([{ rows }]) => rows),
				put: (note, ctx) => store.put({ person, session, note }, ctx),
				remove: ({ key }, ctx) => store.remove({ person, session, key }, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({ person: principal.person }) : NOT_PERSON),
		},
	);
	host.serve(FontStore, (_params, self) => {
		const rows = self.table(FontRows);
		return {
			fonts: self.queries(
				rows,
				{ map: ({ id, name }) => ({ id, name }) },
				{ of: (person: PersonId) => query(FontRows).where((row) => eq(row.person, person)) },
			),
			add: (font, ctx) =>
				self.tx(async (tx) => {
					const kept = await tx.page(
						rows,
						query(FontRows).where((row) => eq(row.person, font.person)),
						FONTS_MAX,
					);
					if (kept.items.length >= FONTS_MAX) throw invalid("args", `notes: at most ${FONTS_MAX} fonts`);
					tx.put(rows, font);
					return null;
				}, ctx),
			remove: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(rows, key);
					return null;
				}, ctx),
			data: (key, ctx) =>
				self.tx(async (tx) => {
					const font = await tx.get(rows, key);
					if (font === undefined) throw invalid("args", "notes: no such font");
					return font.data;
				}, ctx),
			forgetPersons: ({ persons }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(rows, (row) => inArray(row.person, persons));
					return null;
				}, ctx),
		};
	});
	host.serve(
		Fonts,
		(_params, _principal, { person }, self) => {
			const store = self.get(FontStore, {});
			const mine = self.liveQuery(store.fonts.of, person, { first: FONTS_MAX });
			return {
				fonts: self.derive([mine], ([{ rows }]) => rows),
				add: (font, ctx) => store.add({ person, ...font }, ctx),
				remove: ({ id }, ctx) => store.remove({ person, id }, ctx),
				data: ({ id }, ctx) => store.data({ person, id }, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({ person: principal.person }) : NOT_PERSON),
		},
	);
	contribute(host, notesPlugin.id("look"), (self) =>
		self.contribute(Preferences, [Swatches, FontChoice, TextChoice, Hidden]),
	);
	contribute(host, notesPlugin.id("forget"), (self) => {
		const store = self.get(Store, {});
		self.contribute(SessionRemoved, async (session, ctx) => void (await store.forgetSession({ session }, ctx)));
		self.contribute(PersonsRemoved, async (persons, ctx) => {
			await store.forgetPersons({ persons: [...persons] }, ctx);
			await self.get(FontStore, {}).forgetPersons({ persons: [...persons] }, ctx);
		});
	});
});

const NOT_PERSON = deny("notes: only a person has notes");
