import crypto from "node:crypto";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve("backend/.env") });

const reference = process.argv[2] || `LDL-PSK-TEST-${Date.now()}`;
const amountKobo = Number(process.argv[3] || 35000000);
const url = process.env.WEBHOOK_TEST_URL || `http://localhost:${process.env.PORT || 5000}/api/webhooks/paystack`;
const secret = process.env.PAYSTACK_SECRET_KEY || "dev-paystack-secret";

const payload = JSON.stringify({
  event: "charge.success",
  data: {
    id: Math.floor(Math.random() * 1e9),
    reference,
    amount: amountKobo,
    currency: "NGN",
    channel: "card",
    status: "success",
  },
});

const signature = crypto.createHmac("sha512", secret).update(payload).digest("hex");
const res = await fetch(url, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-paystack-signature": signature,
  },
  body: payload,
});

console.log("POST", url, "->", res.status);
if (!res.ok) process.exit(1);

