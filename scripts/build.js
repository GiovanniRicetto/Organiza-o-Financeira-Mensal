import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const fontFiles = [
  {
    src: path.join(root, 'node_modules', '@fontsource', 'roboto', 'files', 'roboto-latin-400-normal.woff2'),
    dest: path.join(root, 'client', 'assets', 'fonts', 'roboto-latin-400-normal.woff2')
  },
  {
    src: path.join(root, 'node_modules', '@fontsource', 'roboto', 'files', 'roboto-latin-500-normal.woff2'),
    dest: path.join(root, 'client', 'assets', 'fonts', 'roboto-latin-500-normal.woff2')
  },
  {
    src: path.join(root, 'node_modules', '@fontsource', 'roboto', 'files', 'roboto-latin-700-normal.woff2'),
    dest: path.join(root, 'client', 'assets', 'fonts', 'roboto-latin-700-normal.woff2')
  },
  {
    src: path.join(root, 'node_modules', 'material-icons', 'iconfont', 'material-icons-outlined.woff2'),
    dest: path.join(root, 'client', 'assets', 'fonts', 'material-icons-outlined.woff2')
  }
];

async function run() {
  for (const { src, dest } of fontFiles) {
    if (!fs.existsSync(src)) {
      throw new Error(`Arquivo de fonte não encontrado: ${src}`);
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }

  const buildDir = path.join(root, 'client', 'build');
  fs.mkdirSync(buildDir, { recursive: true });
  fs.mkdirSync(path.join(root, 'client', 'assets', 'build'), { recursive: true });

  // Remove eventual bundle legado
  const legacyBundle = path.join(buildDir, 'app.js');
  if (fs.existsSync(legacyBundle)) {
    fs.rmSync(legacyBundle);
  }

  await Promise.all([
    esbuild.build({
      entryPoints: [path.join(root, 'client', 'app', 'entry.prod.js')],
      outfile: path.join(buildDir, 'app.prod.js'),
      bundle: true,
      format: 'esm',
      minify: true,
      charset: 'utf8',
      target: 'es2020',
      logLevel: 'info'
    }),
    esbuild.build({
      entryPoints: [path.join(root, 'client', 'app', 'entry.test.js')],
      outfile: path.join(buildDir, 'app.test.js'),
      bundle: true,
      format: 'esm',
      minify: true,
      charset: 'utf8',
      target: 'es2020',
      logLevel: 'info'
    }),
    esbuild.build({
      entryPoints: [path.join(root, 'client', 'login', 'login.js')],
      outfile: path.join(root, 'client', 'assets', 'build', 'login.js'),
      bundle: true,
      format: 'esm',
      minify: true,
      charset: 'utf8',
      target: 'es2020',
      logLevel: 'info'
    })
  ]);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
