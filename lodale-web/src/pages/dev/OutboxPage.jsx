import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Mail, MessageSquare, ArrowLeft, RefreshCw } from "lucide-react";
import {
  PageHeader,
  Card,
  CardContent,
  Button,
  Badge,
  Tabs,
  Input,
  EmptyState,
  formatDate,
} from "../../components/ui";
import { getOutboxMessages } from "../../lib/notifications";
import { nowIso } from "../../lib/demoStore/clock";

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
      return [m.recipient_name, m.recipient_contact, m.subject, m.body, m.event_key]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [messages, channel, query]);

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
          <div className="flex items-center gap-3">
            <span className="text-xs text-[var(--lodale-ink-muted)]">
              Demo clock: {formatDate(clockLabel)}
            </span>
            <Button variant="outline" size="sm" onClick={reload}>
              <RefreshCw className="w-4 h-4 mr-1.5" />
              Refresh
            </Button>
          </div>
        </div>

        <PageHeader
          title="Simulated Outbox"
          subtitle="Email and SMS notifications dispatched by Lodale in demo mode, respecting user notification preferences."
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={channel}
            onChange={setChannel}
            tabs={[
              { id: "all", label: `All (${messages.length})` },
              { id: "email", label: `Email (${messages.filter((m) => m.channel === "email").length})` },
              { id: "sms", label: `SMS (${messages.filter((m) => m.channel === "sms").length})` },
            ]}
          />
          <div className="w-64">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search recipient or subject..."
              aria-label="Search outbox"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Mail}
            title="No outbox messages"
            description="Triggered email and SMS notifications will appear here."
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
                      <span className="text-sm font-semibold text-[var(--lodale-ink)]">
                        {m.subject}
                      </span>
                    </div>
                    <span className="text-xs text-[var(--lodale-ink-muted)]">
                      {formatDate(m.created_at)}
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

