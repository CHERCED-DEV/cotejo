import { existsSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'

export class OutsideRootError extends Error {
  constructor(
    readonly requested: string,
    readonly root: string,
  ) {
    super(`ruta fuera de la carpeta raíz: ${requested}`)
    this.name = 'OutsideRootError'
  }
}

export function realPath(p: string): string {
  try {
    return realpathSync.native(p)
  } catch {
    return resolve(p)
  }
}

export function isInside(root: string, target: string): boolean {
  const rel = relative(root, target)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

function nearestExisting(p: string): string {
  let cur = p
  while (!existsSync(cur)) {
    const parent = dirname(cur)
    if (parent === cur) return cur
    cur = parent
  }
  return cur
}

export function resolveInsideRoot(root: string, requested: string, base: string = root): string {
  const rootAbs = resolve(root)
  const rootReal = realPath(rootAbs)
  const candidate = resolve(base, requested)
  if (!isInside(rootAbs, candidate) && !isInside(rootReal, candidate)) throw new OutsideRootError(requested, root)
  const existing = nearestExisting(candidate)
  const existingReal = realPath(existing)
  if (!isInside(rootReal, existingReal)) throw new OutsideRootError(requested, root)
  return existing === candidate ? existingReal : resolve(existingReal, relative(existing, candidate))
}

export function toPosix(p: string): string {
  return p.split(sep).join('/')
}

export function relativeToRoot(root: string, absolute: string): string {
  return toPosix(relative(realPath(resolve(root)), absolute)) || '.'
}
