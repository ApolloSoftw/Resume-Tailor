CREATE TABLE "activities" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" TEXT NOT NULL DEFAULT '',
    "actor_name" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT ''
);

CREATE INDEX "activities_at_idx" ON "activities"("at");

INSERT INTO "activities" ("id", "at", "actor_id", "actor_name", "action", "detail")
SELECT
    'found-' || "job_urls"."id",
    "job_urls"."added_date",
    COALESCE("job_urls"."finder_id", ''),
    COALESCE(
        (SELECT CASE WHEN trim("accounts"."name") <> '' THEN "accounts"."name" ELSE "accounts"."email" END FROM "accounts" WHERE "accounts"."id" = "job_urls"."finder_id"),
        (SELECT "User"."name" FROM "User" WHERE "User"."id" = "job_urls"."finder_id"),
        ''
    ),
    'Found job',
    CASE
        WHEN trim("job_urls"."company") <> '' AND trim("job_urls"."role") <> '' THEN trim("job_urls"."company") || ' — ' || trim("job_urls"."role")
        WHEN trim("job_urls"."company") <> '' THEN trim("job_urls"."company")
        ELSE trim("job_urls"."role")
    END
FROM "job_urls";

INSERT INTO "activities" ("id", "at", "actor_id", "actor_name", "action", "detail")
SELECT
    'bid-' || "job_profile"."id",
    "job_profile"."bid_date",
    '',
    '',
    CASE
        WHEN "job_profile"."bid_status" IN ('scheduled_interview', 'interview') THEN 'Scheduled interview'
        WHEN "job_profile"."bid_status" IN ('success', 'done') THEN 'Bid success'
        WHEN "job_profile"."bid_status" = 'failed' THEN 'Bid failed'
        WHEN "job_profile"."bid_status" = 'expired' THEN 'Bid expired'
        ELSE 'Bid pending'
    END,
    CASE
        WHEN trim("job_urls"."company") <> '' AND trim("job_urls"."role") <> '' THEN "profiles"."name" || ' · ' || trim("job_urls"."company") || ' — ' || trim("job_urls"."role")
        WHEN trim("job_urls"."company") <> '' THEN "profiles"."name" || ' · ' || trim("job_urls"."company")
        WHEN trim("job_urls"."role") <> '' THEN "profiles"."name" || ' · ' || trim("job_urls"."role")
        ELSE "profiles"."name"
    END
FROM "job_profile"
JOIN "job_urls" ON "job_urls"."id" = "job_profile"."job_id"
JOIN "profiles" ON "profiles"."id" = "job_profile"."profile_id"
WHERE "profiles"."deleted_status" = 0;
