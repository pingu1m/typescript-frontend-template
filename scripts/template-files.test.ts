/**
 * The template keeps a plain file and a Copier `.jinja` twin side by side: the plain file is what
 * GitHub and the gate read here, the twin is what Copier writes into a new project (it skips a file
 * whose `.jinja` sibling exists). Three kinds:
 *
 * - `.github/CODEOWNERS.jinja` renders, with the default answers, to the plain file; editing one
 *   without the other fails here.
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

/** The plain files whose `.jinja` twin renders to exactly the same text with the defaults. */
const MIRRORS = [".github/CODEOWNERS"];

/** Every plain file with a `.jinja` twin. */
const TWINS = [...MIRRORS, "package.json", "README.md"];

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
    expect(render(twin, defaultAnswers(copierYml))).toBe(readFileSync(join(ROOT, plain), "utf8"));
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
