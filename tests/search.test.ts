import assert from "node:assert/strict";
import { test } from "node:test";
import { loadLocale } from "../src/mod.ts";
import { createCountrySearch } from "../src/search.ts";

const first = (arr: { iso: string }[]) => arr[0]?.iso;

test("search: prefix on English name", () => {
	const cs = createCountrySearch();
	assert.deepStrictEqual(first(cs.search("germ")), "DE");
	assert.deepStrictEqual(first(cs.search("slovak")), "SK");
});

test("search: by code (alpha-2 / alpha-3)", () => {
	const cs = createCountrySearch();
	assert.deepStrictEqual(first(cs.search("deu")), "DE"); // alpha-3
	assert.ok(cs.search("sk", "exact").some((c) => c.iso === "SK")); // alpha-2
});

test("search: fuzzy tolerates typos", () => {
	const cs = createCountrySearch();
	const res = cs.search("germny", "fuzzy", { maxDistance: 2 });
	assert.ok(
		res.some((c) => c.iso === "DE"),
		"expected Germany in fuzzy results",
	);
});

test("search: accent-insensitive via alias", () => {
	const cs = createCountrySearch();
	// CI native name is "Côte d'Ivoire"; alias "Cote d'Ivoire" should match unaccented
	assert.ok(cs.search("cote").some((c) => c.iso === "CI"));
});

test("search: common aliases (USA, UK, Holland)", () => {
	const cs = createCountrySearch();
	assert.ok(cs.search("USA").some((c) => c.iso === "US"));
	assert.ok(cs.search("uk").some((c) => c.iso === "GB"));
	assert.ok(cs.search("holland").some((c) => c.iso === "NL"));
});

test("search: custom aliases extend the defaults", () => {
	const cs = createCountrySearch({ aliases: { SK: ["Tatraland"] } });
	assert.ok(cs.search("tatraland").some((c) => c.iso === "SK"));
	assert.ok(cs.search("USA").some((c) => c.iso === "US")); // common still present
});

test("search: commonAliases:false disables the built-ins", () => {
	const cs = createCountrySearch({ commonAliases: false });
	assert.deepStrictEqual(cs.search("holland").length, 0);
});

test("search: locale-aware when names are passed in", async () => {
	const sk = await loadLocale("sk");
	const cs = createCountrySearch({ names: sk });
	assert.ok(cs.search("nemecko").some((c) => c.iso === "DE"));
	// English still works because the canonical name is always indexed
	assert.ok(cs.search("germ").some((c) => c.iso === "DE"));
});

test("search: subset restricts the index", () => {
	const cs = createCountrySearch({
		countries: [
			{
				iso: "SK",
				iso3: "SVK",
				numeric: "703",
				name: "Slovakia",
				nativeName: "Slovensko",
				dialCode: "421",
				flag: "🇸🇰",
				continent: "EU",
				currency: "EUR",
				capital: "Bratislava",
			},
		],
	});
	assert.deepStrictEqual(cs.search("germ").length, 0);
	assert.deepStrictEqual(first(cs.search("slov")), "SK");
});
