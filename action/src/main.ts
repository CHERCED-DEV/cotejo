import { run } from './run.js'

try {
  process.exitCode = run(process.env, process.env.GITHUB_WORKSPACE ?? process.cwd(), (s) => process.stdout.write(s.endsWith('\n') ? s : `${s}\n`))
} catch (e) {
  process.stdout.write(`::error title=Cotejo::${(e as Error).message}\n`)
  process.exitCode = 2
}
