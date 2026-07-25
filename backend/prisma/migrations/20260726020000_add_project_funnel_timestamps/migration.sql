-- Privacy-safe timestamps for the pilot funnel. No IP, feedback text, or user identity
-- is duplicated into analytics fields.
ALTER TABLE "Project" ADD COLUMN "shareCreatedAt" DATETIME;
ALTER TABLE "Project" ADD COLUMN "firstFeedbackAt" DATETIME;
