import type { Guest } from "./types";

const HONORIFICS = new Set([
  "dadi",
  "dada",
  "nani",
  "nana",
  "chacha",
  "chachi",
  "mama",
  "mami",
  "bua",
  "fufaji",
  "mausi",
  "uncle",
  "aunt",
  "late",
]);

function inferFamilyBaseName(members: Guest[], familyId: string): string {
  if (members.length === 0) return familyId;
  const surnameCounts = new Map<string, number>();
  for (const m of members) {
    const parts = m.name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) continue;
    const candidate = parts[parts.length - 1];
    if (candidate && !candidate.match(/^\d+$/) && candidate.toLowerCase() !== "member") {
      surnameCounts.set(candidate, (surnameCounts.get(candidate) ?? 0) + 1);
    }
  }
  let topSurname = "";
  let topCount = 0;
  for (const [surname, count] of surnameCounts.entries()) {
    if (count > topCount) {
      topSurname = surname;
      topCount = count;
    }
  }
  if (topSurname) {
    return `${topSurname} Family`;
  }
  const firstWords = members[0].name
    .trim()
    .split(/\s+/)
    .filter((w) => w && !HONORIFICS.has(w.toLowerCase()));
  return `${firstWords[0] ?? members[0].name.split(" ")[0] ?? familyId} Family`;
}

export function buildFamilyNameMap(guests: Guest[]): Map<string, string> {
  const byFamily = new Map<string, Guest[]>();
  for (const g of guests) {
    const list = byFamily.get(g.familyId) ?? [];
    list.push(g);
    byFamily.set(g.familyId, list);
  }

  const baseNames = new Map<string, string>();
  const nameGroups = new Map<string, string[]>();
  for (const [fid, members] of byFamily.entries()) {
    const base = inferFamilyBaseName(members, fid);
    baseNames.set(fid, base);
    const list = nameGroups.get(base) ?? [];
    list.push(fid);
    nameGroups.set(base, list);
  }

  const result = new Map<string, string>();
  for (const [fid, base] of baseNames.entries()) {
    const siblings = nameGroups.get(base) ?? [fid];
    if (siblings.length <= 1) {
      result.set(fid, base);
    } else {
      const members = byFamily.get(fid) ?? [];
      const lead = members[0]?.name
        .trim()
        .split(/\s+/)
        .find((w) => !HONORIFICS.has(w.toLowerCase()));
      const idx = siblings.indexOf(fid) + 1;
      result.set(fid, lead ? `${base} (${lead})` : `${base} #${idx}`);
    }
  }
  return result;
}

export function formatPlainText(
  text: string,
  familyNameMap: Map<string, string>
): string {
  let out = text;
  out = out.replace(/seat-units/gi, "seats").replace(/\bunits\b/gi, "seats");
  out = out.replace(/\bFAM-[A-Za-z0-9_-]+\b/g, (match) => {
    return familyNameMap.get(match) ?? match;
  });
  return out;
}

const AVATAR_STYLES: Array<{ backgroundColor: string; color: string }> = [
  { backgroundColor: "var(--primary)", color: "var(--bg-card)" },
  { backgroundColor: "var(--zone-neutral)", color: "var(--text-ink)" },
  { backgroundColor: "var(--zone-draughty)", color: "var(--text-ink)" },
  { backgroundColor: "var(--map-panel)", color: "var(--bg-card)" },
  { backgroundColor: "var(--zone-warm)", color: "var(--text-ink)" },
  { backgroundColor: "var(--primary-tint)", color: "var(--text-ink)" },
];

export function getGuestInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getAvatarStyle(name: string): { backgroundColor: string; color: string } {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_STYLES[hash % AVATAR_STYLES.length];
}

export function getAvatarColor(seed: string): string {
  return getAvatarStyle(seed).backgroundColor;
}
