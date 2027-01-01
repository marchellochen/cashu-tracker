// Use the project's TypeScript compiler without introducing a second test toolchain.
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const cache = new Map();

function loadTypescript(filename) {
  const resolved = path.resolve(filename);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const compiled = ts.transpileModule(fs.readFileSync(resolved, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: resolved,
  });
  const loaded = new Module(resolved, module);
  loaded.filename = resolved;
  loaded.paths = Module._nodeModulePaths(path.dirname(resolved));
  const nativeRequire = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (id.startsWith(".")) {
      const candidate = path.resolve(path.dirname(resolved), id.endsWith(".ts") ? id : `${id}.ts`);
      if (fs.existsSync(candidate)) return loadTypescript(candidate);
    }
    return nativeRequire(id);
  };
  cache.set(resolved, loaded);
  loaded._compile(compiled.outputText, resolved);
  return loaded.exports;
}

module.exports = { loadTypescript };
