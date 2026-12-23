import { NextResponse } from "next/server";
import { requireManagementAuth } from "@/lib/api/requireManagementAuth";
import { getKernelTokenStats } from "@/lib/db/kernelTokenLedger";
import { sanitizeErrorMessage } from "@omniroute/open-sse/utils/error";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * GET /api/system/token-stats
 * Persistent lifetime/today/window/daily/provider/model token aggregate plus
 * the 10B milestone ledger. Read-only aggregate for the dashboard ledger cards:
 * management-auth guarded whenever login is required, and open on local installs
 * where the operator disabled login (same fail-open tier as /api/settings).
 */
export async function GET(request?: Request) {
  const authError = await requireManagementAuth(request);
  if (authError) return authError;

  try {
    return NextResponse.json(getKernelTokenStats(), { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[TokenStats] Failed to read token ledger:", sanitizeErrorMessage(error));
    return NextResponse.json(
      { error: "Failed to load token statistics" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
