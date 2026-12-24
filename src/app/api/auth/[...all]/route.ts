import { auth } from "@/server/auth";
import { appOrigin } from "@/lib/origin.mjs";
const permitted = new Set([
  "sign-in/email",
  "sign-up/email",
  "sign-out",
  "verify-email",
  "send-verification-email",
  "request-password-reset",
  "reset-password",
  "get-session",
]);
async function handle(request: Request) {
  const path = new URL(request.url).pathname.slice("/api/auth/".length);
  if (!permitted.has(path) && !/^reset-password\/[\w-]+$/.test(path))
    return new Response(null, { status: 404 });
  if (
    request.method === "POST" &&
    request.headers.get("origin") !== appOrigin(process.env)
  )
    return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length")) > 16384)
    return new Response(null, { status: 413 });
  return auth.handler(request);
}
export { handle as GET, handle as POST };
