// design/playground is a design prototype branch that is never merged. Its PR Storybook carries two
// builds of the editor with the playground's mock API, so the Monolith playground's PR Storybook, on
// the same host, can frame them:
//   editor/       this branch (the experiments)
//   editor-main/  master with the same mock API (today's editor)
// Each at <dir>/<version>/, with <dir>/current/ leading to it. Every other branch skips this.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const OUT = resolve('storybook-playground-editors');
const pr = process.env.BITRISE_PULL_REQUEST;
const urlRoot = process.env.PLAYGROUND_EDITOR_URL_ROOT ?? (pr ? `/projects/wfe/pr-${pr}` : null);

if (process.env.BITRISE_GIT_BRANCH !== 'design/playground' || !urlRoot) {
  console.log('Playground editors: not the design/playground PR, skipped.');
  process.exit(0);
}

const run = (command, cwd, env = {}) => execSync(command, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });

const build = (cwd, name) => {
  const { version } = JSON.parse(readFileSync(resolve(cwd, 'package.json'), 'utf8'));
  rmSync(resolve(cwd, 'build'), { recursive: true, force: true });
  run('npx vite build --logLevel warn', cwd, {
    NODE_ENV: 'production',
    MODE: 'WEBSITE',
    PUBLIC_URL_ROOT: `${urlRoot}/${name}`,
    VITE_PLAYGROUND: 'true',
  });
  const out = resolve(OUT, name);
  // Source maps would only double the upload.
  cpSync(resolve(cwd, 'build'), resolve(out, version), { recursive: true, filter: (src) => !src.endsWith('.map') });
  cpSync(resolve(cwd, 'node_modules/msw/lib/mockServiceWorker.js'), resolve(out, version, 'mockServiceWorker.js'));
  // A static host can't redirect, so current/ moves the page to the versioned path the build expects.
  mkdirSync(resolve(out, 'current'), { recursive: true });
  writeFileSync(
    resolve(out, 'current/index.html'),
    `<!doctype html><meta charset="utf-8"><script>location.replace(location.href.replace('/current/', '/${version}/'))</script>`,
  );
  console.log(`Playground editors: ${name} ${version} at ${urlRoot}/${name}/`);
};

rmSync(OUT, { recursive: true, force: true });
build(process.cwd(), 'editor');

// Today's editor: master plus this branch's mock API, the only part of the branch it needs.
const main = resolve('.playground-main');
rmSync(main, { recursive: true, force: true });
run('git fetch --quiet --depth=1 origin master', process.cwd());
run(`git worktree add --force --detach ${main} FETCH_HEAD`, process.cwd());
cpSync('source/javascripts/playground', resolve(main, 'source/javascripts/playground'), { recursive: true });
const mainEntry = resolve(main, 'source/javascripts/main.tsx');
const entry = readFileSync(mainEntry, 'utf8');
const anchor = 'const OriginalResizeObserver';
if (!entry.includes('startPlaygroundMocks')) {
  if (!entry.includes(anchor)) throw new Error(`Playground editors: "${anchor}" not found in master's main.tsx`);
  writeFileSync(
    mainEntry,
    entry.replace(
      anchor,
      `if (import.meta.env.VITE_PLAYGROUND === 'true') {\n  const { default: startPlaygroundMocks } = await import('@/playground/startPlaygroundMocks');\n  await startPlaygroundMocks();\n}\n\n${anchor}`,
    ),
  );
}
const sameLockfile = readFileSync('package-lock.json', 'utf8') === readFileSync(resolve(main, 'package-lock.json'), 'utf8');
if (sameLockfile && existsSync('node_modules')) symlinkSync(resolve('node_modules'), resolve(main, 'node_modules'));
else run('npm ci --no-audit --no-fund --loglevel=error', main);
build(main, 'editor-main');
run(`git worktree remove --force ${main}`, process.cwd());
