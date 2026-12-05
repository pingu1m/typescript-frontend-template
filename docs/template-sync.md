# Template sync

**Status:** built: `copier.yml` makes this repository a Copier template. **Needs the owner:** tagged
releases (`v0.1.0` first). Until a tag exists, create projects from `HEAD` (below) and `copier
update` has no release to move to.

GitHub's "Use this template" button gives a project one squashed commit with unrelated history, so
it can never merge later template changes (official: GitHub docs). Copier records the template
version a project was made from and, on update, regenerates the old and the new version and
re-applies the project's own changes, writing conflicts as `.rej` files or inline (official: Copier
docs).

## What is templated

Only files ending in `.jinja` (`_templates_suffix: ".jinja"`); everything else is copied as it is,
so this repository stays a runnable, gated project. Two questions:

| Question | Default | Used in |
|---|---|---|
| `project_name` | `typescript-frontend-template` | `name` in `package.json` (*package.json.jinja*) and the README title (`README.md.jinja`); lowercase, no spaces |
| `owner` | `pingu1m` | every line of *.github/CODEOWNERS.jinja* and the README |

Copier writes each rendered twin in place of its plain file and leaves out `copier.yml` and the
*generated-project* workflow (it tests the template; in a project it would generate nothing and
still bill a runner on every push), so in a project made from the template the twins don't exist
and `scripts/template-files.test.ts` skips itself. In the template, that test keeps each pair
honest:

- *.github/CODEOWNERS.jinja* renders, with the defaults, to the plain file minus its last block,
  which owns the template-only files (`copier.yml`, the `.jinja` twins); the project's CODEOWNERS
  lists no file the project lacks, and Copier's `_exclude` keeps the workflow out.
- *package.json.jinja* includes the plain `package.json` and only replaces the `name`, so Renovate
  edits one file and the twin can't fall behind.
- `README.md.jinja` is the project's own README (name, layout, commands, owner), not the template's
  pitch; every path it names must exist.

`specs/`, `index.html`'s title and the example domain are not templated: replace them when you
start ([repository-setup.md](repository-setup.md#starting-a-new-project)).

## Creating a project

```bash
uvx --from 'copier==9.19.1' copier copy --vcs-ref HEAD git@github.com:pingu1m/typescript-frontend-template.git my-project
```

- `--from 'copier==9.19.1' copier` pins Copier and works on every uv release; the shorter
  `uvx copier==9.19.1` fails on uv before 0.6 ("Not a valid package or extra name").
- The SSH URL works while the template is private. `gh:pingu1m/...` is Copier's shorthand for the
  HTTPS URL, which a private repository answers with "Repository not found".
- `--vcs-ref HEAD` takes the default branch's newest commit, because no release is tagged yet.
  Once the owner tags `v0.1.0`, use `--vcs-ref v0.1.0` (or the newest tag) so updates move from one
  release to the next.
- Generate from the repository URL, never from a local clone's path: Copier records the source in
  `.copier-answers.yml` (`_src_path`), and every later `copier update` would look for that folder.

CI's `generated-project` workflow (template only) generates a project from each commit on `main`
(and each PR that touches `copier.yml`, a `.jinja` file, `docs/` or `scripts/`) and runs its gate,
so a template change that breaks new projects shows up before the next project is made.

Commit the generated `.copier-answers.yml`; never edit it by hand (official: Copier docs). Then
create the GitHub repository (`gh repo create <owner>/my-project --private --source my-project
--push`, or `--public`), configure it ([repository-setup.md](repository-setup.md)) and replace the example
domain ([Starting a new project](repository-setup.md#starting-a-new-project)).

## The monthly update

Run this in each project once a month, by hand or from a scheduled workflow (not shipped here):

```bash
uvx --from 'copier==9.19.1' copier check-update   # exit code says whether a newer template tag exists
git switch -c template-update
uvx --from 'copier==9.19.1' copier update --defaults --conflict rej
git status                              # resolve every *.rej file, then delete it
pnpm install && pnpm gate
```

Open the result as one PR. It changes gates, CI or policy files, so it is lane D. Keep updates
small by tagging the template often: one team running about 190 repositories on one Copier template
found that update PRs needing real work go stale, with action pins also bumped by the update bot as
the largest conflict source (study, self-reported). If an update goes wrong, `copier recopy`
renders the template over the project again with the recorded answers, without the three-way
merge: a last resort that discards local edits to templated files.

## Needs the owner

- Tag `v0.1.0`, then tag after every merged change to shared docs, CI or gates.
- Decide whether projects get a scheduled update workflow from the template.
