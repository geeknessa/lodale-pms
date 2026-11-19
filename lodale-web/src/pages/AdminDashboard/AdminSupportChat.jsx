import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, MessageSquare, Send, UserCheck } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  errorMessage,
  FilterBar,
  Input,
  PageHeader,
  PreviewTag,
  Select,
  SkeletonCard,
  StatusChip,
  Tabs,
} from "../../components/ui";
import { supportService } from "../../services/supportService";
import { recordAuditLog } from "../../services/mock/adminStore";
import { triggerToast } from "../../context/ToastContext";

const SAVED_REPLIES = [
  "Thanks for reaching out. We are reviewing your ticket and will update you shortly.",
  "Your verification has been escalated to our compliance desk.",
  "Please upload a clear copy of your receipt or reference number so we can check.",
];

export default function AdminSupportChat() {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [threads, setThreads] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [paneTab, setPaneTab] = useState("messages"); // "messages" | "internal"

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");

  const [reply, setReply] = useState("");
  const [internalNotes, setInternalNotes] = useState({});
  const [noteDraft, setNoteDraft] = useState("");
  const [sending, setSending] = useState(false);

  const loadThreads = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await supportService.getAdminThreads();
      const list = Array.isArray(res) ? res : res?.threads || [];
      setThreads(
        list.map((t) => ({
          id: String(t.userId || t.user_id || t.id),
          name: t.userName || t.user_name || t.email || "User",
          role: String(t.userRole || t.role || "tenant").toLowerCase(),
          status: String(t.status || "open").toLowerCase(),
          priority: String(t.priority || "normal").toLowerCase(),
          assignee: t.assignee || "Unassigned",
          messages: Array.isArray(t.messages) ? t.messages : [],
        }))
      );
    } catch (e) {
      setErr(errorMessage(e, "Unable to load support threads."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((t) => {
      if (q && !`${t.name} ${t.role} ${t.assignee}`.toLowerCase().includes(q)) return false;
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (roleFilter !== "all" && t.role !== roleFilter) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      return true;
    });
  }, [threads, search, statusFilter, roleFilter, priorityFilter]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedId) || null,
    [threads, selectedId]
  );

  const handleSend = async (e) => {
    e.preventDefault();
    if (!activeThread || !reply.trim()) return;
    setSending(true);
    try {
      await supportService.adminReply(activeThread.id, reply.trim());
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, messages: [...t.messages, { id: `loc-${Date.now()}`, sender_role: "admin", message: reply.trim(), created_at: new Date().toISOString() }] }
            : t
        )
      );
      setReply("");
    } catch (eSend) {
      triggerToast(errorMessage(eSend, "Failed to send support reply."), "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Support Messages" description="Respond to user tickets, assign owners, and log private internal notes." />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search user or assignee..."
        activeCount={(search ? 1 : 0) + (statusFilter !== "all" ? 1 : 0) + (roleFilter !== "all" ? 1 : 0) + (priorityFilter !== "all" ? 1 : 0)}
        onClear={() => {
          setSearch("");
          setStatusFilter("all");
          setRoleFilter("all");
          setPriorityFilter("all");
        }}
      >
        <div className="w-full md:w-36">
          <Select
            id="sup-status"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: "all", label: "All Statuses" },
              { value: "open", label: "Open" },
              { value: "pending", label: "Pending" },
              { value: "resolved", label: "Resolved" },
            ]}
          />
        </div>
        <div className="w-full md:w-36">
          <Select
            id="sup-role"
            label="Sender Role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            options={[
              { value: "all", label: "All Roles" },
              { value: "tenant", label: "Tenant" },
              { value: "landlord", label: "Landlord" },
              { value: "manager", label: "Manager" },
            ]}
          />
        </div>
        <div className="w-full md:w-36">
          <Select
            id="sup-prio"
            label="Priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            options={[
              { value: "all", label: "All Priorities" },
              { value: "high", label: "High" },
              { value: "normal", label: "Normal" },
            ]}
          />
        </div>
      </FilterBar>

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadThreads}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4"><SkeletonCard /></div>
          <div className="md:col-span-8"><SkeletonCard /></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[520px]">
          <Card padding="p-0" className={`md:col-span-4 overflow-y-auto divide-y divide-[var(--lodale-border)] ${activeThread ? "hidden md:block" : "block"}`}>
            {filtered.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={MessageSquare} title="No tickets" text="Support conversations appear here." />
              </div>
            ) : (
              filtered.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left p-4 flex items-center justify-between gap-2 cursor-pointer ${
                    t.id === selectedId ? "bg-[var(--lodale-surface-muted)]" : "hover:bg-[var(--lodale-surface-muted)]/60"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{t.name}</p>
                    <p className="text-xs text-[var(--lodale-ink-muted)] capitalize">{t.role} · {t.assignee}</p>
                  </div>
                  <StatusChip status={t.status === "resolved" ? "verified" : "pending"} label={t.status} />
                </button>
              ))
            )}
          </Card>

          <Card padding="p-0" className={`md:col-span-8 flex flex-col overflow-hidden ${activeThread ? "flex" : "hidden md:flex"}`}>
            {!activeThread ? (
              <div className="flex-1 flex items-center justify-center p-6">
                <EmptyState icon={MessageSquare} title="Select a ticket" text="Choose a support thread from the left." />
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--lodale-border)] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" className="md:hidden" onClick={() => setSelectedId(null)}>
                      <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div>
                      <p className="text-sm font-bold">{activeThread.name}</p>
                      <Link to="/admin/users" className="text-xs text-[var(--lodale-primary)] hover:underline">
                        View user profile
                      </Link>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setThreads((p) => p.map((t) => (t.id === activeThread.id ? { ...t, assignee: "Me" } : t)));
                        recordAuditLog({ action: "Assign support ticket", target: activeThread.name });
                        triggerToast("Assigned to you.", "info");
                      }}
                    >
                      <UserCheck className="h-3.5 w-3.5" /> Assign
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setThreads((p) => p.map((t) => (t.id === activeThread.id ? { ...t, status: "resolved" } : t)));
                        recordAuditLog({ action: "Resolve support ticket", target: activeThread.name });
                        triggerToast("Ticket marked resolved.", "success");
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                    </Button>
                  </div>
                </div>

                <div className="px-4 pt-2 border-b border-[var(--lodale-border)]">
                  <Tabs
                    value={paneTab}
                    onChange={setPaneTab}
                    tabs={[
                      { id: "messages", label: "Conversation" },
                      { id: "internal", label: "Internal Notes (Admin only)" },
                    ]}
                  />
                </div>

                {paneTab === "messages" ? (
                  <>
                    <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--lodale-bg)]">
                      {activeThread.messages.map((m, idx) => {
                        const isAdmin = m.sender_role === "admin";
                        return (
                          <div key={m.id || idx} className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}>
                            <div
                              className={`max-w-[78%] rounded-[14px] px-3.5 py-2 text-sm ${
                                isAdmin
                                  ? "bg-[var(--lodale-primary)] text-white"
                                  : "bg-[var(--lodale-surface)] border border-[var(--lodale-border)]"
                              }`}
                            >
                              {m.message}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="border-t border-[var(--lodale-border)] p-3 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {SAVED_REPLIES.map((sr, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setReply(sr)}
                            className="rounded-full border border-[var(--lodale-border)] px-2.5 py-1 text-[11px] text-[var(--lodale-ink-muted)] hover:border-[var(--lodale-primary)] cursor-pointer"
                          >
                            Saved reply #{i + 1}
                          </button>
                        ))}
                      </div>
                      <form onSubmit={handleSend} className="flex gap-2">
                        <div className="flex-1">
                          <Input id="sup-reply" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply..." />
                        </div>
                        <Button type="submit" loading={sending} aria-label="Send reply">
                          <Send className="h-4 w-4" />
                        </Button>
                      </form>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <Badge variant="neutral">Hidden from users</Badge>
                      <PreviewTag />
                    </div>
                    {(internalNotes[activeThread.id] || []).map((n, i) => (
                      <div key={i} className="rounded-[12px] bg-[var(--lodale-surface-muted)] p-3 text-xs">
                        {n}
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <Input id="sup-note" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Add private admin note..." />
                      </div>
                      <Button
                        onClick={() => {
                          if (!noteDraft.trim()) return;
                          setInternalNotes((p) => ({
                            ...p,
                            [activeThread.id]: [...(p[activeThread.id] || []), noteDraft.trim()],
                          }));
                          setNoteDraft("");
                        }}
                      >
                        Save Note
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
