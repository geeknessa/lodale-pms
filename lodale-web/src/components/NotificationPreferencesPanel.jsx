import React, { useEffect, useState } from "react";
import { Bell, Lock, Send } from "lucide-react";
import { Card, CardContent, Button, Switch, Badge, errorMessage } from "./ui";
import {
  LOCKED_IN_APP_CATEGORIES,
  NOTIFICATION_CATEGORIES,
  getDefaultPreferences,
} from "../lib/notifications";
import { apiClient } from "../lib/apiClient";
import { isSoundEnabled, setSoundEnabled } from "../lib/notifications/sound";
import { safeGetItem } from "../utils/safeStorage";
import { triggerToast } from "../context/ToastContext";

function readUserId() {
  try {
    const raw = safeGetItem("session", "lodale_user") || safeGetItem("local", "lodale_user");
    return raw ? JSON.parse(raw)?.id : null;
  } catch {
    return null;
  }
}

const CHANNELS = [
  { key: "in_app", label: "In-App" },
  { key: "email", label: "Email" },
  { key: "sms", label: "SMS" },
  { key: "whatsapp", label: "WhatsApp" },
];

export default function NotificationPreferencesPanel() {
  const userId = readUserId() || "current";
  const [prefs, setPrefs] = useState(() => ({
    ...getDefaultPreferences(),
    soundEnabled: isSoundEnabled(userId),
  }));
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient("/notifications/preferences")
      .then((res) => {
        if (!active || !res) return;
        const base = getDefaultPreferences();
        setPrefs({
          ...base,
          ...res,
          matrix: { ...base.matrix, ...(res.matrix || {}) },
          soundEnabled: isSoundEnabled(userId) || Boolean(res.soundEnabled),
        });
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [userId]);

  const toggleCell = (cat, ch) => {
    if (ch === "in_app" && LOCKED_IN_APP_CATEGORIES.has(cat)) return;
    setPrefs((prev) => ({
      ...prev,
      matrix: {
        ...prev.matrix,
        [cat]: {
          ...(prev.matrix?.[cat] || {}),
          [ch]: !(prev.matrix?.[cat]?.[ch] ?? false),
        },
      },
    }));
    setSavedBanner(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiClient("/notifications/preferences", {
        method: "PUT",
        body: {
          matrix: prefs.matrix,
          quietHoursEnabled: Boolean(prefs.quietHoursEnabled),
          chatDigest: Boolean(prefs.chatDigest),
          soundEnabled: Boolean(prefs.soundEnabled),
        },
      });
      setSoundEnabled(userId, Boolean(prefs.soundEnabled));
      setSavedBanner(true);
      triggerToast("Notification preferences saved.", "success");
    } catch (err) {
      triggerToast(errorMessage(err, "Unable to save notification preferences."), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    try {
      await apiClient("/notifications", {
        method: "POST",
        body: {
          title: "Test Notification",
          message: "Your Lodale notification channel is working.",
          type: "system",
        },
      });
      triggerToast("Test notification sent.", "success");
    } catch (err) {
      triggerToast(errorMessage(err, "Unable to send test notification."), "error");
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <Card>
      <CardContent className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-[var(--lodale-primary)]" />
            <div>
              <h2 className="text-base font-semibold text-[var(--lodale-ink)]">Notification Preferences</h2>
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                Control how you receive alerts across In-App, Email, SMS, and WhatsApp.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {savedBanner && <Badge variant="verified">Saved</Badge>}
            <Button size="sm" variant="outline" loading={sendingTest} onClick={handleSendTest}>
              <Send className="w-3.5 h-3.5 mr-1.5" />
              Send me a test notification
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              Save Preferences
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-[14px] border border-[var(--lodale-border)] p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[var(--lodale-ink)]">Quiet Hours (21:00 – 07:00)</p>
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                Non-urgent SMS and WhatsApp alerts wait until morning.
              </p>
            </div>
            <Switch
              checked={Boolean(prefs.quietHoursEnabled)}
              onChange={(val) => {
                setPrefs((p) => ({ ...p, quietHoursEnabled: val }));
                setSavedBanner(false);
              }}
              aria-label="Quiet Hours"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[var(--lodale-ink)]">Chat Digest Batching</p>
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                Group chat emails/SMS to at most once every 15 minutes per thread.
              </p>
            </div>
            <Switch
              checked={Boolean(prefs.chatDigest)}
              onChange={(val) => {
                setPrefs((p) => ({ ...p, chatDigest: val }));
                setSavedBanner(false);
              }}
              aria-label="Chat Digest Batching"
            />
          </div>
          <div className="flex items-center justify-between gap-3 md:col-span-2 pt-3 border-t border-[var(--lodale-border)]">
            <div>
              <p className="text-sm font-medium text-[var(--lodale-ink)]">Play a sound for new notifications</p>
              <p className="text-xs text-[var(--lodale-ink-muted)]">
                Plays a soft tone when new alerts arrive (off by default, max once every 10 seconds).
              </p>
            </div>
            <Switch
              checked={Boolean(prefs.soundEnabled)}
              onChange={(val) => {
                setPrefs((p) => ({ ...p, soundEnabled: val }));
                setSoundEnabled(userId, val);
                setSavedBanner(false);
              }}
              aria-label="Play a sound for new notifications"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[var(--lodale-border)] text-left text-xs uppercase text-[var(--lodale-ink-muted)]">
                <th className="py-2.5 pr-4">Category</th>
                {CHANNELS.map((c) => (
                  <th key={c.key} className="py-2.5 px-3 text-center">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--lodale-border)]">
              {NOTIFICATION_CATEGORIES.map((cat) => {
                const locked = LOCKED_IN_APP_CATEGORIES.has(cat);
                const row = prefs.matrix?.[cat] || {};
                return (
                  <tr key={cat}>
                    <td className="py-2.5 pr-4 capitalize font-medium text-[var(--lodale-ink)]">
                      <div className="flex items-center gap-1.5">
                        <span>{cat}</span>
                        {locked && (
                          <span
                            title="In-app alerts for payments and security cannot be disabled"
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--lodale-ink-muted)]"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Required</span>
                          </span>
                        )}
                      </div>
                    </td>
                    {CHANNELS.map((c) => {
                      const isLockedCell = c.key === "in_app" && locked;
                      const checked = isLockedCell ? true : Boolean(row[c.key]);
                      return (
                        <td key={c.key} className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isLockedCell}
                            onChange={() => toggleCell(cat, c.key)}
                            aria-label={`${cat} ${c.label}`}
                            className="h-4 w-4 rounded accent-[var(--lodale-primary)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
