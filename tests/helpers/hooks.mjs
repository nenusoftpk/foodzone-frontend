import { existsSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tryFile = (p) => [p, p + ".js", p + "/index.js"].find((x) => existsSync(x) && /\.js$/.test(x));
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) { const f = tryFile(path.join(root, "src", spec.slice(2))); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL?.startsWith("file:")) { const f = tryFile(path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec)); if (f) return { url: pathToFileURL(f).href, shortCircuit: true }; }
  return next(spec, ctx);
}
