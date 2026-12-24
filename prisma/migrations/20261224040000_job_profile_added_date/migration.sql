-- Keep each profile's own added date. A later profile must not inherit the first saver's job URL date.
ALTER TABLE "job_profile" ADD COLUMN "added_date" DATETIME NOT NULL DEFAULT 0;

UPDATE "job_profile"
SET "added_date" = COALESCE(
  (
    SELECT "job_sheet_syncs"."updatedAt"
    FROM "job_sheet_syncs"
    WHERE "job_sheet_syncs"."job_url_id" = "job_profile"."job_id"
      AND "job_sheet_syncs"."profile_id" = "job_profile"."profile_id"
  ),
  (
    SELECT "job_urls"."added_date"
    FROM "job_urls"
    WHERE "job_urls"."id" = "job_profile"."job_id"
  )
);
