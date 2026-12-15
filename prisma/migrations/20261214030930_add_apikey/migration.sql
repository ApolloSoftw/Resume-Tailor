-- CreateTable
CREATE TABLE "apikey" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "purpose" TEXT NOT NULL,
    "profileID" TEXT NOT NULL DEFAULT '',
    "model" TEXT NOT NULL,
    "value" TEXT NOT NULL
);
