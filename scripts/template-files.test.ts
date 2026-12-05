/**
 * Each Copier `.jinja` twin renders, with the default answers, to the plain file beside it. The
 * template keeps both: the plain file is what GitHub and the gate read here, the twin is what
 * Copier writes into a new project (it skips a file whose `.jinja` sibling exists). Editing one
 * without the other fails here. A project made from the template has no `copier.yml`, so these
 * tests skip there.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { ROOT } from "./gate.ts";

/** The plain files that have a `.jinja` twin. */
const TWINS = ["README.md", ".github/CODEOWNERS"];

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

  test.each(TWINS)("the %s twin renders to the plain file", (plain) => {
    const twin = readFileSync(join(ROOT, `${plain}.jinja`), "utf8");
    expect(render(twin, defaultAnswers(copierYml))).toBe(readFileSync(join(ROOT, plain), "utf8"));
  });

  test.each(TWINS)("Copier does not exclude the rendered %s twin", (plain) => {
    expect(copierYml).not.toContain(`  - ${plain}\n`);
  });
});
