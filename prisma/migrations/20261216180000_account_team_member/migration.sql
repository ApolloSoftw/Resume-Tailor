-- AlterTable
ALTER TABLE "accounts" ADD COLUMN "name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "accounts" ADD COLUMN "approved" BOOLEAN NOT NULL DEFAULT true;

INSERT INTO "accounts" ("id", "name", "email", "password", "permission", "approved", "drive_folder_id", "drive_folder_name", "createdAt", "updatedAt")
SELECT 'default-jeffrey-clark', 'Jeffrey Clark', 'jeffreyclarke270@gmail.com', 'admin', '["admin","job gather","bid"]', 1, '', '', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "accounts" WHERE "email" = 'jeffreyclarke270@gmail.com');

UPDATE "accounts"
SET "name" = 'Jeffrey Clark', "password" = 'admin', "approved" = 1
WHERE "email" = 'jeffreyclarke270@gmail.com';
