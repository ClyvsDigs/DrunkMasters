import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { validateSmtpConfig, verifySmtpConnection } from "./lib/email.js";

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`Server listening on http://localhost:${env.PORT}`);
  if (env.NODE_ENV !== "test") {
    const check = validateSmtpConfig();
    if (!check.valid) {
      console.error(`[email] SMTP configuration warning: ${check.reason}`);
    } else {
      verifySmtpConnection()
        .then(() => {
          console.log(
            `[email] SMTP ready (${env.SMTP_HOST}:${env.SMTP_PORT}, secure=${env.SMTP_SECURE})`,
          );
        })
        .catch(() => {
          // Detailed reason already logged by verifySmtpConnection.
        });
    }
  }
});
