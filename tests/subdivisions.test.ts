import assert from "node:assert/strict";
import { test } from "node:test";
import { byIso } from "../src/mod.ts";
import CA from "../src/subdivisions/ca.ts";
import US from "../src/subdivisions/us.ts";
import {
	BUILTIN_SUBDIVISIONS,
	getRegisteredSubdivisions,
	hasSubdivisions,
	loadSubdivisions,
	registerSubdivisions,
	type Subdivision,
} from "../src/subdivisions.ts";

function assertIntegrity(list: Subdivision[], allowedCategories: string[]) {
	const codes = new Set<string>();
	let prevName = "";
	for (const s of list) {
		assert.ok(/^[A-Z]{2}$/.test(s.code), `bad code: ${s.code}`);
		assert.ok(!codes.has(s.code), `duplicate code: ${s.code}`);
		codes.add(s.code);
		assert.ok(s.name.length > 0, `empty name for ${s.code}`);
		assert.ok(
			allowedCategories.includes(s.category),
			`bad category for ${s.code}: ${s.category}`,
		);
		assert.ok(prevName < s.name, `not sorted by name at ${s.name}`);
		prevName = s.name;
	}
}

test("US: 57 entries (50 states + DC + 6 outlying areas), sorted, unique", () => {
	assert.deepStrictEqual(US.length, 57);
	assertIntegrity(US, ["state", "district", "outlying area"]);

	const byCategory = Object.groupBy(US, (s) => s.category);
	assert.deepStrictEqual(byCategory["state"]?.length, 50);
	assert.deepStrictEqual(byCategory["district"]?.length, 1);
	assert.deepStrictEqual(byCategory["outlying area"]?.length, 6);

	assert.deepStrictEqual(US.find((s) => s.code === "MI")?.name, "Michigan");
	assert.deepStrictEqual(US.find((s) => s.code === "DC")?.category, "district");
	assert.deepStrictEqual(US.find((s) => s.code === "PR")?.category, "outlying area");
});

test("CA: 13 entries (10 provinces + 3 territories), sorted, unique", () => {
	assert.deepStrictEqual(CA.length, 13);
	assertIntegrity(CA, ["province", "territory"]);

	const byCategory = Object.groupBy(CA, (s) => s.category);
	assert.deepStrictEqual(byCategory["province"]?.length, 10);
	assert.deepStrictEqual(byCategory["territory"]?.length, 3);

	assert.deepStrictEqual(CA.find((s) => s.code === "QC")?.name, "Quebec");
	assert.deepStrictEqual(
		CA.filter((s) => s.category === "territory").map((s) => s.code),
		["NT", "NU", "YT"],
	);
});

test("subdivision codes are country-scoped suffixes, not global", () => {
	// The same two letters mean different things per namespace — by design
	// (`code` is the ISO 3166-2 suffix; the full code is `<country>-<code>`).
	assert.deepStrictEqual(US.find((s) => s.code === "CA")?.name, "California");
	assert.deepStrictEqual(byIso("CA")?.name, "Canada");
	assert.deepStrictEqual(CA.find((s) => s.code === "SK")?.name, "Saskatchewan");
	assert.deepStrictEqual(byIso("SK")?.name, "Slovakia");
});

test("US outlying areas that are also ISO 3166-1 countries share their name", () => {
	for (const s of US.filter((x) => x.category === "outlying area")) {
		const country = byIso(s.code);
		if (country) {
			assert.deepStrictEqual(s.name, country.name, `name mismatch for ${s.code}`);
		}
	}
});

test("BUILTIN_SUBDIVISIONS advertises CA + US, all valid country codes", () => {
	assert.deepStrictEqual([...BUILTIN_SUBDIVISIONS].sort(), ["CA", "US"]);
	for (const iso of BUILTIN_SUBDIVISIONS) {
		assert.ok(byIso(iso), `${iso} is not a known country`);
	}
});

test("loadSubdivisions lazily loads bundled lists (case-insensitive, cached)", async () => {
	// bundled but not loaded yet: available, but not synchronously
	assert.ok(hasSubdivisions("CA"));
	assert.deepStrictEqual(getRegisteredSubdivisions("CA"), undefined);

	const ca = await loadSubdivisions("ca");
	assert.strictEqual(ca, CA); // same module instance as the static import
	// once loaded it is synchronously available and cached
	assert.strictEqual(getRegisteredSubdivisions("CA"), CA);
	assert.strictEqual(await loadSubdivisions("CA"), CA);

	assert.strictEqual(await loadSubdivisions("US"), US);
});

test("loadSubdivisions resolves [] for countries without a list", async () => {
	assert.ok(!hasSubdivisions("SK"));
	assert.deepStrictEqual(await loadSubdivisions("SK"), []);
	assert.deepStrictEqual(await loadSubdivisions("ZZ"), []);
	// resolving to [] must not register anything
	assert.deepStrictEqual(getRegisteredSubdivisions("SK"), undefined);
	assert.ok(!hasSubdivisions("SK"));
});

test("registerSubdivisions round-trips (case-insensitive) and can override", async () => {
	const de: Subdivision[] = [{ code: "BY", name: "Bavaria", category: "state" }];
	registerSubdivisions("de", de);
	assert.ok(hasSubdivisions("DE"));
	assert.strictEqual(getRegisteredSubdivisions("DE"), de);
	assert.strictEqual(await loadSubdivisions("De"), de);

	// registered lists take precedence over bundled ones
	const usOverride: Subdivision[] = [
		{
			code: "MI",
			name: "Michigan",
			category: "state",
		},
	];
	registerSubdivisions("US", usOverride);
	assert.strictEqual(await loadSubdivisions("US"), usOverride);
	// restore the bundled list for any later tests
	registerSubdivisions("US", US);
});
