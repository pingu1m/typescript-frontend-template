// Import rules between layers. Human-owned: agents may not edit this file (.claude/settings.json),
// CODEOWNERS requires the owner's review, and `pnpm tidy` fails if `domain-is-pure` disappears.
/** Test files: they may import anything, so every rule exempts them. */
const TEST = "\\.test\\.tsx?$";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "domain-is-pure",
      comment: "src/domain imports only src/domain: no app, ui, npm package or Node builtin.",
      severity: "error",
      from: { path: "^src/domain/", pathNot: TEST },
      to: { pathNot: "^src/domain/" },
    },
    {
      name: "app-below-ui",
      comment: "The shell (src/app) never imports the UI.",
      severity: "error",
      from: { path: "^src/app/", pathNot: TEST },
      to: { path: "^src/ui/" },
    },
    {
      name: "testing-only-in-tests",
      comment: "Test builders and generators stay out of shipped code.",
      severity: "error",
      from: { pathNot: [TEST, "^src/testing/"] },
      to: { path: "^src/testing/" },
    },
    {
      name: "scripts-outside-src",
      comment: "The tooling reads src/ as files and never imports it.",
      severity: "error",
      from: { path: "^scripts/" },
      to: { path: "^src/" },
    },
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
    },
  },
};
