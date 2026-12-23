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
 * the 10B milestone ledger. Management-auth guarded, read-only, never resets.
 */
export async function GET(request?: Request) {
  const authError = await requireManagementAuth(request, { alwaysRequireAuth: true });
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
