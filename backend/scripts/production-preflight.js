const fs = require('fs')
const path = require('path')

const errors = []
const warnings = []
const nodeEnv = process.env.NODE_ENV
const jwtSecret = process.env.JWT_SECRET || ''
const databaseUrl = process.env.DATABASE_URL || ''
const frontendDistDir = process.env.FRONTEND_DIST_DIR
const backupDir = process.env.BACKUP_DIR

if (nodeEnv !== 'production') errors.push('NODE_ENV must be "production".')
if (jwtSecret.length < 32 || /replace-with|local-development|verification-only/i.test(jwtSecret)) {
  errors.push('JWT_SECRET must be a unique production secret of at least 32 characters.')
}
if (!databaseUrl) errors.push('DATABASE_URL is required.')
if (databaseUrl && !databaseUrl.startsWith('file:')) {
  errors.push('This release uses a SQLite Prisma schema; DATABASE_URL must start with "file:". Do not point it at PostgreSQL until the dedicated database migration is implemented.')
}

if (frontendDistDir) {
  const indexFile = path.resolve(frontendDistDir, 'index.html')
  if (!fs.existsSync(indexFile)) errors.push(`FRONTEND_DIST_DIR does not contain index.html: ${indexFile}`)
} else {
  warnings.push('FRONTEND_DIST_DIR is empty; an external web server must serve the frontend.')
}

if (!process.env.REPLICATE_API_TOKEN) warnings.push('REPLICATE_API_TOKEN is not set; AI renders will return a configured 503 response.')
if (!backupDir) warnings.push('BACKUP_DIR is empty; configure a persistent directory and schedule npm run backup:sqlite before accepting pilot data.')

for (const warning of warnings) console.warn(`WARN: ${warning}`)
for (const error of errors) console.error(`ERROR: ${error}`)

if (errors.length > 0) process.exit(1)
console.log('Production preflight passed.')
