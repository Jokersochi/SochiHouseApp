const fs = require('fs/promises')
const path = require('path')
const { randomBytes } = require('crypto')
const { PrismaClient } = require('@prisma/client')

const databaseUrl = process.env.DATABASE_URL || ''
const backupDirectory = path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), 'backups'))

if (!databaseUrl.startsWith('file:')) {
  console.error('SQLite backup requires DATABASE_URL to start with "file:".')
  process.exit(1)
}

function sqliteLiteral(value) {
  return value.replace(/\\/g, '/').replace(/'/g, "''")
}

function prismaFileUrl(filePath) {
  return `file:${filePath.replace(/\\/g, '/')}`
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-')
}

async function main() {
  await fs.mkdir(backupDirectory, { recursive: true })

  const backupPath = path.join(
    backupDirectory,
    `sochi-house-${timestamp()}-${randomBytes(4).toString('hex')}.db`,
  )
  const source = new PrismaClient()
  let verifier

  try {
    // SQLite creates a transactionally consistent standalone database.
    await source.$executeRawUnsafe(`VACUUM INTO '${sqliteLiteral(backupPath)}'`)

    verifier = new PrismaClient({
      datasources: { db: { url: prismaFileUrl(backupPath) } },
    })
    const integrityRows = await verifier.$queryRawUnsafe('PRAGMA integrity_check')
    const integrityOk = Array.isArray(integrityRows)
      && integrityRows.some((row) => row && typeof row === 'object' && Object.values(row).includes('ok'))

    if (!integrityOk) {
      throw new Error(`Backup integrity check failed: ${JSON.stringify(integrityRows)}`)
    }

    const [users, projects, comments, decisions, revisions] = await Promise.all([
      verifier.user.count(),
      verifier.project.count(),
      verifier.projectComment.count(),
      verifier.projectDecision.count(),
      verifier.projectRevision.count(),
    ])
    const stat = await fs.stat(backupPath)

    console.log(JSON.stringify({
      ok: true,
      backupPath,
      sizeBytes: stat.size,
      integrity: 'ok',
      records: { users, projects, comments, decisions, revisions },
    }))
  } finally {
    await verifier?.$disconnect()
    await source.$disconnect()
  }
}

main().catch((error) => {
  console.error(`SQLite backup failed: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
