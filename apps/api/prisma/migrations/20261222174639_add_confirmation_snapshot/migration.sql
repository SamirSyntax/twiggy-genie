/*
  Warnings:

  - Added the required column `cartSnapshot` to the `Confirmation` table without a default value. This is not possible if the table is not empty.
  - Added the required column `totalAmount` to the `Confirmation` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Confirmation" ADD COLUMN     "cartSnapshot" TEXT NOT NULL,
ADD COLUMN     "totalAmount" INTEGER NOT NULL;
