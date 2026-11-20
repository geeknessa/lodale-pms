import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, MessageSquare, ArrowLeft, RefreshCw, Trash2 } from "lucide-react";
import {
  PageHeader,
  Card,
  CardContent,
  Button,
  Badge,
  Tabs,
  Input,
  EmptyState,
} from "../../components/ui";
import { clearOutboxMessages, getOutboxMessages } from "../../lib/notifications";
import { now, nowIso } from "../../lib/demoStore/clock";
import { formatRelativeTime } from "../../lib/notifications/renderer";

export default function OutboxPage() {
  const [messages, setMessages] = useState(() => getOutboxMessages());
  const [channel, setChannel] = useState("all");
  const [query, setQuery] = useState("");
  const [clockLabel, setClockLabel] = useState(() => nowIso());

  const reload = () => {
    setMessages(getOutboxMessages());
    setClockLabel(nowIso());
  };

  useEffect(() => {
    let ch = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        ch = new BroadcastChannel("lodale_demo_sync");
        ch.onmessage = reload;
      } catch {
        // ignore
      }
    }
    const onStorage = () => reload();
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      if (ch) ch.close();
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (messages || []).filter((m) => {
      if (channel !== "all" && m.channel !== channel) return false;
      if (!q) return true;
      return [m.recipient_name, m.recipient_contact, m.subject, m.body, m.event_key, m.status]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [messages, channel, query]);

  const currentMs = now();

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <Link
            to="/dashboard/landlord/home"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--lodale-primary)] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to dashboard
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-xs text-[var(--lodale-ink-muted)]">
              Demo clock: {formatRelativeTime(clockLabel, currentMs)}
            </span>
            <Button variant="outline" size="sm" onClick={reload}>
              <RefreshCw className="w-4 h-4 mr-1.5" />
              Refresh
            </Button>
            {messages.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  clearOutboxMessages();
                  reload();
                }}
              >
                <Trash2 className="w-4 h-4 mr-1.5" />
                Clear
              </Button>
            )}
          </div>
        </div>

        <PageHeader
          title="Simulated Outbox"
          subtitle="Email, SMS, and WhatsApp notifications dispatched in demo mode, respecting user preferences and quiet hours."
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={channel}
            onChange={setChannel}
            tabs={[
              { id: "all", label: `All (${messages.length})` },
              { id: "email", label: `Email (${messages.filter((m) => m.channel === "email").length})` },
              { id: "sms", label: `SMS (${messages.filter((m) => m.channel === "sms").length})` },
              { id: "whatsapp", label: `WhatsApp (${messages.filter((m) => m.channel === "whatsapp").length})` },
            ]}
          />
          <div className="w-64">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by recipient or status..."
              aria-label="Search outbox"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Mail}
            title="No outbox messages"
            text="Triggered email, SMS, and WhatsApp notifications will appear here."
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((m) => (
              <Card key={m.id}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      {m.channel === "email" ? (
                        <Mail className="w-4 h-4 text-[var(--lodale-primary)]" />
                      ) : (
                        <MessageSquare className="w-4 h-4 text-[var(--lodale-accent)]" />
                      )}
                      <Badge variant={m.channel === "email" ? "primary" : "neutral"}>
                        {String(m.channel || "email").toUpperCase()}
                      </Badge>
                      <Badge variant={m.status === "sent" ? "verified" : "neutral"}>
                        {m.status || "sent"}
                      </Badge>
                      <span className="text-sm font-semibold text-[var(--lodale-ink)]">
                        {m.subject}
                      </span>
                    </div>
                    <span className="text-xs text-[var(--lodale-ink-muted)]">
                      {formatRelativeTime(m.created_at || m.sentAt, currentMs)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--lodale-ink-muted)]">
                    To: <span className="font-medium text-[var(--lodale-ink)]">{m.recipient_name}</span> ({m.recipient_contact}) · Event: <code>{m.event_key}</code>
                  </p>
                  <p className="text-sm text-[var(--lodale-ink)]">{m.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
