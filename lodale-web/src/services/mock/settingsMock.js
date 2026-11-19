const SETTINGS_KEY = "lodale_landlord_settings_v1";

function readAll() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAll(next) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
}

export async function getLandlordSettingsExtras() {
  return readAll();
}

export async function saveLandlordSettingsSection(section, data) {
  const prev = readAll();
  const next = { ...prev, [section]: data, updatedAt: new Date().toISOString() };
  writeAll(next);
  return { ok: true, section, data };
}

export async function requestNameCorrection({ currentName, requestedName, reason }) {
  return {
    ok: true,
    currentName,
    requestedName,
    reason,
    submittedAt: new Date().toISOString(),
  };
}
