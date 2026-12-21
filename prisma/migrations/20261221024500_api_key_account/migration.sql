-- AlterTable
ALTER TABLE "apikey" ADD COLUMN "account_id" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE UNIQUE INDEX "apikey_account_id_purpose_key" ON "apikey"("account_id", "purpose");
