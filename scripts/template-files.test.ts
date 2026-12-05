/**
 * The template keeps a plain file and a Copier `.jinja` twin side by side: the plain file is what
 * GitHub and the gate read here, the twin is what Copier writes into a new project (it skips a file
 * whose `.jinja` sibling exists). Three kinds:
 *
 * - `.github/CODEOWNERS.jinja` renders, with the default answers, to the plain file minus its last
 *   block, which lists the template-only files; editing one without the other fails here.
 * - `package.json.jinja` reads the plain `package.json` and renames the package, so the two can't
 *   drift and the update bot only ever edits the plain file.
 * - `README.md.jinja` is the project's own README, not the template's pitch: it uses only
 *   `{{ name }}` substitutions and every path it names exists.
 *
 * A project made from the template has no `copier.yml`, so these tests skip there.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { docPaths } from "./doc-paths.ts";
import { ROOT } from "./gate.ts";

/**
 * The plain files whose `.jinja` twin renders to the same text with the defaults, up to the line
 * that starts the template-only block.
 */
const MIRRORS = [".github/CODEOWNERS"];

/** Every plain file with a `.jinja` twin. */
const TWINS = [...MIRRORS, "package.json", "README.md"];

/** Starts the plain CODEOWNERS block that only the template has. */
const TEMPLATE_ONLY_HEADER = "# Template only:";

/** Files the template runs that a generated project must not get. */
const TEMPLATE_ONLY_FILES = [".github/workflows/generated-project.yml"];

/** The whole `package.json.jinja`: the plain file, with the template's name replaced. */
const PACKAGE_TWIN = `{% filter replace('"name": "typescript-frontend-template"', '"name": "' ~ project_name ~ '"') %}{% include 'package.json' %}{% endfilter %}`;

/** Copier's config, present only in the template itself. */
const COPIER = join(ROOT, "copier.yml");

/** Each question's default from `copier.yml`: `name:` lines followed by a `default:` line. */
function defaultAnswers(copierYml: string): ReadonlyMap<string, string> {
  const answers = new Map<string, string>();
  let question: string | undefined;
  for (const line of copierYml.split("\n")) {
    const name = /^([a-z_]+):$/.exec(line)?.[1];
    const value = /^ {2}default: (.+)$/.exec(line)?.[1];
    if (name !== undefined) question = name;
    else if (value !== undefined && question !== undefined) answers.set(question, value);
  }
  return answers;
}

/** The paths listed in Copier's `_exclude:` block. */
function excluded(copierYml: string): readonly string[] {
  const block = /^_exclude:\n((?: {2}- .+\n)+)/m.exec(copierYml)?.[1] ?? "";
  return block.split("\n").flatMap((line) => /^ {2}- (.+)$/.exec(line)?.[1] ?? []);
}

/** The path of each CODEOWNERS rule, without its leading slash. */
function ownedPaths(codeowners: string): readonly string[] {
  return codeowners.split("\n").flatMap((line) => /^\/(\S+)\s/.exec(line)?.[1] ?? []);
}

/** Replaces each `{{ name }}` with its answer; any other Jinja syntax is an error. */
function render(template: string, answers: ReadonlyMap<string, string>): string {
  const rendered = template.replace(/\{\{ (\w+) \}\}/g, (_match, name: string) => {
    const answer = answers.get(name);
    if (answer === undefined) throw new Error(`no answer for \`${name}\``);
    return answer;
  });
  if (/\{\{|\{%|\{#/.test(rendered)) throw new Error("only `{{ name }}` substitutions are used");
  return rendered;
}

test("render substitutes names and refuses other Jinja", () => {
  expect(render("# {{ project_name }}\n", new Map([["project_name", "x"]]))).toBe("# x\n");
  expect(() => render("{% if a %}", new Map())).toThrow();
  expect(() => render("{{ missing }}", new Map())).toThrow();
});

describe.skipIf(!existsSync(COPIER))("the Copier template", () => {
  const copierYml = existsSync(COPIER) ? readFileSync(COPIER, "utf8") : "";

  test("the questions have defaults", () => {
    expect(Object.fromEntries(defaultAnswers(copierYml))).toEqual({
      project_name: "typescript-frontend-template",
      owner: "pingu1m",
    });
  });

  test.each(MIRRORS)("the %s twin renders to the plain file", (plain) => {
    const twin = readFileSync(join(ROOT, `${plain}.jinja`), "utf8");
    const [shared] = readFileSync(join(ROOT, plain), "utf8").split(TEMPLATE_ONLY_HEADER);
    expect(render(twin, defaultAnswers(copierYml))).toBe(shared);
  });

  test("Copier leaves the template-only files out of a project", () => {
    expect(excluded(copierYml)).toEqual(expect.arrayContaining(TEMPLATE_ONLY_FILES));
    expect(TEMPLATE_ONLY_FILES.filter((path) => !existsSync(join(ROOT, path)))).toEqual([]);
  });

  test("the project's CODEOWNERS lists no file that only the template has", () => {
    const projectOwners = ownedPaths(readFileSync(join(ROOT, ".github/CODEOWNERS.jinja"), "utf8"));
    const templateOnly = (path: string): boolean =>
      excluded(copierYml).includes(path) || path.endsWith(".jinja");
    expect(projectOwners.filter(templateOnly)).toEqual([]);
    const [, block = ""] = readFileSync(join(ROOT, ".github/CODEOWNERS"), "utf8").split(
      TEMPLATE_ONLY_HEADER,
    );
    expect(ownedPaths(block).filter((path) => !templateOnly(path))).toEqual([]);
  });

  test("excluded reads the _exclude block and ownedPaths reads rule paths", () => {
    expect(excluded("x: 1\n_exclude:\n  - a\n  - b/c.yml\nq:\n")).toEqual(["a", "b/c.yml"]);
    expect(ownedPaths("# c\n/a/  @o\n/b.ts @o\n")).toEqual(["a/", "b.ts"]);
  });

  test.each(TWINS)("Copier does not exclude the rendered %s twin", (plain) => {
    expect(copierYml).not.toContain(`  - ${plain}\n`);
  });

  test("the package.json twin renames the plain file, whose name is the default answer", () => {
    expect(readFileSync(join(ROOT, "package.json.jinja"), "utf8")).toBe(PACKAGE_TWIN);
    const name = defaultAnswers(copierYml).get("project_name");
    const pkg = readFileSync(join(ROOT, "package.json"), "utf8");
    expect(pkg.split(`"name": "${name ?? ""}"`)).toHaveLength(2);
  });

  test("the project README renders and every path it names exists", () => {
    const readme = render(
      readFileSync(join(ROOT, "README.md.jinja"), "utf8"),
      defaultAnswers(copierYml),
    );
    const missing = docPaths(readme).filter((path) => !existsSync(join(ROOT, path)));
    expect(missing).toEqual([]);
    expect(readme).not.toContain("Use this template");
  });
});
