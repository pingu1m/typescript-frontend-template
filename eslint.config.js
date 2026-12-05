// The lint wall. Human-owned: agents may not edit this file (.claude/settings.json), CODEOWNERS
// requires the owner's review, and `pnpm tidy` fails if the core's purity block disappears.
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import jsxA11y from "eslint-plugin-jsx-a11y";
import globals from "globals";
import tseslint from "typescript-eslint";

/** Booleans read as questions: `isOpen`, `hasFunds`, `canClose`. */
const BOOLEAN_PREFIXES = ["is", "has", "can", "should", "did", "will", "was"];

export default defineConfig(
  {
    ignores: [
      // Generated from the API contract; the api-contract gate regenerates and compares it.
      "src/api/schema.d.ts",
      "dist/",
      "reports/",
      "target/",
      "playwright-report/",
      "test-results/",
      ".stryker-tmp/",
    ],
  },
  {
    linterOptions: {
      reportUnusedDisableDirectives: "error",
      reportUnusedInlineConfigs: "error",
    },
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.json", "./tsconfig.node.json", "./tsconfig.e2e.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    name: "project/quality",
    files: ["**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
      "@typescript-eslint/explicit-module-boundary-types": "error",
      "@typescript-eslint/naming-convention": [
        "error",
        { selector: "default", format: ["camelCase"], leadingUnderscore: "forbid" },
        { selector: "import", format: null },
        { selector: "parameter", format: ["camelCase"], leadingUnderscore: "allow" },
        { selector: "typeLike", format: ["PascalCase"] },
        {
          selector: ["interface", "typeAlias"],
          format: ["PascalCase"],
          custom: { regex: "^[IT][A-Z]", match: false },
        },
        { selector: "function", format: ["camelCase", "PascalCase"] },
        { selector: "variable", format: ["camelCase", "UPPER_CASE", "PascalCase"] },
        { selector: "variable", modifiers: ["destructured"], format: null },
        {
          selector: ["variable", "parameter"],
          types: ["boolean"],
          format: ["PascalCase"],
          prefix: BOOLEAN_PREFIXES,
        },
        {
          selector: ["objectLiteralProperty", "typeProperty"],
          format: ["camelCase", "UPPER_CASE", "snake_case"],
        },
        {
          selector: ["objectLiteralProperty", "typeProperty", "objectLiteralMethod"],
          modifiers: ["requiresQuotes"],
          format: null,
        },
      ],
      // Size and complexity limits are conventions: no study supports a particular number
      // (docs/code-quality.md). A hit is a prompt to look; the suppression states the reason.
      "max-lines-per-function": ["error", { max: 70, skipBlankLines: true, skipComments: true }],
      "max-params": ["error", 4],
      "max-depth": ["error", 3],
      complexity: ["error", 12],
      eqeqeq: "error",
      "no-console": "error",
      "no-param-reassign": "error",
    },
  },
  {
    name: "project/react",
    files: ["src/ui/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended, jsxA11y.flatConfigs.strict],
    languageOptions: { globals: globals.browser },
  },
  {
    name: "domain/purity",
    files: ["src/domain/**/*.ts"],
    ignores: ["src/domain/**/*.test.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...[
          "window",
          "document",
          "localStorage",
          "sessionStorage",
          "fetch",
          "XMLHttpRequest",
          "navigator",
          "location",
          "setTimeout",
          "setInterval",
          "crypto",
          "performance",
          "console",
          "process",
        ].map((name) => ({ name, message: "The core is pure; effects belong in src/app." })),
      ],
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: "Pass time in as an input." },
        { object: "Math", property: "random", message: "Pass randomness in as an input." },
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "NewExpression[callee.name='Date']", message: "Pass time in as an input." },
        { selector: "ThrowStatement", message: "Return a Result; the core never throws." },
      ],
    },
  },
  {
    name: "project/tests",
    files: ["**/*.test.{ts,tsx}", "e2e/**/*.ts"],
    rules: {
      "max-lines-per-function": "off",
      "@typescript-eslint/explicit-module-boundary-types": "off",
    },
  },
  {
    name: "project/tooling",
    files: ["scripts/**/*.ts", "*.config.{ts,js}"],
    languageOptions: { globals: globals.node },
    rules: { "no-console": "off" },
  },
  {
    files: ["**/*.js", "**/*.cjs"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["**/*.cjs"],
    languageOptions: { sourceType: "commonjs" },
  },
);
