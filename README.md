# nflverse.com

The hub site of the nflverse: an overview of the packages and the data, news,
and the community pages. Built with [Quarto](https://quarto.org) and deployed to
GitHub Pages on every push to `main` and once a day.

Package docs, the [status page](https://status.nflverse.com), the
[data dictionary](https://github.com/nflverse/dictionary) and
[Open Source Football](https://opensourcefootball.com) are separate sites; the
hub links to them.

## Edit the site

Needs only Quarto, no R or Python: code on the pages isn't run.

```sh
quarto preview
```

| To change | Edit |
| --- | --- |
| Packages page | `data/packages.yml` |
| Data page | `data/datasets.yml` (without the update times, see below) |
| Community projects | `data/projects.yml` |
| Link to news on another site | `news/elsewhere.yml` |
| Colors and fonts | `_brand.yml`, `styles/` (font files: `styles/fonts.scss`) |
| Menu and footer | `_quarto.yml` |

## Update times

The update times on the Data page come from the droplet's crontab, published on
[nflverse/actions](https://github.com/nflverse/actions/blob/droplet-crontab/crontab).
`scripts/schedule.ts` reads it before each render and writes
`data/datasets.generated.yml`. The site is built once a day to pick up changes.

## Check of the community projects

`.github/workflows/check-projects.yaml` checks once a week that the projects are
still online and opens an issue if some aren't.

## Links to functions

`scripts/link-functions.ts` runs after each render and links functions in code to
their help pages, e.g. `nflreadr::load_pbp()`, like pkgdown does. A name without
its package, e.g. `load_pbp()`, is linked if only one nflverse R package has it.
Python functions need the package: `nflreadpy.load_pbp()` or `nfl.load_pbp()`.

## Write a news post

Any core nflverse member can write one:

1. Copy `_post_template/` to `news/<YYYY-MM-DD>-<short-name>/` and write the post.
   `quarto preview` shows drafts too.
2. Remove `draft: true` and open a pull request. Merging it publishes the post.

[AGENTS.md](AGENTS.md) has the details on style, code and images, for people and for
coding agents. With an agent, "write a news post about the nflreadr 1.6.0 release"
is enough to get a first draft.

## License

The texts are under [CC BY 4.0](LICENSE-CONTENT.md), the code is under the
[MIT license](LICENSE). The logos and
fonts aren't covered by either.
