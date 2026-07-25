-- Historical feedback remains valid; new public submissions require and record
-- an explicit acknowledgement of the pilot data notice.
ALTER TABLE "ProjectComment" ADD COLUMN "privacyAcceptedAt" DATETIME;
ALTER TABLE "ProjectDecision" ADD COLUMN "privacyAcceptedAt" DATETIME;
