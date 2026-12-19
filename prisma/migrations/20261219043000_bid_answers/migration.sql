-- CreateTable
CREATE TABLE "bid_answers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "job_profile_id" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bid_answers_job_profile_id_fkey" FOREIGN KEY ("job_profile_id") REFERENCES "job_profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "bid_answers_job_profile_id_idx" ON "bid_answers"("job_profile_id");
