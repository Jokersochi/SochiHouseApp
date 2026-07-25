-- Measurable, privacy-safe feedback-loop metrics. IP addresses are never stored.
ALTER TABLE "Project" ADD COLUMN "shareViews" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Project" ADD COLUMN "shareLastViewedAt" DATETIME;
