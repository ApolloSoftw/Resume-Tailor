-- CreateTable
CREATE TABLE "job_profile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "job_id" TEXT NOT NULL,
    "profile_id" TEXT NOT NULL,
    "already" BOOLEAN NOT NULL DEFAULT false,
    "bid_status" TEXT NOT NULL DEFAULT 'pending',
    "reason" TEXT NOT NULL DEFAULT '',
    "bid_date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resume_link" TEXT NOT NULL DEFAULT '',
    "cost" REAL NOT NULL DEFAULT 0,
    CONSTRAINT "job_profile_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "job_urls" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "job_profile_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "job_profile_job_id_profile_id_key" ON "job_profile"("job_id", "profile_id");
