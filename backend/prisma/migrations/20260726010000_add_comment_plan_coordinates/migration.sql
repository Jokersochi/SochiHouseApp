-- A client can anchor a comment to a relative point on the 2D site plan.
-- Percentages preserve the intent when the conceptual plot dimensions are later adjusted.
ALTER TABLE "ProjectComment" ADD COLUMN "planX" REAL;
ALTER TABLE "ProjectComment" ADD COLUMN "planY" REAL;
