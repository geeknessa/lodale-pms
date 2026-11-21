import { saveDemoStore } from "../../demoStore";
import { broadcastDemoSync, nowIso } from "../../demoStore/clock";
import { notifyInStore } from "../../notifications";
import {
  getSessionIdFromOptions,
  MockHttpError,
  nextId,
  parseRequestBody,
  requireAuth,
} from "../helpers";

export function getMockFeeSettings(store) {
  if (!store.platformSettings) store.platformSettings = {};
  if (!store.platformSettings.fees) {
    store.platformSettings.fees = {
      value: {
        version: 1,
        platform_fee_bps: 300,
        fee_line_types: ["rent"],
        paystack_fee_bearer: "account",
      },
      history: [],
    };
  }
  const val = store.platformSettings.fees.value || store.platformSettings.fees;
  return {
    version: Number(val.version || 1),
    platform_fee_bps: Number(val.platform_fee_bps ?? 300),
    fee_line_types: Array.isArray(val.fee_line_types) ? val.fee_line_types : ["rent"],
    paystack_fee_bearer: val.paystack_fee_bearer || "account",
  };
}

function renderMockFeeDisclosure(feeSettings) {
  const version = Number(feeSettings.version || 1);
  const feeBps = Number(feeSettings.platform_fee_bps ?? 300);
  const feePercent = Number((feeBps / 100).toFixed(feeBps % 100 === 0 ? 0 : 2));
  const feePercentLabel = `${feePercent}%`;
  const exampleRentNaira = 1000000;
  const exampleFeeNaira = Math.round((exampleRentNaira * feeBps) / 10000);
  const exampleNetNaira = exampleRentNaira - exampleFeeNaira;
  const statement1 = `Lodale deducts a ${feePercentLabel} platform fee from every rent payment collected through Lodale before payout to your bank account.`;
  const exampleText = `Example: on a rent payment of ₦${exampleRentNaira.toLocaleString("en-NG")}, the Lodale fee is ₦${exampleFeeNaira.toLocaleString("en-NG")} and you receive ₦${exampleNetNaira.toLocaleString("en-NG")}.`;
  const statement2 = `All rent and tenancy fees for tenancies on Lodale must be paid through Lodale. Please do not collect rent or tenancy fees outside the platform.`;
  const text = `${statement1} ${exampleText} ${statement2}`;
  return {
    version,
    feeBps,
    feePercent,
    feePercentLabel,
    lineTypes: feeSettings.fee_line_types,
    paystackFeeBearer: feeSettings.paystack_fee_bearer,
    exampleRentNaira,
    exampleFeeNaira,
    exampleNetNaira,
    statement1,
    exampleText,
    statement2,
    text,
    textHash: `sha256-v${version}-${feeBps}bps`,
  };
}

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
    const feeCfg = getMockFeeSettings(store);
    const sessionId = nextId("sess");
    const role = String(user.primary_role || user.role || "tenant").toLowerCase();
    const feeAckRequired = role === "landlord";
    const safeUser = {
      ...user,
      primary_role: role,
      feeAckRequired,
      feeSettingsVersion: feeCfg.version,
    };
    delete safeUser.password;
    return {
      user: safeUser,
      token: `demo-token::${user.id}::${sessionId}`,
      feeAckRequired,
      feeSettingsVersion: feeCfg.version,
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
    const feeCfg = getMockFeeSettings(store);
    const sessionId = nextId("sess");
    const role = String(newUser.primary_role || newUser.role || "tenant").toLowerCase();
    const feeAckRequired = role === "landlord";
    const safeUser = {
      ...newUser,
      primary_role: role,
      feeAckRequired,
      feeSettingsVersion: feeCfg.version,
    };
    delete safeUser.password;
    return {
      user: safeUser,
      token: `demo-token::${newUser.id}::${sessionId}`,
      feeAckRequired,
      feeSettingsVersion: feeCfg.version,
    };
  }

  if (method === "GET" && path === "/auth/me") {
    const user = requireAuth(options, store);
    const feeCfg = getMockFeeSettings(store);
    const sessionId = getSessionIdFromOptions(options);
    const role = String(user.primary_role || user.role || "tenant").toLowerCase();
    const acks = Array.isArray(store.landlordFeeAcknowledgements) ? store.landlordFeeAcknowledgements : [];
    const hasAck =
      role !== "landlord" ||
      acks.some(
        (a) =>
          String(a.user_id) === String(user.id) &&
          String(a.session_id) === String(sessionId) &&
          Number(a.fee_version) === Number(feeCfg.version)
      );
    const safeUser = {
      ...user,
      primary_role: role,
      feeAckRequired: !hasAck,
      feeSettingsVersion: feeCfg.version,
    };
    delete safeUser.password;
    return { user: safeUser, feeAckRequired: !hasAck, feeSettingsVersion: feeCfg.version };
  }

  if (method === "GET" && path === "/fees/disclosure") {
    const user = requireAuth(options, store);
    const feeCfg = getMockFeeSettings(store);
    const rendered = renderMockFeeDisclosure(feeCfg);
    const sessionId = getSessionIdFromOptions(options);
    const acks = Array.isArray(store.landlordFeeAcknowledgements) ? store.landlordFeeAcknowledgements : [];
    const existing = acks.find(
      (a) =>
        String(a.user_id) === String(user.id) &&
        String(a.session_id) === String(sessionId) &&
        Number(a.fee_version) === Number(rendered.version)
    );
    return {
      ...rendered,
      sessionId,
      acceptedForSession: Boolean(existing),
      acceptedAt: existing?.accepted_at || null,
    };
  }

  if (method === "POST" && path === "/fees/disclosure/accept") {
    const user = requireAuth(options, store);
    if (body.accepted !== true) {
      throw new MockHttpError(400, "You must tick the confirmation checkbox to accept the fee disclosure.", {
        code: "ACCEPTANCE_REQUIRED",
      });
    }
    const feeCfg = getMockFeeSettings(store);
    const rendered = renderMockFeeDisclosure(feeCfg);
    if (body.version !== undefined && Number(body.version) !== Number(rendered.version)) {
      throw new MockHttpError(
        409,
        "The platform fee settings have been updated. Please review and accept the latest disclosure.",
        { code: "FEE_VERSION_MISMATCH", currentVersion: rendered.version }
      );
    }
    const sessionId = getSessionIdFromOptions(options);
    if (!Array.isArray(store.landlordFeeAcknowledgements)) {
      store.landlordFeeAcknowledgements = [];
    }
    const ack = {
      id: nextId("fack"),
      user_id: user.id,
      session_id: sessionId,
      fee_version: rendered.version,
      fee_bps: rendered.feeBps,
      accepted_at: nowIso(),
      ip: "127.0.0.1",
      user_agent_hash: "mock-ua-hash",
      disclosure_text_hash: rendered.textHash,
    };
    store.landlordFeeAcknowledgements.unshift(ack);
    saveDemoStore(store);
    return {
      ok: true,
      feeAckRequired: false,
      acknowledgementId: ack.id,
      version: rendered.version,
      feeBps: rendered.feeBps,
      acceptedAt: ack.accepted_at,
      sessionId,
    };
  }

  if (method === "GET" && path === "/fees/acknowledgements") {
    const user = requireAuth(options, store);
    const acks = (store.landlordFeeAcknowledgements || []).filter(
      (a) => String(a.user_id) === String(user.id)
    );
    return { acknowledgements: acks };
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
