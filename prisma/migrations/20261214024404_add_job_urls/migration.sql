-- CreateTable
CREATE TABLE "job_urls" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "added_date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "platform" TEXT NOT NULL,
    "original_job_link" TEXT NOT NULL,
    "company" TEXT NOT NULL DEFAULT '',
    "role" TEXT NOT NULL DEFAULT '',
    "job_platform_link" TEXT NOT NULL,
    "stack" TEXT NOT NULL DEFAULT '',
    "job_posted_date" DATETIME,
    "addedById" TEXT NOT NULL,
    CONSTRAINT "job_urls_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
