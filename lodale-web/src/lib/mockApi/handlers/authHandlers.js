import { saveDemoStore } from "../../demoStore";
import { broadcastDemoSync, nowIso } from "../../demoStore/clock";
import { notifyInStore } from "../../notifications";
import { MockHttpError, nextId, parseRequestBody, requireAuth } from "../helpers";

const MOCK_NIN_MAP = {
  "12345678901": "Deji Adeyemi",
  "23456789012": "Ngozi Eze",
  "34567890123": "Chinedu Okeke",
  "45678901234": "Babajide Adeyemi",
  "56789012345": "Amina Bello",
  "67890123456": "Tunde Alabi",
  "78901234567": "Chinedu Okafor",
  "89012345678": "Ibrahim Danjuma",
};

export function handleAuthRoute(method, path, options, store) {
  const body = parseRequestBody(options);

  if (method === "POST" && path === "/auth/login") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email || !password) {
      throw new MockHttpError(400, "Please enter your email address and password.");
    }
    const user = store.users.find((u) => String(u.email || "").toLowerCase() === email);
    const expectedPass = user?.password || "Demo@1234";
    if (!user || password !== expectedPass) {
      throw new MockHttpError(401, "Invalid email or password. Please check your credentials and try again.");
    }
    if (user.status === "suspended") {
      throw new MockHttpError(403, "Your account is currently suspended. Contact support for assistance.");
    }
    const safeUser = { ...user, primary_role: user.primary_role || user.role };
    delete safeUser.password;
    return {
      user: safeUser,
      token: `demo-token::${user.id}`,
      isInvited: Boolean(user.isInvited),
    };
  }

  if (method === "POST" && path === "/auth/register") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!email) {
      throw new MockHttpError(400, "Email address is required.");
    }
    if (store.users.some((u) => String(u.email || "").toLowerCase() === email)) {
      throw new MockHttpError(400, "An account with this email already exists.");
    }
    const firstName = body.first_name || body.firstName || "New";
    const lastName = body.last_name || body.lastName || "User";
    const newUser = {
      id: nextId("usr"),
      email,
      password: body.password || "Demo@1234",
      role: body.role || "tenant",
      first_name: firstName,
      last_name: lastName,
      full_name: `${firstName} ${lastName}`.trim(),
      phone: body.phone || "",
      city: body.city || "Abuja",
      state: body.state || "FCT",
      nin: body.nin || "",
      nin_verified: Boolean(body.nin_verified),
      id_verification_status: body.nin_verified ? "verified" : "pending",
      verification_status: body.nin_verified ? "verified" : "pending",
      status: "active",
      avatar_url: "",
      created_at: nowIso(),
    };
    store.users.unshift(newUser);
    const res = notifyInStore(
      store,
      "welcome",
      { userName: newUser.full_name },
      { recipientIds: [newUser.id], includeManagers: false }
    );
    saveDemoStore(res.store);
    broadcastDemoSync("notification");
    const safeUser = { ...newUser, primary_role: newUser.primary_role || newUser.role };
    delete safeUser.password;
    return {
      user: safeUser,
      token: `demo-token::${newUser.id}`,
    };
  }

  if (method === "GET" && path === "/auth/me") {
    const user = requireAuth(options, store);
    const safeUser = { ...user, primary_role: user.primary_role || user.role };
    delete safeUser.password;
    return { user: safeUser };
  }

  if (method === "POST" && (path === "/identity/nin-lookup" || path === "/auth/nin-lookup")) {
    const clean = String(body.nin || "").replace(/\D/g, "");
    const fullName = MOCK_NIN_MAP[clean];
    if (!fullName) {
      throw new MockHttpError(404, "We could not find a record for that NIN.");
    }
    return { fullName };
  }

  if (method === "POST" && path === "/auth/forgot-password") {
    return { ok: true, message: "If an account exists for that email, a reset link has been sent." };
  }

  if (method === "POST" && path === "/auth/reset-password") {
    return { ok: true, message: "Your password has been updated. You can now sign in." };
  }

  if (method === "POST" && path === "/auth/send-otp") {
    return { ok: true, message: "Verification code sent." };
  }

  if (method === "POST" && path === "/auth/verify-otp") {
    return { ok: true, verified: true };
  }

  return null;
}
