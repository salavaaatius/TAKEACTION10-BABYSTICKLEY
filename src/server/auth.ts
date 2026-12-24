import { betterAuth } from "better-auth";
import { headers } from "next/headers";
import { appendFile, mkdir } from "node:fs/promises";
import nodemailer from "nodemailer";
import { pool, one, isAdmin, local } from "./db";
import { appOrigin } from "@/lib/origin.mjs";
const baseURL = appOrigin(process.env);
async function deliver(email: string, subject: string, url: string) {
  if (local) {
    await mkdir(".local", { recursive: true });
    await appendFile(
      ".local/mail.txt",
      [new Date().toISOString(), email, subject, url, "", ""].join("\n"),
      { mode: 0o600 },
    );
    return;
  }
  if (!process.env.SMTP_URL || !process.env.MAIL_FROM)
    throw Error("SMTP not configured");
  const transport = nodemailer.createTransport(process.env.SMTP_URL, {
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  await transport.sendMail({
    from: process.env.MAIL_FROM,
    to: email,
    subject: "Goal Ladder · " + subject,
    text:
      subject +
      "\n\n" +
      url +
      "\n\nЕсли вы не отправляли запрос, проигнорируйте письмо.",
  });
}
export const auth = betterAuth({
  database: pool,
  baseURL,
  appName: "Goal Ladder",
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) =>
      deliver(user.email, "Сменить пароль", url),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) =>
      deliver(user.email, "Подтвердить почту", url),
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-up/email": { window: 60, max: 6 },
      "/request-password-reset": { window: 60, max: 5 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const name = user.name.trim();
          if (!name || name.length > 48) return false;
          return { data: { ...user, name } };
        },
      },
    },
  },
});
export async function viewer(h: Headers | Awaited<ReturnType<typeof headers>>) {
  const session = await auth.api.getSession({ headers: h });
  if (!session?.user.emailVerified) return null;
  const { id, name, email } = session.user;
  const blocked = !!(await one("select 1 from blocked where uid=$1", [id]));
  return { id, name, blocked, admin: !blocked && isAdmin(email) };
}
export type Viewer = Awaited<ReturnType<typeof viewer>>;
