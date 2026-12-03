import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { createOwnerAccount } from "../services/auth.service.js";
import { env } from "../config/env.js";

async function main() {
  if (env.OWNER_SETUP_TOKEN) {
    console.log("OWNER_SETUP_TOKEN is set; prefer the /api/auth/setup-owner endpoint or remove it for CLI setup.");
  }
  const rl = readline.createInterface({ input, output });
  try {
    const email = (await rl.question("Owner email: ")).trim();
    const displayName = (await rl.question("Display name: ")).trim();
    const password = (await rl.question("Password: ")).trim();
    if (!email || !displayName || !password) {
      throw new Error("All fields are required");
    }
    const user = await createOwnerAccount({ email, password, displayName });
    console.log("Owner account created:", { id: user.id, email: user.email });
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error("Setup failed:", err.message || err);
  process.exit(1);
});
