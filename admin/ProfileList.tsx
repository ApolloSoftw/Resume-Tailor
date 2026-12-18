"use client";

import Link from "next/link";
import { useState } from "react";

export type ProfileItem = {
  id: string;
  name: string;
  email: string;
  phone: string;
  zipcode: string;
  enabled: boolean;
  addedAt: string;
  techSkills: TechSkillOption[];
};

export type TechSkillOption = {
  id: string;
  name: string;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function ProfileList({
  profiles,
  skills,
}: {
  profiles: ProfileItem[];
  skills: TechSkillOption[];
}) {
  const [items, setItems] = useState(profiles);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [picker, setPicker] = useState<ProfileItem | null>(null);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [pickerError, setPickerError] = useState("");
  const [savingSkill, setSavingSkill] = useState(false);

  async function remove(profile: ProfileItem) {
    setPendingId(profile.id);
    try {
      const response = await fetch(`/api/admin/profiles/${profile.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deleted: true }),
      });
      if (response.ok) {
        setItems((current) => current.filter((item) => item.id !== profile.id));
      }
    } finally {
      setPendingId(null);
    }
  }

  async function toggle(profile: ProfileItem) {
    const next = !profile.enabled;
    setPendingId(profile.id);
    setItems((current) =>
      current.map((item) => (item.id === profile.id ? { ...item, enabled: next } : item)),
    );

    try {
      const response = await fetch(`/api/admin/profiles/${profile.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      if (!response.ok) {
        setItems((current) =>
          current.map((item) =>
            item.id === profile.id ? { ...item, enabled: profile.enabled } : item,
          ),
        );
      }
    } catch {
      setItems((current) =>
        current.map((item) =>
          item.id === profile.id ? { ...item, enabled: profile.enabled } : item,
        ),
      );
    } finally {
      setPendingId(null);
    }
  }

  function openPicker(profile: ProfileItem) {
    setPicker(profile);
    setSelectedSkillIds(profile.techSkills.map((skill) => skill.id));
    setPickerError("");
  }

  function toggleSkill(skillId: string) {
    setSelectedSkillIds((current) =>
      current.includes(skillId) ? current.filter((id) => id !== skillId) : [...current, skillId],
    );
  }

  async function saveSkill() {
    if (!picker) return;
    setSavingSkill(true);
    setPickerError("");
    try {
      const response = await fetch(`/api/admin/profiles/${picker.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ techSkillIds: selectedSkillIds }),
      });
      const data = (await response.json()) as {
        error?: string;
        techSkills?: TechSkillOption[];
      };
      if (!response.ok || !data.techSkills) {
        setPickerError(data.error || "Could not save these tech stacks.");
        return;
      }
      setItems((current) =>
        current.map((item) => (item.id === picker.id ? { ...item, techSkills: data.techSkills ?? [] } : item)),
      );
      setPicker(null);
    } catch {
      setPickerError("Network error. Please try again.");
    } finally {
      setSavingSkill(false);
    }
  }

  return (
    <>
    <ul className="mt-8 space-y-4">
      {items.map((profile) => (
        <li
          key={profile.id}
          className="grid items-center gap-x-6 gap-y-4 rounded-2xl border border-[#e6dfd4] bg-white px-5 py-4 shadow-sm lg:grid-cols-[minmax(0,1fr)_16rem_auto]"
        >
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#f0b27a] bg-[#f8dcc4] text-sm font-bold text-[#d35400]">
              {initials(profile.name)}
            </span>
            <div className="min-w-0">
              <p className="text-lg font-semibold">{profile.name}</p>
              <p className="mt-1 flex items-center gap-2 text-sm text-[#6d7b8a]">
                <MailIcon />
                <span className="truncate">{profile.email}</span>
              </p>
              <p className="mt-1 flex items-center gap-2 text-sm text-[#6d7b8a]">
                <PhoneIcon />
                {profile.phone}
              </p>
              <p className="mt-1 text-sm text-[#6d7b8a]">
                Zipcode {profile.zipcode || "—"}
              </p>
            </div>
          </div>

          <div className="w-full text-sm">
            <p className="text-[#6d7b8a]">Added {profile.addedAt}</p>
            <p className="mt-1 font-medium leading-5 break-words">
              {profile.techSkills.length > 0
                ? profile.techSkills.map((skill) => skill.name).join(", ")
                : "No tech stack"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
            <button
              className="mr-2 inline-flex items-center gap-2 text-sm font-medium disabled:opacity-60"
              type="button"
              role="switch"
              aria-checked={profile.enabled}
              disabled={pendingId === profile.id}
              onClick={() => toggle(profile)}
            >
              <span
                className={`relative h-6 w-11 rounded-full ${
                  profile.enabled ? "bg-[#e87722]" : "bg-[#e3dcd2]"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                    profile.enabled ? "left-5" : "left-0.5"
                  }`}
                />
              </span>
              <span className="w-16 text-left">{profile.enabled ? "Enabled" : "Disabled"}</span>
            </button>
            <Link
              href={`/admin/profiles/${profile.id}/edit`}
              className="inline-flex items-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium"
            >
              <PencilIcon />
              Edit
            </Link>
            <button
              className="inline-flex items-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium"
              type="button"
              onClick={() => openPicker(profile)}
            >
              <SlidersIcon />
              Tech stack
            </button>
            <Link
              href={`/admin/profiles/${profile.id}/bid`}
              className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white"
            >
              Bid
            </Link>
            <button
              className="rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60"
              type="button"
              disabled={pendingId === profile.id}
              onClick={() => remove(profile)}
            >
              Delete
            </button>
          </div>
        </li>
      ))}
    </ul>
    {picker ? (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
        onClick={() => setPicker(null)}
      >
        <div
          className="w-full max-w-md rounded-2xl bg-white p-6 shadow-lg"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tech-stack-title"
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id="tech-stack-title" className="text-xl font-semibold">
            Tech stack
          </h2>
          <p className="mt-1 text-sm text-[#6d7b8a]">{picker.name}</p>
          <div className="mt-5 space-y-2">
            {skills.length === 0 ? (
              <p className="text-sm text-[#6d7b8a]">No tech stacks yet.</p>
            ) : (
              skills.map((skill) => {
                const checked = selectedSkillIds.includes(skill.id);
                return (
                  <label
                    key={skill.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm ${
                      checked ? "border-[#e87722]" : "border-[#e3dcd2]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSkill(skill.id)}
                    />
                    {skill.name}
                  </label>
                );
              })
            )}
          </div>
          {pickerError ? <p className="mt-3 text-sm text-red-700">{pickerError}</p> : null}
          <div className="mt-6 flex justify-end gap-2">
            <button
              className="rounded-lg border border-[#e3dcd2] bg-white px-4 py-2 text-sm font-medium"
              type="button"
              onClick={() => setPicker(null)}
            >
              Cancel
            </button>
            <button
              className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              type="button"
              disabled={savingSkill}
              onClick={() => void saveSkill()}
            >
              {savingSkill ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </div>
    ) : null}
    </>
  );
}

function MailIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M8 3h3l1 5-2 1a12 12 0 0 0 5 5l1-2 5 1v3a2 2 0 0 1-2 2A16 16 0 0 1 6 5a2 2 0 0 1 2-2Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 20h4l10-10-4-4L4 16v4Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="m12 6 4 4" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function SlidersIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7h16M4 17h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="7" r="2" fill="white" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="16" cy="17" r="2" fill="white" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
