/**
 * Smoke-tests the built npm package (`pnpm run smoke`, or
 * `node scripts/smoke-npm.ts` after `pnpm run build`).
 *
 * `pnpm pack`s the repo root (the tarball `pnpm publish` would upload) and in a
 * throw-away project under the OS temp dir installs it with npm, as a consumer
 * gets it, then on Node:
 *
 *  1. checks the installed package.json (the seven `exports` keys and their
 *     files, `@marianmeres/searchable` the only runtime dependency,
 *     `sideEffects: false`) and that the tarball carries `dist/` and none of
 *     the repo-only directories;
 *  2. imports every entry point from `dist/` and exercises it. The lazy
 *     `loadLocale("sk")` / `loadSubdivisions("US")` calls prove that the build
 *     rewrote the static `import("./x.ts")` literals to `.js` (the suite runs
 *     `src/*.ts`, so only here do they run from `dist/`);
 *  3. **removes `@marianmeres/searchable`** from the project, then imports every
 *     entry point but `./search` again in a fresh process: the core must not
 *     load it. As a control, `./search` must now fail to import.
 *
 * Repo tool, Node only (nothing here is shipped).
 */

import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PKG = "@marianmeres/countries";
const SEARCHABLE = "@marianmeres/searchable";

const EXPECTED_EXPORTS = [
	".",
	"./locales/sk",
	"./search",
	"./subdivisions",
	"./subdivisions/ca",
	"./subdivisions/us",
	"./timezones",
];
/** Repo directories the published tarball must not carry. */
const REPO_ONLY = ["src", "tests", "scripts", "tmp", "node_modules"];

/** Everything but `./search`: must run with and without searchable installed. */
const CORE = `
import assert from "node:assert/strict";
import {
	BUILTIN_LOCALES, byDialCode, byIso, COUNTRIES, getName, isoToFlag, loadLocale,
} from "${PKG}";
import sk from "${PKG}/locales/sk";
import { BUILTIN_SUBDIVISIONS, loadSubdivisions } from "${PKG}/subdivisions";
import CA from "${PKG}/subdivisions/ca";
import US from "${PKG}/subdivisions/us";
import { timezonesOf } from "${PKG}/timezones";

assert.equal(COUNTRIES.length, 234);
assert.equal(byIso("sk")?.name, "Slovakia");
assert.deepEqual(byDialCode("+1").map((c) => c.iso), ["CA", "US"]);
assert.equal(isoToFlag("SK"), "🇸🇰");
assert.deepEqual([...BUILTIN_LOCALES], ["en", "sk"]);

// lazy loaders: dist must import ./locales/sk.js and ./subdivisions/*.js
assert.equal(await loadLocale("sk"), sk, "loadLocale('sk') is the static module");
assert.equal(getName("DE", "sk"), "Nemecko");
assert.deepEqual([...BUILTIN_SUBDIVISIONS].sort(), ["CA", "US"]);
assert.equal(await loadSubdivisions("us"), US, "loadSubdivisions('US') is the static module");
assert.equal(await loadSubdivisions("CA"), CA);
assert.equal(US.length, 57);
assert.equal(CA.length, 13);
assert.deepEqual(await loadSubdivisions("SK"), []);

assert.deepEqual(timezonesOf("SK"), ["Europe/Prague"]);
console.log("smoke: core entry points import and run (" + process.argv[2] + ")");
`;

const SEARCH = `
import assert from "node:assert/strict";
import { loadLocale } from "${PKG}";
import { COMMON_ALIASES, createCountrySearch } from "${PKG}/search";

assert.ok(Array.isArray(COMMON_ALIASES.US));
const cs = createCountrySearch();
assert.equal(cs.search("germ")[0]?.iso, "DE");
assert.ok(cs.search("germny", "fuzzy").some((c) => c.iso === "DE"));
const csSk = createCountrySearch({ names: await loadLocale("sk") });
assert.ok(csSk.search("nemecko").some((c) => c.iso === "DE"));
console.log("smoke: ./search imports and searches");
`;

