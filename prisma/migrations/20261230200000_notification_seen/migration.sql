CREATE TABLE "NotificationSeen" (
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'posting',
    "notifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationSeen_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "NotificationSeen_notifiedAt_idx" ON "NotificationSeen"("notifiedAt");
CREATE INDEX "NotificationSeen_kind_notifiedAt_idx" ON "NotificationSeen"("kind", "notifiedAt");
