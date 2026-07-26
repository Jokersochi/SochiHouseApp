const assert = require('node:assert/strict')
const fs = require('fs/promises')
const net = require('net')
const os = require('os')
const path = require('path')
const { once } = require('events')
const { spawn, spawnSync } = require('child_process')

const backendRoot = path.resolve(__dirname, '..')

function fileUrl(filePath) {
  return `file:${filePath.replace(/\\/g, '/')}`
}

function runNodeScript(script, environment) {
  const result = spawnSync(process.execPath, [script], {
    cwd: backendRoot,
    env: environment,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  })
  if (result.status !== 0) {
    throw new Error(`${script} failed\n${result.stdout || ''}\n${result.stderr || ''}`.trim())
  }
  return result.stdout.trim()
}

async function freePort() {
  const probe = net.createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const address = probe.address()
  const port = typeof address === 'object' && address ? address.port : 0
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()))
  if (!port) throw new Error('Could not allocate a smoke-test port.')
  return port
}

async function waitForServer(baseUrl, server) {
  let lastError
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Backend exited early with code ${server.exitCode}.`)
    try {
      const response = await fetch(`${baseUrl}/health`)
      if (response.ok) return
    } catch (error) {
      lastError = error
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw lastError || new Error('Backend did not become healthy.')
}

async function responseJson(response, expectedStatus) {
  const payload = await response.json().catch(() => null)
  assert.equal(
    response.status,
    expectedStatus,
    `${response.url} expected ${expectedStatus}, received ${response.status}: ${JSON.stringify(payload)}`,
  )
  return payload
}

async function stopServer(server) {
  if (server.exitCode !== null) return
  server.kill('SIGTERM')
  await Promise.race([
    once(server, 'exit'),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Backend shutdown timed out.')), 10_000)),
  ])
}

async function main() {
  const temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sochi-house-launch-smoke-'))
  const databasePath = path.join(temporaryRoot, 'smoke.db')
  const backupDirectory = path.join(temporaryRoot, 'backups')
  const databaseUrl = fileUrl(databasePath)
  const port = await freePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const email = `launch-smoke-${Date.now()}@example.test`
  const privateSentinel = `PRIVATE_${Date.now()}_${Math.random().toString(16).slice(2)}`
  const environment = {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    DATABASE_URL: databaseUrl,
    JWT_SECRET: 'launch-smoke-secret-that-is-long-enough-and-never-production',
    BACKUP_DIR: backupDirectory,
    CORS_ORIGIN: '',
  }
  const serverLogs = []
  let server

  try {
    const migration = spawnSync(process.execPath, [
      path.join('node_modules', 'prisma', 'build', 'index.js'),
      'migrate',
      'deploy',
    ], {
      cwd: backendRoot,
      env: { ...environment, PRISMA_HIDE_UPDATE_MESSAGE: 'true' },
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
    })
    if (migration.status !== 0) {
      throw new Error(`Prisma migration failed\n${migration.stdout || ''}\n${migration.stderr || ''}`.trim())
    }

    server = spawn(process.execPath, [path.join('dist', 'index.js')], {
      cwd: backendRoot,
      env: environment,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    server.stdout.on('data', (chunk) => serverLogs.push(chunk.toString()))
    server.stderr.on('data', (chunk) => serverLogs.push(chunk.toString()))
    await waitForServer(baseUrl, server)

    const jsonHeaders = { 'content-type': 'application/json' }
    const registration = await responseJson(await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ email, password: 'launch-smoke-password', name: privateSentinel }),
    }), 201)
    const ownerHeaders = { ...jsonHeaders, authorization: `Bearer ${registration.token}` }

    const project = await responseJson(await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        name: 'Launch smoke project',
        payload: { plotW: 24, plotH: 30, houseW: 12, houseH: 10, notes: privateSentinel },
      }),
    }), 201)

    await responseJson(await fetch(`${baseUrl}/api/projects/${project.id}`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({
        name: 'Launch smoke project',
        revisionLabel: 'Компактный дом',
        payload: { plotW: 24, plotH: 30, houseW: 11, houseH: 10, floors: 2, notes: privateSentinel },
      }),
    }), 200)
    const revisions = await responseJson(await fetch(`${baseUrl}/api/projects/${project.id}/revisions`, {
      headers: ownerHeaders,
    }), 200)
    const sharedAlternative = revisions.find((revision) => revision.revisionNumber === 1)
    assert.ok(sharedAlternative)

    const share = await responseJson(await fetch(`${baseUrl}/api/projects/${project.id}/share`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({ revisionIds: [sharedAlternative.id] }),
    }), 200)

    const publicProject = await responseJson(await fetch(`${baseUrl}/api/projects/shared/${share.shareToken}`), 200)
    assert.equal(Object.hasOwn(publicProject.payload, 'notes'), false)
    assert.equal(Object.hasOwn(publicProject, 'comments'), false)
    assert.equal(publicProject.payload.houseW, 11)
    assert.equal(publicProject.sharedOptions.length, 1)
    assert.equal(publicProject.sharedOptions[0].revisionId, sharedAlternative.id)
    assert.equal(publicProject.sharedOptions[0].payload.houseW, 12)
    assert.equal(Object.hasOwn(publicProject.sharedOptions[0].payload, 'notes'), false)

    const rejectedFeedback = await fetch(`${baseUrl}/api/projects/shared/${share.shareToken}/comments`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ body: 'Missing acknowledgement' }),
    })
    assert.equal(rejectedFeedback.status, 400)

    const rejectedUnsharedRevision = await fetch(`${baseUrl}/api/projects/shared/${share.shareToken}/comments`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        body: 'Feedback for a hidden option',
        revisionId: 'not-a-shared-revision',
        privacyAccepted: true,
      }),
    })
    assert.equal(rejectedUnsharedRevision.status, 400)

    await responseJson(await fetch(`${baseUrl}/api/projects/shared/${share.shareToken}/comments`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        authorName: privateSentinel,
        body: `Move the entrance ${privateSentinel}`,
        planPoint: { x: 22.5, y: 76.1 },
        revisionId: sharedAlternative.id,
        privacyAccepted: true,
      }),
    }), 201)
    await responseJson(await fetch(`${baseUrl}/api/projects/shared/${share.shareToken}/decisions`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        decision: 'needs_revision',
        note: privateSentinel,
        revisionId: sharedAlternative.id,
        privacyAccepted: true,
      }),
    }), 201)

    const projectsBeforeRead = await responseJson(await fetch(`${baseUrl}/api/projects`, { headers: ownerHeaders }), 200)
    const summaryBeforeRead = projectsBeforeRead.find((item) => item.id === project.id)
    assert.equal(summaryBeforeRead.unreadFeedbackCount, 2)

    const feedback = await responseJson(await fetch(`${baseUrl}/api/projects/${project.id}/feedback`, {
      headers: ownerHeaders,
    }), 200)
    assert.equal(feedback.newlyReadCount, 2)
    assert.deepEqual(feedback.comments[0].planPoint, { x: 22.5, y: 76.1 })
    assert.equal(feedback.comments[0].revisionId, sharedAlternative.id)
    assert.match(feedback.comments[0].revisionLabel, /Версия 1/)
    assert.equal(feedback.decisions[0].revisionId, sharedAlternative.id)
    assert.equal(JSON.stringify(feedback).includes('privacyAcceptedAt'), false)

    const projectsAfterRead = await responseJson(await fetch(`${baseUrl}/api/projects`, { headers: ownerHeaders }), 200)
    const summaryAfterRead = projectsAfterRead.find((item) => item.id === project.id)
    assert.equal(summaryAfterRead.unreadFeedbackCount, 0)

    const backupReport = JSON.parse(runNodeScript(path.join('scripts', 'backup-sqlite.js'), environment))
    assert.equal(backupReport.ok, true)
    assert.equal(backupReport.integrity, 'ok')
    assert.ok(backupReport.records.projects >= 1)

    const metricsOutput = runNodeScript(path.join('scripts', 'pilot-metrics.js'), environment)
    assert.equal(metricsOutput.includes(email), false)
    assert.equal(metricsOutput.includes(privateSentinel), false)
    const metrics = JSON.parse(metricsOutput)
    for (const rate of Object.values(metrics.funnelPercent)) {
      assert.ok(rate >= 0 && rate <= 100, `Invalid funnel percentage: ${rate}`)
    }

    const deletion = await fetch(`${baseUrl}/api/projects/${project.id}`, {
      method: 'DELETE',
      headers: ownerHeaders,
    })
    assert.equal(deletion.status, 204)
    assert.equal((await fetch(`${baseUrl}/api/projects/shared/${share.shareToken}`)).status, 404)

    console.log(JSON.stringify({
      ok: true,
      checks: [
        'migrations',
        'health',
        'registration',
        'project',
        'public payload filtering',
        'share-safe concept comparison',
        'privacy acknowledgement',
        'plan-anchored feedback',
        'unread inbox',
        'verified backup',
        'privacy-safe metrics',
        'cascade deletion',
      ],
    }))
  } catch (error) {
    if (serverLogs.length > 0) console.error(serverLogs.join('').trim())
    throw error
  } finally {
    if (server) await stopServer(server)
    await fs.rm(temporaryRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

main().catch((error) => {
  console.error(`Launch smoke test failed: ${error instanceof Error ? error.stack || error.message : String(error)}`)
  process.exitCode = 1
})
