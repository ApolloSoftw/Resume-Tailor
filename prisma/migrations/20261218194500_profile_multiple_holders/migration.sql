-- DropIndex
DROP INDEX "account_profiles_profile_id_key";

-- CreateIndex
CREATE UNIQUE INDEX "account_profiles_account_id_profile_id_key" ON "account_profiles"("account_id", "profile_id");

-- CreateIndex
CREATE INDEX "account_profiles_profile_id_idx" ON "account_profiles"("profile_id");
