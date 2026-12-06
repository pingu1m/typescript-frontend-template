/**
 * Every requirement row in `specs/` is one EARS sentence, and no spec hides open questions.
 *
 * A requirement row is a table row whose first cell is `R<n>`; its second cell must match one of
 * the EARS forms (ubiquitous, WHEN, WHILE, IF … THEN, WHERE, or WHILE followed by WHEN), hold
 * exactly one SHALL and use none of the ISO/IEC/IEEE 29148 "terms to avoid". Rule-based checks
 * of this kind are the ones with measured precision (RETA, about 92% precision and 94% recall).
 * A spec may carry at most three `[NEEDS CLARIFICATION` markers outside HTML comments, and none
 * once it is approved.
 * Files skipped by spec-evidence (`README.md`, names starting with `_`) are skipped here too.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isSpecPackage, listFiles, specStatus } from "./spec-evidence.ts";

/** A requirement row's id cell: `R` and a number, backticks removed. */
const REQUIREMENT_ID = /^R\d+$/;

/** The EARS forms, with the comma before `THE <NAME> SHALL` optional (research sp-03). */
const EARS =
  /^(?:WHILE [^,]+?,? )?(?:(?:WHEN|IF) [^,]+?,? (?:THEN )?)?(?:WHERE [^,]+?,? )?THE [A-Z0-9 _-]+? SHALL (?:NOT )?\S.*$/i;

/** A comma that does not open the next clause: a list inside a clause, which {@link EARS} reads as its end. */
const LIST_COMMA = /,(?! (?:THE|THEN|WHEN|IF|WHERE) )/i;

/** A backticked code span; its commas, as in a regular expression, are not clause commas. */
const CODE_SPAN = /`[^`]*`/g;

/** Each SHALL in a row; a row holds exactly one behavior. */
const SHALL = /\bshall\b/gi;

/** ISO/IEC/IEEE 29148 terms to avoid: each is either unmeasurable or hides a second behavior. */
const WEAK =
  /\b(appropriate|adequate|as needed|as appropriate|if possible|etc\.?|and\/or|user[- ]friendly|fast|quickly|easy|easily|efficient|robust|flexible|approximately|some|several|may|might|should|could|but not limited to|minimi[sz]e|maximi[sz]e|support)\b/gi;

/** Marks an open question; the template's Open questions section explains the format. */
const OPEN_QUESTION = "[NEEDS CLARIFICATION";

/** An HTML comment; the template explains the marker inside one, which is not a question. */
const HTML_COMMENT = /<!--[\s\S]*?-->/g;

/** The most open questions a spec may carry, after Spec Kit's limit of three. */
const MAX_OPEN_QUESTIONS = 3;

/** The `[id, requirement text]` of every row whose first cell is `R<n>`. */
export function requirementRows(markdown: string): [string, string][] {
  return markdown
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|"))
    .map((line) =>
      line
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((cell) => cell.trim()),
    )
    .map(([id = "", text = ""]): [string, string] => [id.replaceAll("`", ""), text])
    .filter(([id]) => REQUIREMENT_ID.test(id));
}

/** What is wrong with one requirement sentence, each phrased with its fix. */
export function requirementProblems(text: string): string[] {
  const problems: string[] = [];
  const prose = text.replace(CODE_SPAN, "`code`");
  const [beforeShall = ""] = prose.split(SHALL);
  const isEars = EARS.test(prose);
  if (!isEars && LIST_COMMA.test(beforeShall)) {
    problems.push(
      "is not one EARS sentence; a comma ends the WHEN, IF, WHILE or WHERE clause, so join a list inside one with `or` or `and`",
    );
  } else if (!isEars) {
    problems.push(
      "is not one EARS sentence; write it as `WHEN <trigger> THE SYSTEM SHALL <response>` (or the ubiquitous, WHILE, IF … THEN or WHERE form)",
    );
  }
  const shalls = text.match(SHALL)?.length ?? 0;
  if (shalls > 1) {
    problems.push(`has ${String(shalls)} SHALL clauses; split it into one row per SHALL`);
  }
  const weak = new Set([...text.matchAll(WEAK)].map((match) => match[0]));
  weak.forEach((word) => {
    problems.push(`uses the weak word "${word}"; give a number or a checkable rule, or drop it`);
  });
  return problems;
}

function openQuestionProblems(shown: string, markdown: string): string[] {
  const count = markdown.replace(HTML_COMMENT, "").split(OPEN_QUESTION).length - 1;
  if (count > MAX_OPEN_QUESTIONS) {
    return [
      `${shown}: ${String(count)} \`${OPEN_QUESTION}\` markers (at most ${String(MAX_OPEN_QUESTIONS)}); resolve the rest into requirements, non-goals or assumptions`,
    ];
  }
  if (count > 0 && specStatus(markdown) === "approved") {
    return [
      `${shown}: \`Status: approved\` with ${String(count)} \`${OPEN_QUESTION}\` marker${count === 1 ? "" : "s"}; resolve each into a requirement, a non-goal or an assumption, or set \`Status: draft\``,
    ];
  }
  return [];
}

/** Every problem in every spec package under `root`, each naming its file and row. */
export function specEars(root: string): string[] {
  return listFiles(join(root, "specs"), isSpecPackage).flatMap((spec) => {
    const shown = spec.slice(root.length);
    const markdown = readFileSync(spec, "utf8");
    return [
      ...requirementRows(markdown).flatMap(([id, text]) =>
        requirementProblems(text).map((problem) => `${shown}: row \`${id}\` ${problem}`),
      ),
      ...openQuestionProblems(shown, markdown),
    ];
  });
}
