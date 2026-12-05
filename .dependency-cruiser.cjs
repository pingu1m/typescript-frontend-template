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
      name: "api-is-an-adapter",
      comment:
        "src/api adapts the HTTP contract to the shell's LedgerService port; only the entry point " +
        "and tests import it, so the core, the shell and the screens never depend on HTTP.",
      severity: "error",
      from: { path: "^src/(domain|app|ui)/", pathNot: TEST },
      to: { path: "^src/api/" },
    },
    {
      name: "http-client-only-in-api",
      comment: "openapi-fetch is the HTTP adapter's detail.",
      severity: "error",
      from: { pathNot: "^src/api/" },
      to: { path: "node_modules/.*openapi-fetch[@/]" },
    },
    {
      name: "telemetry-stays-in-shell",
      comment:
        "The telemetry port is wired once, in src/main.tsx; the core and the screens never import " +
        "it, so instrumentation can't leak into decisions or rendering.",
      severity: "error",
      from: { path: "^src/", pathNot: ["^src/app/", "^src/main\\.tsx$"] },
      to: { path: "^src/app/telemetry\\.ts$" },
    },
    {
      name: "web-vitals-only-in-telemetry",
      comment: "Web Vitals are read in one place, the telemetry module.",
      severity: "error",
      from: { pathNot: "^src/app/telemetry(\\.test)?\\.ts$" },
      to: { path: "node_modules/.*web-vitals[@/]" },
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
