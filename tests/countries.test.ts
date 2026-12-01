import assert from "node:assert/strict";
import { test } from "node:test";
import { SEED } from "../scripts/_seed.ts";
import { isoToFlag } from "../src/flag.ts";
import {
	byContinent,
	byDialCode,
	byIso,
	byIso3,
	byNumeric,
	CONTINENTS,
	COUNTRIES,
	type ContinentCode,
	DIAL_CODE_MAP,
	DIAL_CODES_DESC,
	ISO_MAP,
} from "../src/mod.ts";

const EXPECTED_COUNT = 234;

test("data: generated COUNTRIES is in sync with the seed (run `pnpm run gen`)", () => {
	assert.deepStrictEqual(
		COUNTRIES.map((c) => c.iso),
		SEED.map((s) => s.iso),
	);
	for (const s of SEED) {
		const c = byIso(s.iso)!;
		// the seed fields are authoritative and must never be mutated by enrichment
		assert.deepStrictEqual(
			{ name: c.name, dialCode: c.dialCode, flag: c.flag },
			{
				name: s.name,
				dialCode: s.dialCode,
				flag: s.flag,
			},
		);
	}
});

test("data: expected membership count", () => {
	assert.deepStrictEqual(COUNTRIES.length, EXPECTED_COUNT);
});

test("data: every field is well-formed", () => {
	const validContinents = new Set(Object.keys(CONTINENTS));
	for (const c of COUNTRIES) {
		assert.ok(/^[A-Z]{2}$/.test(c.iso), `bad iso: ${c.iso}`);
		assert.ok(/^[A-Z]{3}$/.test(c.iso3), `bad iso3: ${c.iso} ${c.iso3}`);
		assert.ok(/^\d{3}$/.test(c.numeric), `bad numeric: ${c.iso} ${c.numeric}`);
		assert.ok(c.name.length > 0, `empty name: ${c.iso}`);
		assert.ok(c.nativeName.length > 0, `empty nativeName: ${c.iso}`);
		assert.ok(/^\d+$/.test(c.dialCode), `bad dialCode: ${c.iso} ${c.dialCode}`);
		assert.ok(/^[A-Z]{3}$/.test(c.currency), `bad currency: ${c.iso} ${c.currency}`);
		assert.ok(
			validContinents.has(c.continent),
			`bad continent: ${c.iso} ${c.continent}`,
		);
		assert.ok(typeof c.capital === "string", `bad capital: ${c.iso}`);
	}
});

test("data: iso / iso3 / numeric are unique", () => {
	for (const key of ["iso", "iso3", "numeric"] as const) {
		const values = COUNTRIES.map((c) => c[key]);
		assert.deepStrictEqual(new Set(values).size, values.length, `duplicate ${key}`);
	}
});

test("data: flag emoji matches the ISO code", () => {
	for (const c of COUNTRIES) {
		assert.deepStrictEqual(isoToFlag(c.iso), c.flag, `flag mismatch for ${c.iso}`);
	}
});

test("lookups: maps are derived consistently from COUNTRIES", () => {
	assert.deepStrictEqual(ISO_MAP.size, COUNTRIES.length);
	for (const c of COUNTRIES) {
		assert.deepStrictEqual(ISO_MAP.get(c.iso), c);
		assert.ok(DIAL_CODE_MAP.get(c.dialCode)?.includes(c));
	}
	const flat = [...DIAL_CODE_MAP.values()].flat();
	assert.deepStrictEqual(flat.length, COUNTRIES.length);
});

test("lookups: DIAL_CODES_DESC is unique and sorted longest-first", () => {
	const unique = new Set(COUNTRIES.map((c) => c.dialCode));
	assert.deepStrictEqual(DIAL_CODES_DESC.length, unique.size);
	for (let i = 1; i < DIAL_CODES_DESC.length; i++) {
		assert.ok(
			DIAL_CODES_DESC[i - 1].length >= DIAL_CODES_DESC[i].length,
			`not longest-first at ${i}`,
		);
	}
	// the longest-first invariant is what makes paste prefix detection correct
	assert.ok(DIAL_CODES_DESC.indexOf("1684") < DIAL_CODES_DESC.indexOf("1"));
});

test("byIso: case-insensitive, miss returns undefined", () => {
	assert.deepStrictEqual(byIso("SK")?.name, "Slovakia");
	assert.deepStrictEqual(byIso("sk")?.name, "Slovakia");
	assert.deepStrictEqual(byIso("ZZ"), undefined);
});

test("byIso3 / byNumeric", () => {
	assert.deepStrictEqual(byIso3("svk")?.iso, "SK");
	assert.deepStrictEqual(byNumeric("703")?.iso, "SK");
	assert.deepStrictEqual(byNumeric(703)?.iso, "SK");
	assert.deepStrictEqual(byNumeric("4")?.iso, "AF"); // zero-pad "004"
	assert.deepStrictEqual(byIso3("ZZZ"), undefined);
});

test("byDialCode: shared +1 returns the whole NANP group, accepts +", () => {
	const plain = byDialCode("1");
	const plus = byDialCode("+1");
	assert.deepStrictEqual(plain, plus);
	assert.ok(plain.length > 1);
	const isos = plain.map((c) => c.iso);
	assert.ok(isos.includes("US") && isos.includes("CA"));
	assert.deepStrictEqual(byDialCode("000"), []);
});

test("byContinent: returns the right bucket", () => {
	const eu = byContinent("EU");
	assert.ok(eu.some((c) => c.iso === "SK"));
	assert.ok(!eu.some((c) => c.iso === "US"));
	// every country is reachable through exactly one continent bucket
	const total = (Object.keys(CONTINENTS) as ContinentCode[]).reduce(
		(n, k) => n + byContinent(k).length,
		0,
	);
	assert.deepStrictEqual(total, COUNTRIES.length);
});