const SEARCH_WITHOUT_SEARCHABLE = `
await import("${PKG}/search").then(
	() => {
		console.error("smoke: ./search imported without ${SEARCHABLE} installed");
		process.exit(1);
	},
	() => console.log("smoke: ./search fails without ${SEARCHABLE}, as it must"),
);
`;

function run(cmd: string, args: string[], cwd: string): void {
	console.log(`smoke: $ ${[cmd, ...args].join(" ")}`);
	execFileSync(cmd, args, { cwd, stdio: "inherit" });
}

function check(condition: unknown, what: string): asserts condition {
	if (!condition) throw new Error(`smoke: ${what}`);
}

interface ExportEntry {
	types?: string;
	import?: string;
}

function checkInstalledManifest(dir: string): void {
	const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
	check(pkg.name === PKG, `installed package is "${pkg.name}", expected "${PKG}"`);
	const exports: Record<string, ExportEntry> = pkg.exports ?? {};
	const exportKeys = Object.keys(exports).sort();
	check(
		JSON.stringify(exportKeys) === JSON.stringify(EXPECTED_EXPORTS),
		`exports keys are ${JSON.stringify(exportKeys)}`,
	);
	for (const [key, entry] of Object.entries(exports)) {
		for (const kind of ["types", "import"] as const) {
			const file = entry[kind];
			check(
				typeof file === "string" && existsSync(join(dir, file)),
				`exports["${key}"].${kind} does not exist: ${file}`,
			);
		}
	}
	const deps = Object.keys(pkg.dependencies ?? {});
	check(
		JSON.stringify(deps) === JSON.stringify([SEARCHABLE]),
		`runtime dependencies are ${JSON.stringify(pkg.dependencies)}`,
	);
	check(pkg.sideEffects === false, "sideEffects is not false");
	for (const name of REPO_ONLY) {
		check(!existsSync(join(dir, name)), `the tarball carries "${name}/"`);
	}
	console.log(
		`smoke: ${pkg.name}@${pkg.version} - exports ${exportKeys.length}, ` +
			`dependency ${SEARCHABLE} ${pkg.dependencies[SEARCHABLE]}`,
	);
}

check(
	existsSync(join(ROOT, "dist", "mod.js")),
	"dist/mod.js is missing - run `pnpm run build` first",
);

const npmInstall = ["install", "--no-audit", "--no-fund", "--loglevel=error"];

const project = mkdtempSync(join(tmpdir(), "countries-npm-smoke-"));
try {
	writeFileSync(
		join(project, "package.json"),
		JSON.stringify(
			{ name: "countries-npm-smoke", private: true, type: "module" },
			null,
			"\t",
		),
	);
	const packDir = join(project, "pack");
	mkdirSync(packDir);
	run("pnpm", ["pack", "--pack-destination", packDir], ROOT);
	const tarballs = readdirSync(packDir).filter((f) => f.endsWith(".tgz"));
	check(tarballs.length === 1, `expected one tarball, got ${JSON.stringify(tarballs)}`);

	run("npm", [...npmInstall, join(packDir, tarballs[0] as string)], project);
	checkInstalledManifest(join(project, "node_modules", PKG));
	writeFileSync(join(project, "core.mjs"), CORE);
	writeFileSync(join(project, "search.mjs"), SEARCH);
	run(process.execPath, ["core.mjs", `with ${SEARCHABLE}`], project);
	run(process.execPath, ["search.mjs"], project);

	// the core's graph must not reach searchable: take it away and run again
	rmSync(join(project, "node_modules", SEARCHABLE), { recursive: true, force: true });
	writeFileSync(join(project, "search-gone.mjs"), SEARCH_WITHOUT_SEARCHABLE);
	run(process.execPath, ["search-gone.mjs"], project);
	run(process.execPath, ["core.mjs", `without ${SEARCHABLE}`], project);
	console.log("smoke: OK");
} finally {
	rmSync(project, { recursive: true, force: true });
}
