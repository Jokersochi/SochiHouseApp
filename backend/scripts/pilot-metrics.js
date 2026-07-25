const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

function percent(numerator, denominator) {
  if (denominator === 0) return 0
  return Math.round((numerator / denominator) * 1000) / 10
}

function medianHours(values) {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const median = sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle]
  return Math.round((median / 3_600_000) * 10) / 10
}

async function main() {
  const [users, projects, decisionsByType] = await Promise.all([
    prisma.user.count(),
    prisma.project.findMany({
      select: {
        createdAt: true,
        shareToken: true,
        shareCreatedAt: true,
        shareViews: true,
        firstFeedbackAt: true,
        _count: { select: { comments: true, decisions: true } },
      },
    }),
    prisma.projectDecision.groupBy({
      by: ['decision'],
      _count: { _all: true },
    }),
  ])

  const totalProjects = projects.length
  const shared = projects.filter((project) => (
    project.shareCreatedAt
    || project.shareToken
    || project.shareViews > 0
    || project._count.comments > 0
    || project._count.decisions > 0
  ))
  const viewed = projects.filter((project) => project.shareViews > 0)
  const feedback = projects.filter((project) => project._count.comments > 0 || project._count.decisions > 0)
  const decided = projects.filter((project) => project._count.decisions > 0)
  const viewedWithFeedback = viewed.filter((project) => project._count.comments > 0 || project._count.decisions > 0)

  const timeToShare = projects
    .filter((project) => project.shareCreatedAt)
    .map((project) => project.shareCreatedAt.getTime() - project.createdAt.getTime())
    .filter((duration) => duration >= 0)
  const timeToFeedback = projects
    .filter((project) => project.shareCreatedAt && project.firstFeedbackAt)
    .map((project) => project.firstFeedbackAt.getTime() - project.shareCreatedAt.getTime())
    .filter((duration) => duration >= 0)

  const decisions = Object.fromEntries(decisionsByType.map((row) => [row.decision, row._count._all]))
  const report = {
    generatedAt: new Date().toISOString(),
    privacy: 'aggregate counts and durations only; no emails, names, IP addresses, feedback text, or share tokens',
    totals: {
      accounts: users,
      projects: totalProjects,
      sharedProjects: shared.length,
      viewedProjects: viewed.length,
      feedbackProjects: feedback.length,
      viewedWithFeedbackProjects: viewedWithFeedback.length,
      decisionProjects: decided.length,
      comments: projects.reduce((sum, project) => sum + project._count.comments, 0),
      decisions: projects.reduce((sum, project) => sum + project._count.decisions, 0),
      decisionResponses: decisions,
    },
    funnelPercent: {
      projectToShare: percent(shared.length, totalProjects),
      shareToView: percent(viewed.length, shared.length),
      viewedToFeedback: percent(viewedWithFeedback.length, viewed.length),
      feedbackToDecision: percent(decided.length, feedback.length),
    },
    medianHours: {
      projectToShare: medianHours(timeToShare),
      shareToFirstFeedback: medianHours(timeToFeedback),
    },
    timestampCoverage: {
      projectsWithShareCreatedAt: timeToShare.length,
      projectsWithShareAndFeedbackTimestamps: timeToFeedback.length,
      feedbackProjectsWithoutTrackedView: feedback.length - viewedWithFeedback.length,
    },
  }

  console.log(JSON.stringify(report, null, 2))
}

main()
  .catch((error) => {
    console.error(`Pilot metrics failed: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
