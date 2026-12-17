-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PAID', 'REFUNDED');

-- AlterEnum
ALTER TYPE "BorrowStatus" ADD VALUE 'CONFIRMED';

-- AlterTable
ALTER TABLE "borrow_requests" ADD COLUMN     "paid_amount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "payment_status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID',
ADD COLUMN     "razorpay_order_id" TEXT,
ADD COLUMN     "razorpay_payment_id" TEXT,
ADD COLUMN     "refund_id" TEXT;

-- AlterTable
ALTER TABLE "resources" ADD COLUMN     "deposit_amount" INTEGER NOT NULL DEFAULT 100;
