-- CreateTable
CREATE TABLE "company_boards" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "company_key" TEXT NOT NULL,
    "company_name" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "board_id" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "company_boards_company_key_provider_board_id_key" UNIQUE ("company_key", "provider", "board_id")
);
