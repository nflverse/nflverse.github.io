// Runs after each render (see _quarto.yml). Links R and Python functions in code
// to their help pages, like pkgdown does: `nflreadr::load_pbp()`, `load_pbp()` if
// only one R package has it, and `nfl.load_pbp()` or `nflreadpy.load_pbp()`. The
// functions come from the websites of the packages in data/packages.yml, so a
// link always has a page.
import { parse } from "stdlib/yaml";

const CACHE = "data/functions.generated.json";
type Index = Record<string, Record<string, string>>; // package -> function -> URL

const warn = (msg: string) =>
  console.log(Deno.env.get("GITHUB_ACTIONS") ? `::warning::${msg}` : `WARNING: ${msg}`);

const cached: Index = await Deno.readTextFile(CACHE).then(JSON.parse).catch(() => ({}));
// A preview renders often: read the reference pages once an hour
const age = Date.now() - (await Deno.stat(CACHE).then((s) => +s.mtime!).catch(() => 0));

async function get(url: string): Promise<Response> {
  const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
}

/** pkgdown: the list of functions on the reference page */
async function readPkgdown(site: string): Promise<Record<string, string>> {
  const base = `${site}/reference/`;
  const topics: Record<string, string> = {};
  const html = await (await get(`${base}index.html`)).text();
  for (const [, page, name] of html.matchAll(/<a href="([\w.-]+\.html)">([\w.]+)(?:\(\))?<\/a>/g)) {
    // Functions of other packages are documented there
    if (page !== "reexports.html" && page !== "index.html") topics[name] = base + page;
  }
  return topics;
}

/** mkdocstrings: objects.inv, four lines of text and then compressed lines like
 * "nflreadpy.load_players py:function 1 api/load_functions/#$ -" */
async function readMkdocs(site: string): Promise<Record<string, string>> {
  const bytes = new Uint8Array(await (await get(`${site}/objects.inv`)).arrayBuffer());
  let start = 0;
  for (let i = 0; i < 4; i++) start = bytes.indexOf(10, start) + 1;
  const lines = await new Response(
    new Blob([bytes.slice(start)]).stream().pipeThrough(new DecompressionStream("deflate")),
  ).text();
  const topics: Record<string, string> = {};
  for (const [, name, page] of lines.matchAll(/^(\S+) py:function \S+ (\S+)/gm)) {
    topics[name.split(".").at(-1)!] ??= `${site}/${page.replace("$", name)}`;
  }
  return topics;
}

async function readIndex(): Promise<Index> {
  const read: Record<string, typeof readPkgdown> = { R: readPkgdown, Python: readMkdocs };
  // deno-lint-ignore no-explicit-any
  const packages = (parse(await Deno.readTextFile("data/packages.yml")) as any[])
    .filter((p) => read[p.language]);
  const index: Index = {};
  await Promise.all(packages.map(async (p) => {
    try {
      index[p.title] = await read[p.language](p.path.replace(/\/$/, ""));
    } catch (err) {
      warn(`No function links for ${p.title}: ${(err as Error).message}`);
      if (cached[p.title]) index[p.title] = cached[p.title];
    }
  }));
  await Deno.writeTextFile(CACHE, JSON.stringify(index));
  return index;
}
const { nflreadpy = {}, ...index } = age < 36e5 ? cached : await readIndex();

function url(fn: string, pkg?: string): string | undefined {
  if (pkg && !index[pkg]) return;
  if (pkg && index[pkg][fn]) return index[pkg][fn];
  const found = Object.values(index).map((topics) => topics[fn]).filter(Boolean);
  return found.length === 1 ? found[0] : undefined;
}
const link = (html: string, href?: string) => href ? `<a href="${href}" class="nv-fn">${html}</a>` : html;

const SKIP = /<(a|script|style)\b[^>]*>[\s\S]*?<\/\1>|<td class="nv-load">[\s\S]*?<\/td>/;
const PY_BLOCK = /<code class="sourceCode python">[\s\S]*?<\/code>/;
const R_BLOCK = /<code class="sourceCode r">[\s\S]*?<\/code>/;
const INLINE = /<code>(?:([\w.]+)::)?([\w.]+)(\([^<]*\))?<\/code>/;
const HTML = new RegExp([SKIP, R_BLOCK, PY_BLOCK, INLINE].map((r) => `(?:${r.source})`).join("|"), "g");
const CALL = /(?:([\w.]+)<span class="sc">::<\/span>)?<span class="fu">([\w.]+)<\/span>/g;

// nfl is how the docs import it. Submodules count too: nflreadpy.config.get_config()
const PY_CALL = /(?<![\w.])((?:nflreadpy|nfl)\.(?:\w+\.)*(\w+))(?=\()/g;

function linkFunctions(html: string): string {
  return html.replace(HTML, (all, _tag, pkg, fn, args) => {
    if (all.startsWith('<code class="sourceCode r">')) {
      return all.replace(CALL, (call, pkg, fn) => link(call, url(fn, pkg)));
    }
    if (all.startsWith('<code class="sourceCode python">') || /^<code>(nflreadpy|nfl)\./.test(all)) {
      return all.replace(PY_CALL, (call, _call, fn) => link(call, nflreadpy[fn]));
    }
    // Without a package, only calls: `success` is a column, not a function
    if (!fn || (!pkg && !args)) return all;
    return `<code>${link((pkg ? `${pkg}::` : "") + fn, url(fn, pkg))}${args ?? ""}</code>`;
  });
}

for (const file of (Deno.env.get("QUARTO_PROJECT_OUTPUT_FILES") ?? "").split("\n")) {
  if (!file.endsWith(".html")) continue;
  const html = await Deno.readTextFile(file);
  const linked = linkFunctions(html);
  if (linked !== html) await Deno.writeTextFile(file, linked);
}
