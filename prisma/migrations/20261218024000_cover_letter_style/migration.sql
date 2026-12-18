CREATE TABLE "cover_letter_style" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "preview_pdf" TEXT NOT NULL,
    "drive_file_id" TEXT NOT NULL DEFAULT '',
    "google_connection_id" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX "cover_letter_style_name_key" ON "cover_letter_style"("name");
