// Adds the Work Order Log tables. Safe to run more than once.
// Run with: node scripts/migrate-work-orders.mjs
import 'dotenv/config'
import { createClient } from '@libsql/client'

const client = createClient({
  url: process.env.DATABASE_URL,
  authToken: process.env.DATABASE_AUTH_TOKEN,
})

const sql = [
  `CREATE TABLE IF NOT EXISTS "WorkOrder" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "woNumber" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "WorkOrder_woNumber_key" ON "WorkOrder"("woNumber")`,
  `CREATE TABLE IF NOT EXISTS "WorkOrderEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "workOrderId" INTEGER NOT NULL,
    "submittedBy" INTEGER,
    "submittedByName" TEXT NOT NULL,
    "entryDate" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkOrderEntry_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkOrderEntry_submittedBy_fkey" FOREIGN KEY ("submittedBy") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "WorkOrderEntry_workOrderId_idx" ON "WorkOrderEntry"("workOrderId")`,
  `CREATE TABLE IF NOT EXISTS "WorkOrderItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "entryId" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "material" TEXT NOT NULL,
    "qtyCompleted" INTEGER NOT NULL DEFAULT 0,
    "qtyInProcess" INTEGER NOT NULL DEFAULT 0,
    "scrap" INTEGER NOT NULL DEFAULT 0,
    "detail" TEXT,
    CONSTRAINT "WorkOrderItem_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "WorkOrderEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "WorkOrderItem_entryId_idx" ON "WorkOrderItem"("entryId")`,
]

for (const stmt of sql) {
  await client.execute(stmt)
  console.log('OK:', stmt.split('\n')[0])
}

const check = await client.execute(`SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'WorkOrder%'`)
console.log('Verify:', check.rows.map(r => r.name))
