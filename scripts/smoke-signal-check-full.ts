// Run the Full Signal Check audit against a public URL and write HTML + PDF locally.
// No Stripe charge and no email. Usage:
//   pnpm smoke:signal-check -- https://example.com --out tmp/signal-check-sample
import { runSmoke } from "../server/fullSignalCheck/smoke";

function arg(name: string) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] || "" : "";
}

const positional = process.argv.slice(2).filter((value, index, all) => {
  if (value.startsWith("--")) return false;
  const prev = all[index - 1];
  return prev !== "--out" && prev !== "--url" && prev !== "--name" && prev !== "--business" && prev !== "--industry" && prev !== "--question";
});

const website = arg("--url") || positional[0] || "";
const out = arg("--out") || "tmp/signal-check-smoke";

if (!website) {
  console.error("Usage: pnpm smoke:signal-check -- https://example.com --out tmp/signal-check-sample");
  process.exit(2);
}

const result = await runSmoke(website, out, {
  name: arg("--name") || "Sample",
  businessName: arg("--business") || "",
  industry: arg("--industry") || "",
  question: arg("--question") || "",
});

console.log(JSON.stringify({ ...result, website }, null, 2));
