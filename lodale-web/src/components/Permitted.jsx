import { useState } from "react";
import { Lock } from "lucide-react";
import { Badge, Button, Input, Modal } from "./ui";
import { usePermissions } from "../hooks/usePermissions";
import { triggerToast } from "../context/ToastContext";

export function Permitted({ perm, fallback = null, children }) {
  const { hasPerm } = usePermissions();
  return hasPerm(perm) ? children : fallback;
}

export function LockedAction({
  perm,
  target = "",
  label = "Action",
  variant = "secondary",
  size = "sm",
  onAction,
}) {
  const { hasPerm, getApprovalStatus, requestApproval } = usePermissions();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");

  if (hasPerm(perm)) {
    return (
      <Button size={size} variant={variant} onClick={onAction}>
        {label}
      </Button>
    );
  }

  const status = getApprovalStatus(perm);
  return (
    <>
      <div className="inline-flex items-center gap-1.5">
        <Button size={size} variant="outline" onClick={() => setOpen(true)}>
          <Lock className="h-3.5 w-3.5" />
          Request approval
        </Button>
        {status && (
          <Badge variant={status === "declined" ? "danger" : "pending"} className="capitalize">
            {status.replace("_", " ")}
          </Badge>
        )}
      </div>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={`Request Approval: ${label}`}
        description="Ask the landlord to approve this action once or grant permanent permission."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                requestApproval({ permKey: perm, target: target || label, note });
                setOpen(false);
                setNote("");
                triggerToast("Approval request sent to landlord.", "success");
              }}
            >
              Send Request
            </Button>
          </>
        }
      >
        <Input
          id={`apr-${perm}`}
          label="Note to Landlord"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Explain why you need to perform this action..."
        />
      </Modal>
    </>
  );
}

