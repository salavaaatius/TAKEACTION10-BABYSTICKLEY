import { test } from "node:test";
import assert from "node:assert/strict";
import { hostedConfig } from "../scripts/hosting.mjs";
import { appOrigin } from "../src/lib/origin.mjs";

const config = {
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: "main",
  VERCEL_PROJECT_PRODUCTION_URL: "site.example.invalid",
  LOCAL_MAIL: "0",
  BETTER_AUTH_SECRET: "x".repeat(48),
  MAIL_FROM: "sender@example.invalid",
  ADMIN_EMAILS: "owner@example.invalid",
  DATABASE_URL: "postgresql://db.example.invalid/app?sslmode=verify-full",
  SMTP_URL: "smtps://test:example@smtp.example.invalid:465",
};

test("Один адрес для проверки Origin и ссылок из писем", () => {
  assert.equal(hostedConfig(config), "https://site.example.invalid");
  assert.equal(
    appOrigin({ BETTER_AUTH_URL: "http://127.0.0.1:3100" }),
    "http://127.0.0.1:3100",
  );
  assert.equal(appOrigin({ ...config, VERCEL_ENV: "preview" }), undefined);
  assert.equal(
    hostedConfig({
      ...config,
      SMTP_URL: "smtp://test:example@smtp.example.invalid:587?requireTLS=true",
      BETTER_AUTH_URL: "https://custom.example.invalid",
    }),
    "https://custom.example.invalid",
  );
});

test("Сборка для хостинга останавливается до миграций при ошибке настроек", () => {
  for (const change of [
    { VERCEL_ENV: "preview" },
    { VERCEL_GIT_COMMIT_REF: "topic" },
    { LOCAL_MAIL: "1" },
    { BETTER_AUTH_SECRET: "short" },
    { BETTER_AUTH_URL: "http://localhost" },
    { MAIL_FROM: "" },
    { ADMIN_EMAILS: "" },
    { VERCEL_PROJECT_PRODUCTION_URL: "" },
    { DATABASE_URL: "postgres://db.example.invalid/app" },
    {
      DATABASE_URL:
        "postgres://db-pooler.example.invalid/app?sslmode=verify-full",
    },
    { SMTP_URL: "smtp://test:example@smtp.example.invalid:587" },
  ])
    assert.throws(() => hostedConfig({ ...config, ...change }));
  assert.throws(
    () => hostedConfig({ ...config, SMTP_URL: "private value" }),
    /^Error: Check SMTP_URL$/,
  );
});
