import { useState } from "react";
import { Compass } from "lucide-react";
import Modal from "./ui/Modal";
import Button from "./ui/Button";
import Stepper from "./ui/Stepper";
import { TOUR_STEPS_BY_ROLE } from "../config/tourSteps";

export default function DashboardTour({ isOpen, onClose, role = "landlord" }) {
  const steps = TOUR_STEPS_BY_ROLE[role] || TOUR_STEPS_BY_ROLE.landlord;
  const [stepIndex, setStepIndex] = useState(0);
  const current = steps[stepIndex] || steps[0];

  const handleClose = () => {
    setStepIndex(0);
    onClose?.();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Quick Dashboard Tour"
      description="Get familiar with your Lodale workspace"
      size="md"
      footer={
        <div className="flex w-full items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            disabled={stepIndex === 0}
          >
            Previous
          </Button>
          {stepIndex < steps.length - 1 ? (
            <Button size="sm" onClick={() => setStepIndex((i) => i + 1)}>
              Next
            </Button>
          ) : (
            <Button size="sm" onClick={handleClose}>
              Finish Tour
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        <Stepper steps={steps.map((s) => s.title)} currentStep={stepIndex} />
        <div className="rounded-[16px] bg-[var(--lodale-surface-muted)] p-4 flex items-start gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--lodale-primary)] text-white dark:text-[#07130D]">
            <Compass className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h4 className="font-display text-base font-bold text-[var(--lodale-ink)]">
              {current?.title}
            </h4>
            <p className="mt-1 text-sm text-[var(--lodale-ink-muted)]">
              {current?.description}
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}

