import { one } from "@/server/db";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await one("select 1 from earned_days limit 0");
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { ok: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
