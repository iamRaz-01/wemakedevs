import React, { useState } from "react";
import { AlertCircle, UserPlus, X } from "lucide-react";
import { ApiHttpError } from "../api";
import type { Guest } from "../types";

interface AddLateGuestsPanelProps {
  open: boolean;
  onClose: () => void;
  existingGuestIds: Set<string>;
  onSubmitLateGuests: (guests: Guest[]) => Promise<void>;
}

export const AddLateGuestsPanel: React.FC<AddLateGuestsPanelProps> = ({
  open,
  onClose,
  existingGuestIds,
  onSubmitLateGuests,
}) => {
  const [name, setName] = useState("Bua Asha Verma");
  const [familyId, setFamilyId] = useState("Verma Late Family");
  const [age, setAge] = useState<number>(72);
  const [wheelchair, setWheelchair] = useState(false);
  const [coldSensitive, setColdSensitive] = useState(true);
  const [extraMembers, setExtraMembers] = useState<number>(2);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);

  if (!open) return null;

  const nextUniqueId = (seedIndex: number): string => {
    let idx = 401 + seedIndex;
    while (existingGuestIds.has(`G${idx}`) || existingGuestIds.has(`LATE-${idx}`)) {
      idx += 1;
    }
    return `LATE-${idx}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setErrorDetails([]);

    const trimmedName = name.trim();
    const trimmedFam = familyId.trim() || "FAM-LATE";
    if (!trimmedName) {
      setErrorMsg("Guest name is required.");
      return;
    }
    const safeExtra = Math.max(0, Math.floor(Number(extraMembers) || 0));
    if (1 + safeExtra > 25) {
      setErrorMsg("Late RSVP requests are capped at 25 guests total (1 primary + up to 24 extra).");
      return;
    }

    const safeAge = Math.max(1, Math.min(120, Math.floor(Number(age) || 35)));
    const role = safeAge >= 70 ? "grandparent" : safeAge >= 60 ? "elder" : safeAge < 15 ? "child" : "adult";
    const noDraught = coldSensitive || safeAge >= 65;

    const batch: Guest[] = [];
    const usedInBatch = new Set<string>();
    const allocId = (n: number): string => {
      let candidate = nextUniqueId(n);
      while (usedInBatch.has(candidate)) {
        n += 1;
        candidate = nextUniqueId(n);
      }
      usedInBatch.add(candidate);
      return candidate;
    };

    batch.push({
      guestId: allocId(0),
      name: trimmedName,
      familyId: trimmedFam,
      side: "groom",
      role,
      rsvpStatus: "late_add",
      wheelchair,
      noDraught,
      warmthPreference: noDraught ? 2 : 1,
      seatUnits: wheelchair ? 2 : 1,
      avoidGuestIds: [],
      pinnedTableId: null,
      tags: [
        "late-rsvp",
        ...(wheelchair ? ["wheelchair"] : []),
        ...(noDraught ? ["no-draught", "warm-priority"] : []),
      ],
    });

    for (let i = 1; i <= safeExtra; i += 1) {
      batch.push({
        guestId: allocId(i),
        name: `${trimmedName.split(" ")[0]} Family Member ${i}`,
        familyId: trimmedFam,
        side: "groom",
        role: "adult",
        rsvpStatus: "late_add",
        wheelchair: false,
        noDraught: false,
        warmthPreference: 1,
        seatUnits: 1,
        avoidGuestIds: [],
        pinnedTableId: null,
        tags: ["late-rsvp"],
      });
    }

    setSubmitting(true);
    try {
      await onSubmitLateGuests(batch);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiHttpError) {
        setErrorMsg(err.message);
        setErrorDetails(err.details);
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Late RSVP re-solve failed.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Add late guests form"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-[24px] p-lg shadow-md flex flex-col gap-md"
    >
      <div className="flex items-center justify-between gap-sm border-b border-light-outline-variant pb-sm">
        <div>
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Add Late Guests
          </h2>
          <p className="text-body-sm text-light-on-surface-variant">
            Trigger a minimal-move `/rsvp/late` re-solve for the active event (max 25 guests per
            batch).
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close late guests form"
          className="p-xs rounded-md text-light-on-surface-variant hover:bg-light-surface-container"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-md items-end">
        <label className="flex flex-col gap-xs lg:col-span-2">
          <span className="font-label text-label-sm text-light-on-surface-variant">Guest Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
          />
        </label>

        <label className="flex flex-col gap-xs">
          <span className="font-label text-label-sm text-light-on-surface-variant">Family Name</span>
          <input
            type="text"
            value={familyId}
            onChange={(e) => setFamilyId(e.target.value)}
            required
            className="px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
          />
        </label>

        <label className="flex flex-col gap-xs">
          <span className="font-label text-label-sm text-light-on-surface-variant">Age</span>
          <input
            type="number"
            min={1}
            max={120}
            value={age}
            onChange={(e) => setAge(Number(e.target.value))}
            className="px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
          />
        </label>

        <label className="flex flex-col gap-xs">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Extra Family Members
          </span>
          <input
            type="number"
            min={0}
            max={24}
            value={extraMembers}
            onChange={(e) => setExtraMembers(Number(e.target.value))}
            className="px-sm py-xs rounded-md bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
          />
        </label>

        <div className="flex flex-wrap items-center gap-md pb-1">
          <label className="inline-flex items-center gap-xs text-body-sm text-light-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={wheelchair}
              onChange={(e) => setWheelchair(e.target.checked)}
              className="rounded border-light-outline-variant text-light-primary"
            />
            <span>Wheelchair</span>
          </label>
          <label className="inline-flex items-center gap-xs text-body-sm text-light-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={coldSensitive}
              onChange={(e) => setColdSensitive(e.target.checked)}
              className="rounded border-light-outline-variant text-light-primary"
            />
            <span>Cold-sensitive</span>
          </label>
        </div>

        <div className="sm:col-span-2 lg:col-span-6 flex items-center justify-end gap-sm">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-xs px-lg py-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? "Re-Solving..." : "Add & Re-Solve"}</span>
          </button>
        </div>
      </form>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-light-outline-variant bg-light-error-container p-md text-light-on-error-container flex flex-col gap-xs"
        >
          <div className="flex items-start gap-sm">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-body-md font-medium">{errorMsg}</p>
          </div>
          {errorDetails.length > 0 && (
            <ul className="list-disc pl-6 text-body-sm space-y-1">
              {errorDetails.map((d, idx) => (
                <li key={idx}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
