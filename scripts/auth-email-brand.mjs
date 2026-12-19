// Dry run by default. Only update sender name, subjects and template bodies.
import { readFileSync } from "node:fs";
import { brand } from "../supabase/functions/_shared/email-brand.ts";

const config = readFileSync("supabase/config.toml", "utf8");
const changes = { smtp_sender_name: brand };
for (const key of ["confirmation", "magic_link", "invite", "recovery", "email_change", "reauthentication"]) {
  const section = config.split("[auth.email.template." + key + "]")[1]?.split("[")[0];
  const subject = section?.match(/^subject = "(.+)"$/m)?.[1];
  const path = section?.match(/^content_path = "(.+)"$/m)?.[1];
  if (!subject?.includes(brand) || !path) throw Error("Missing template settings for " + key);
  const html = readFileSync(path, "utf8");
  if (!html.includes(brand)) throw Error("Missing branding for " + key);
  changes["mailer_subjects_" + key] = subject;
  changes["mailer_templates_" + key + "_content"] = html;
}
if (process.argv.includes("--apply")) {
  const ref = readFileSync("supabase/.temp/project-ref", "utf8").trim();
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token || !/^[a-z0-9]{20}$/.test(ref)) throw Error("Requires linked project and SUPABASE_ACCESS_TOKEN");
  const result = await fetch("https://api.supabase.com/v1/projects/" + ref + "/config/auth", {
    method: "PATCH",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  if (!result.ok) throw Error("Auth update failed, HTTP " + result.status);
  console.log("Applied email branding for " + ref);
} else {
  console.log("Validated six Auth email templates. No remote changes.");
}
