import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BellOff,
  CheckCheck,
  FileText,
  Flag,
  MessageSquare,
  Paperclip,
  Send,
  Volume2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  errorMessage,
  Input,
  PageHeader,
  SkeletonCard,
} from "../../../components/ui";
import { chatService } from "../../../services/chatService";
import { supportService } from "../../../services/supportService";
import { safeGetItem } from "../../../utils/safeStorage";
import { triggerToast } from "../../../context/ToastContext";

const GROUPS = [
  { key: "tenants", label: "Tenants" },
  { key: "applicants", label: "Applicants" },
  { key: "managers", label: "Managers" },
  { key: "support", label: "Support" },
];

function classifyGroup(conv) {
  if (conv.isSupport) return "support";
  const r = String(conv.role || conv.partner_role || conv.group || "").toLowerCase();
  if (r.includes("manager")) return "managers";
  if (r.includes("applicant")) return "applicants";
  return "tenants";
}

function formatTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function LandlordChat({ managerMode = false } = {}) {
  const myId = safeGetItem("session", "db_user_id") || safeGetItem("local", "db_user_id");

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [conversations, setConversations] = useState([]);
  const [supportMessages, setSupportMessages] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [mutedIds, setMutedIds] = useState({});
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const bottomRef = useRef(null);

  const loadConversations = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const [convs, supp] = await Promise.all([
        chatService.getConversations().catch(() => []),
        supportService.getUserMessages().catch(() => []),
      ]);
      const normalized = (Array.isArray(convs) ? convs : []).map((c) => ({
        id: String(c.partner_id || c.partnerId || c.id),
        name: c.partner_name || c.name || "Conversation",
        role: c.partner_role || c.role || "tenant",
        lastMessage: c.last_message || c.message || "",
        updatedAt: c.updated_at || c.created_at,
        unread: Number(c.unread_count || 0),
        contextLabel: c.unit_name || c.property_title || c.invoice_number || "",
        propertyId: c.property_id || null,
      }));
      const suppList = Array.isArray(supp) ? supp : supp?.messages || [];
      setSupportMessages(suppList);
      const supportThread = {
        id: "support",
        name: "Lodale Support",
        isSupport: true,
        lastMessage: suppList[suppList.length - 1]?.message || "Ask Lodale support anything",
        updatedAt: suppList[suppList.length - 1]?.created_at,
        unread: 0,
        contextLabel: "Support Desk",
      };
      setConversations([...normalized, supportThread]);
    } catch (e) {
      setErr(errorMessage(e, "Unable to load messages."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) || null,
    [conversations, selectedId]
  );

  useEffect(() => {
    if (!selectedId) return;
    if (selectedId === "support") {
      setMessages(
        supportMessages.map((m, i) => ({
          id: m.id || `supp-${i}`,
          senderId: m.sender_role === "admin" ? "admin" : myId,
          text: m.message,
          at: m.created_at,
          delivered: true,
        }))
      );
      return;
    }
    let active = true;
    setLoadingThread(true);
    chatService
      .getMessages(selectedId)
      .then((res) => {
        if (!active) return;
        setMessages(
          (Array.isArray(res) ? res : []).map((m, i) => ({
            id: m.id || `msg-${i}`,
            senderId: String(m.sender_id || m.senderId || ""),
            text: m.message || m.text || "",
            at: m.created_at,
            delivered: true,
            attachmentName: m.attachment_name || null,
            attachmentUrl: m.attachment_url || null,
          }))
        );
      })
      .finally(() => {
        if (active) setLoadingThread(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId, supportMessages, myId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = conversations.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.lastMessage.toLowerCase().includes(q)
    );
    return GROUPS.map((g) => ({
      ...g,
      items: filtered.filter((c) => classifyGroup(c) === g.key),
    }));
  }, [conversations, search]);

  const handleAttach = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await chatService.uploadAttachment(file);
      setPendingAttachment({
        ...uploaded,
        name: uploaded.fileName || file.name,
      });
    } catch (errUpload) {
      triggerToast(errorMessage(errUpload, "Could not upload attachment (PDF, PNG, JPEG, WEBP up to 10MB)."), "error");
    }
    e.target.value = "";
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!selectedConv) return;
    const text = draft.trim() || (pendingAttachment ? `Attachment: ${pendingAttachment.name}` : "");
    if (!text && !pendingAttachment) return;
    setSending(true);
    try {
      if (selectedConv.isSupport) {
        await supportService.sendMessage(text);
        setSupportMessages((prev) => [...prev, { id: `local-${Date.now()}`, message: text, created_at: new Date().toISOString() }]);
      } else {
        const sent = await chatService.sendMessage(selectedConv.id, text, selectedConv.propertyId, pendingAttachment);
        setMessages((prev) => [
          ...prev,
          {
            id: sent?.id || `local-${Date.now()}`,
            senderId: String(myId || "me"),
            text: sent?.message || text,
            at: sent?.created_at || new Date().toISOString(),
            delivered: true,
            attachmentName: sent?.attachment_name || pendingAttachment?.name || null,
            attachmentUrl: sent?.attachment_url || pendingAttachment?.signedUrl || null,
          },
        ]);
      }
      setDraft("");
      setPendingAttachment(null);
    } catch (errSend) {
      triggerToast(errorMessage(errSend, "Failed to send message."), "error");
    } finally {
      setSending(false);
    }
  };

  const handleReport = async () => {
    if (!selectedConv) return;
    try {
      if (!selectedConv.isSupport) {
        await chatService.reportConversation(selectedConv.id, reportReason || "Reported by landlord");
      }
      triggerToast("Conversation reported to Lodale safety team.", "info");
      setReportOpen(false);
      setReportReason("");
    } catch (errReport) {
      triggerToast(errorMessage(errReport, "Failed to report conversation."), "error");
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Chat" description="Direct conversations with your tenants, applicants, managers, and support." />

      {managerMode && (
        <Card className="bg-[var(--lodale-surface-muted)]" padding="p-3.5">
          <p className="text-xs text-[var(--lodale-ink)]">
            Conversations between you and a tenant are private. The landlord sees response times and your activity log, not message text.
          </p>
        </Card>
      )}

      {err && (
        <Card className="border-[var(--lodale-danger)]/40 bg-[var(--lodale-danger-soft)]" padding="p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--lodale-danger)]">{err}</p>
            <Button size="sm" variant="secondary" onClick={loadConversations}>Retry</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4"><SkeletonCard /></div>
          <div className="md:col-span-8"><SkeletonCard /></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[540px]">
          {/* Left Pane: Conversation List */}
          <Card
            padding="p-0"
            className={`md:col-span-4 flex flex-col overflow-hidden ${selectedConv ? "hidden md:flex" : "flex"}`}
          >
            <div className="p-3 border-b border-[var(--lodale-border)]">
              <Input
                id="chat-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations..."
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[var(--lodale-border)]">
              {grouped.map((group) => (
                <div key={group.key} className="py-2">
                  <p className="px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--lodale-ink-muted)]">
                    {group.label}
                  </p>
                  {group.items.length === 0 ? (
                    <p className="px-4 py-2 text-xs text-[var(--lodale-ink-muted)]">No {group.label.toLowerCase()} yet</p>
                  ) : (
                    group.items.map((c) => {
                      const active = c.id === selectedId;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedId(c.id)}
                          className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${active ? "bg-[var(--lodale-surface-muted)]" : "hover:bg-[var(--lodale-surface-muted)]/60"
                            }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-[var(--lodale-ink)] truncate">{c.name}</p>
                              {mutedIds[c.id] && <BellOff className="h-3 w-3 text-[var(--lodale-ink-muted)] shrink-0" />}
                            </div>
                            <p className="text-xs text-[var(--lodale-ink-muted)] truncate">{c.lastMessage}</p>
                          </div>
                          {c.unread > 0 && (
                            <Badge variant="info" className="tabular-nums">{c.unread}</Badge>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              ))}
            </div>
          </Card>

          {/* Right Pane: Thread */}
          <Card
            padding="p-0"
            className={`md:col-span-8 flex flex-col overflow-hidden ${selectedConv ? "flex" : "hidden md:flex"}`}
          >
            {!selectedConv ? (
              <div className="flex-1 flex items-center justify-center p-6">
                <EmptyState
                  icon={MessageSquare}
                  title="Select a conversation"
                  text="Choose a tenant, applicant, manager, or support thread from the left."
                />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 border-b border-[var(--lodale-border)] px-4 py-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="md:hidden"
                      onClick={() => setSelectedId(null)}
                      aria-label="Back to conversations"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--lodale-ink)] truncate">{selectedConv.name}</p>
                      {selectedConv.contextLabel && (
                        <Badge variant="neutral" className="mt-0.5">{selectedConv.contextLabel}</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setMutedIds((m) => ({ ...m, [selectedConv.id]: !m[selectedConv.id] }));
                        triggerToast(mutedIds[selectedConv.id] ? "Thread unmuted." : "Thread muted.", "info");
                      }}
                      aria-label="Mute thread"
                    >
                      {mutedIds[selectedConv.id] ? <Volume2 className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setReportOpen(true)} aria-label="Report conversation">
                      <Flag className="h-4 w-4 text-[var(--lodale-danger)]" />
                    </Button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--lodale-bg)]">
                  {loadingThread ? (
                    <SkeletonCard />
                  ) : messages.length === 0 ? (
                    <p className="text-center text-xs text-[var(--lodale-ink-muted)] py-8">
                      No messages yet. Say hello to start the conversation.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const mine = String(m.senderId) === String(myId || "me");
                      return (
                        <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[78%] rounded-[16px] px-3.5 py-2.5 text-sm ${mine
                              ? "bg-[var(--lodale-primary)] text-white"
                              : "bg-[var(--lodale-surface)] border border-[var(--lodale-border)] text-[var(--lodale-ink)]"
                              }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{m.text}</p>
                            {m.attachmentUrl && (
                              <a
                                href={m.attachmentUrl}
                                target="_blank"
                                rel="noreferrer"
                                className={`mt-1.5 inline-flex items-center gap-1 text-xs underline ${mine ? "text-white" : "text-[var(--lodale-primary)]"}`}
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>{m.attachmentName || "Download attachment"}</span>
                              </a>
                            )}
                            <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? "text-white/75" : "text-[var(--lodale-ink-muted)]"}`}>
                              <span>{formatTime(m.at)}</span>
                              {mine && <CheckCheck className="h-3 w-3" />}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                <form onSubmit={handleSend} className="border-t border-[var(--lodale-border)] p-3 space-y-2 bg-[var(--lodale-surface)]">
                  {pendingAttachment && (
                    <div className="flex items-center justify-between rounded-[10px] bg-[var(--lodale-surface-muted)] px-3 py-1.5 text-xs">
                      <span className="flex items-center gap-1.5 truncate">
                        <FileText className="h-3.5 w-3.5 text-[var(--lodale-primary)]" />
                        {pendingAttachment.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setPendingAttachment(null)} className="text-[var(--lodale-danger)] cursor-pointer">
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <label
                      className="rounded-[10px] border border-[var(--lodale-border)] p-2.5 text-[var(--lodale-ink-muted)] hover:bg-[var(--lodale-surface-muted)] cursor-pointer"
                      title="Attach image or PDF"
                    >
                      <Paperclip className="h-4 w-4" />
                      <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleAttach} />
                    </label>
                    <div className="flex-1">
                      <Input
                        id="chat-input"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder="Type a message..."
                      />
                    </div>
                    <Button type="submit" loading={sending} aria-label="Send message">
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </form>
              </>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        onConfirm={handleReport}
        title="Report Conversation"
        message={`Report ${selectedConv?.name} to Lodale Trust & Safety?`}
        confirmLabel="Submit Report"
      >
        <div className="mt-3">
          <Input id="report-reason" label="Reason" value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="Describe the issue" />
        </div>
      </ConfirmDialog>
    </div>
  );
}
