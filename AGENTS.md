# nflverse.com

Quarto website, the hub of the nflverse. The README explains how to edit the
pages and where the data on them comes from; read it first.

## Add a news post

News is for releases and changes that nflverse users should know about. Football
analyses belong on Open Source Football.

1. Copy `_post_template/` to `news/<YYYY-MM-DD>-<short-name>/`, with the date of the
   post. The folder name becomes the URL: don't change it once the post is published.
2. Fill in the header of `index.qmd`. Ask who the authors are if you don't know. Use
   no `categories`.
3. Write the post from the sources, not from memory: the package's `NEWS.md`, the
   merged pull requests and the issues. Check every number, version and function
   name, and link the pull requests and issues.
4. Run `quarto render` and look at the post and at `/news/` with `quarto preview`, in
   light and dark mode.
5. Remove `draft: true` when the authors are happy with the post. Drafts show up in
   `quarto preview` but not on the website.
6. Open a pull request. Merging it to `main` publishes the post.

To change a published post, add `date-modified` to the header, and a note at the top
if the change matters to people who already read it.

News on another site is an entry in `news/elsewhere.yml` instead of a post.

### Writing

- Write for users: what changed, why, and what they have to do. Breaking changes first.
- Plain, short sentences in American English. No marketing language.
- Sections start at `##`. Two levels are enough: the table of contents shows three.

### Code and images

- Code isn't run, and the website is built without R and Python. Write ```` ```r ````,
  never ```` ```{r} ````. Run the code yourself before you publish it.
- Write functions as `nflreadr::load_pbp()` or `nfl.load_pbp()`, so that
  `scripts/link-functions.ts` links their help pages. Don't link them by hand.
- Charts are image files in the post's folder, with alt text:
  `![What the chart shows](chart.png){fig-alt="..."}`.
- `image` is the preview in the news list, cropped to 3:2 from its center. If it is
  called `<name>-light.svg`, put a `<name>-dark.svg` next to it for dark mode.

## Add a community project

People submit projects with an issue (`.github/ISSUE_TEMPLATE/project.yml`). Open the
project and check it against the rules on `projects.qmd`, then add it to
`data/projects.yml`: one plain sentence, no marketing, and the author's name only as
they gave it in the issue. The commit or pull request closes the issue. Remove
projects that are offline for good.

## Other changes

- `data/*.generated.*` and `_site/` are written by the build, don't edit or commit them.
- Colors: use the `--nv-*` variables of `styles/light.scss` and `styles/dark.scss`, and
  check both modes. The rules are in `styles/base.scss`.
- Quarto and the scripts in `scripts/` (TypeScript and Lua, run by Quarto) are the only tools
  the build needs. Keep it that way.
