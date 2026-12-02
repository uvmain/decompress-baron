import type { DecompressedFile } from './types.js'
import { Buffer } from 'node:buffer'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { extract as tarExtract } from 'tar'

const relativePathRegex = /\\/g

/**
 * Decompress a tar or tar.gz buffer.
 * Uses node-tar to extract into a temporary directory, then reads results.
 */
export async function decompressTar(buffer: Buffer): Promise<DecompressedFile[]> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uvdc-'))

  try {
    await tarExtract({ cwd: tempDir, strip: 0, input: buffer })

    return readDirectory(tempDir, tempDir)
  }
  finally {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

function readDirectory(directory: string, root: string): DecompressedFile[] {
  const results: DecompressedFile[] = []
  const entries = fs.readdirSync(directory, { withFileTypes: true })

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)
    const relativePath = path.relative(root, fullPath).replace(relativePathRegex, '/')

    if (entry.isSymbolicLink()) {
      const linkTarget = fs.readlinkSync(fullPath)
      results.push({
        path: relativePath,
        type: 'symlink',
        data: Buffer.alloc(0),
        linkTarget,
      })
    }
    else if (entry.isDirectory()) {
      results.push({
        path: relativePath,
        type: 'directory',
        data: Buffer.alloc(0),
      })
      results.push(...readDirectory(fullPath, root))
    }
    else if (entry.isFile()) {
      results.push({
        path: relativePath,
        type: 'file',
        data: fs.readFileSync(fullPath),
      })
    }
  }

  return results
}
