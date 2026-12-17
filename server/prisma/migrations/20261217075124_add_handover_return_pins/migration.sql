-- AlterTable
ALTER TABLE "borrow_requests" ADD COLUMN     "borrowed_at" TIMESTAMP(3),
ADD COLUMN     "handover_pin" TEXT,
ADD COLUMN     "handover_pin_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "return_pin" TEXT,
ADD COLUMN     "return_pin_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "returned_at" TIMESTAMP(3);
