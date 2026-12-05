/** Values `vite.config.ts` writes into the build. */
interface ImportMetaEnv {
  /** The commit the build was made from, also served as `/version.json`. */
  readonly VITE_COMMIT_SHA: string;
}
