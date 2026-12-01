import assert from "node:assert/strict";
import { test } from "node:test";
import { flagToIso, isoToFlag, isValidIso } from "../src/flag.ts";

test("isValidIso", () => {
	assert.ok(isValidIso("SK"));
	assert.ok(isValidIso("sk"));
	assert.ok(!isValidIso("S"));
	assert.ok(!isValidIso("SKK"));
	assert.ok(!isValidIso("S1"));
});

test("isoToFlag", () => {
	assert.deepStrictEqual(isoToFlag("SK"), "🇸🇰");
	assert.deepStrictEqual(isoToFlag("us"), "🇺🇸");
	assert.deepStrictEqual(isoToFlag("bad"), "");
});

test("flagToIso is the inverse of isoToFlag", () => {
	for (const iso of ["SK", "US", "DE", "JP"]) {
		assert.deepStrictEqual(flagToIso(isoToFlag(iso)), iso);
	}
	assert.deepStrictEqual(flagToIso("not a flag"), "");
});
