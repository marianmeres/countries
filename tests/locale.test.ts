import assert from "node:assert/strict";
import { test } from "node:test";
import {
	BUILTIN_LOCALES,
	COUNTRIES,
	getName,
	getRegisteredLocale,
	hasLocale,
	loadLocale,
	registerLocale,
} from "../src/mod.ts";

test("en is the always-available default", () => {
	assert.ok(hasLocale("en"));
	const en = getRegisteredLocale("en")!;
	assert.deepStrictEqual(en.SK, "Slovakia");
	assert.deepStrictEqual(getName("SK"), "Slovakia");
	assert.deepStrictEqual(getName("SK", "en"), "Slovakia");
});

test("loadLocale('en') resolves to the English names", async () => {
	const en = await loadLocale("en");
	for (const c of COUNTRIES) assert.deepStrictEqual(en[c.iso], c.name);
});

test("loadLocale('sk') lazily loads and covers every country", async () => {
	const sk = await loadLocale("sk");
	assert.deepStrictEqual(sk.SK, "Slovensko");
	assert.deepStrictEqual(sk.DE, "Nemecko");
	for (const c of COUNTRIES) {
		assert.ok(
			typeof sk[c.iso] === "string" && sk[c.iso].length > 0,
			`missing sk for ${c.iso}`,
		);
	}
	// once loaded it is synchronously available
	assert.ok(hasLocale("sk"));
	assert.deepStrictEqual(getName("DE", "sk"), "Nemecko");
});

test("getName falls back to English for unknown locale entries", () => {
	registerLocale("xx", { SK: "Slovensko-XX" }); // partial locale
	assert.deepStrictEqual(getName("SK", "xx"), "Slovensko-XX");
	assert.deepStrictEqual(getName("DE", "xx"), "Germany"); // falls back to English
	assert.deepStrictEqual(getName("ZZ", "xx"), undefined); // unknown iso
});

test("registerLocale round-trips (case-insensitive code)", () => {
	registerLocale("Fr", { SK: "Slovaquie" });
	assert.deepStrictEqual(getName("SK", "fr"), "Slovaquie");
	assert.ok(hasLocale("FR"));
});

test("loadLocale rejects unknown, unregistered locales", async () => {
	await assert.rejects(
		() => loadLocale("zz"),
		(e: unknown) => e instanceof Error && e.message.includes("Unknown locale"),
	);
});

test("BUILTIN_LOCALES advertises en + sk", () => {
	assert.ok(BUILTIN_LOCALES.includes("en"));
	assert.ok(BUILTIN_LOCALES.includes("sk"));
});
