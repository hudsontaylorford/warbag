import { afterEach, expect, it, vi } from "vitest";
import { sendEmail, signInLinkEmail } from "@/lib/email";

// Resend is never called for real: fetch is replaced and only inspected.
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("sends the app's sender name with EMAIL_FROM's address, and both parts", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test_not_real");
  vi.stubEnv("EMAIL_FROM", "Hudson <hudson@warbag.rodeo>");
  vi.stubEnv("BETTER_AUTH_URL", "https://warbag.example");
  const fetch = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetch);

  await sendEmail({ to: "sam@example.test", ...signInLinkEmail("https://warbag.example/in/x", "Ford Family", "sam@example.test") });

  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.resend.com/emails");
  const body = JSON.parse(String(init.body));
  expect(body.from).toBe("Gyfte from Hudson <hudson@warbag.rodeo>");
  expect(body.subject).toBe("Your Ford Family gift lists on warbag");
  expect(body.text).toContain("https://warbag.example/in/x");
  expect(body.html).toContain("<!doctype html>");
  expect(body).not.toHaveProperty("fromName");
});

it("an email without a sender name keeps EMAIL_FROM as it is", async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test_not_real");
  vi.stubEnv("EMAIL_FROM", "Hudson <hudson@warbag.rodeo>");
  const fetch = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetch);
  await sendEmail({ to: "sam@example.test", subject: "s", text: "t" });
  expect(JSON.parse(String((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body)).from).toBe("Hudson <hudson@warbag.rodeo>");
});
