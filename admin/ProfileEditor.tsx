"use client";

import {
  emptyEducation,
  emptyJob,
  type EducationItem,
  type ProfileDetails,
  type WorkHistoryItem,
} from "@/lib/profile-fields";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

const rowButton =
  "inline-flex items-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium";

export function ProfileEditor({ profile }: { profile: ProfileDetails }) {
  const router = useRouter();
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [password, setPassword] = useState(profile.password);
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState(profile.phone);
  const [age, setAge] = useState(profile.age?.toString() ?? "");
  const [address, setAddress] = useState(profile.address);
  const [city, setCity] = useState(profile.city);
  const [state, setState] = useState(profile.state);
  const [zipcode, setZipcode] = useState(profile.zipcode);
  const [linkedinUrl, setLinkedinUrl] = useState(profile.linkedinUrl);
  const [workHistory, setWorkHistory] = useState<WorkHistoryItem[]>(profile.workHistory);
  const [education, setEducation] = useState<EducationItem[]>(profile.education);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function updateJob(index: number, patch: Partial<WorkHistoryItem>) {
    setWorkHistory((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
  }

  function updateEducation(index: number, patch: Partial<EducationItem>) {
    setEducation((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    );
  }

  const creating = profile.id === "";

  async function onSave() {
    setError("");
    setSaving(true);
    try {
      const response = await fetch(creating ? "/api/admin/profiles" : `/api/admin/profiles/${profile.id}`, {
        method: creating ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          phone,
          age: age.trim() === "" ? null : Number(age),
          address,
          city,
          state,
          zipcode,
          linkedinUrl,
          workHistory,
          education,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not save this profile.");
        return;
      }
      router.push("/admin/profiles");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <Link href="/admin/profiles" className="inline-flex items-center gap-3">
        <span aria-hidden="true" className="text-2xl">
          ←
        </span>
        <h1 className="font-serif text-4xl tracking-tight">{creating ? "Add profile" : "Edit profile"}</h1>
      </Link>

      <div className="mt-8 rounded-2xl border border-[#e6dfd4] bg-white p-6">
        <SectionTitle icon={<PersonIcon />} title="Personal information" />
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <Field label="Full name" value={name} onChange={setName} />
          <Field label="Email" value={email} onChange={setEmail} type="email" />
          <label className="block text-sm font-semibold">
            Password
            <span className="relative mt-2 block">
              <input
                className="w-full rounded-lg border border-[#e3dcd2] px-3 py-2.5 pr-10 font-normal outline-none focus:border-[#e87722]"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
              />
              <button
                className="absolute inset-y-0 right-2 text-[#6d7b8a]"
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((current) => !current)}
              >
                <EyeIcon />
              </button>
            </span>
          </label>
          <div className="md:col-span-2">
            <Field label="Phone" value={phone} onChange={setPhone} />
          </div>
          <Field label="Age" value={age} onChange={setAge} type="number" />
          <div className="md:col-span-3">
            <Field label="Address" value={address} onChange={setAddress} />
          </div>
          <Field label="City" value={city} onChange={setCity} />
          <Field label="State" value={state} onChange={setState} />
          <Field label="Zipcode" value={zipcode} onChange={setZipcode} />
          <div className="md:col-span-3">
            <Field label="LinkedIn URL" value={linkedinUrl} onChange={setLinkedinUrl} type="url" />
          </div>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-[#e6dfd4] bg-white p-6">
        <div className="flex items-center justify-between gap-3">
          <SectionTitle icon={<BriefcaseIcon />} title="Work history" />
          <button
            className={rowButton}
            type="button"
            onClick={() => setWorkHistory((current) => [...current, emptyJob()])}
          >
            + Add
          </button>
        </div>
        <div className="mt-5 space-y-6">
          {workHistory.map((job, index) => (
            <div key={index} className="grid gap-4 border-t border-[#f3eee7] pt-5 md:grid-cols-3">
              <Field label="Role" value={job.role} onChange={(value) => updateJob(index, { role: value })} />
              <Field
                label="Company"
                value={job.company}
                onChange={(value) => updateJob(index, { company: value })}
              />
              <Field
                label="Location"
                value={job.location}
                onChange={(value) => updateJob(index, { location: value })}
              />
              <Field
                label="Start date"
                value={job.startDate}
                onChange={(value) => updateJob(index, { startDate: value })}
                icon={<CalendarIcon />}
              />
              <Field
                label="End date"
                value={job.endDate}
                onChange={(value) => updateJob(index, { endDate: value })}
                icon={<CalendarIcon />}
              />
              <div className="flex items-end justify-end">
                <button
                  className={rowButton}
                  type="button"
                  onClick={() =>
                    setWorkHistory((current) => current.filter((_, itemIndex) => itemIndex !== index))
                  }
                >
                  <TrashIcon />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-[#e6dfd4] bg-white p-6">
        <div className="flex items-center justify-between gap-3">
          <SectionTitle icon={<CapIcon />} title="Education" />
          <button
            className={rowButton}
            type="button"
            onClick={() => setEducation((current) => [...current, emptyEducation()])}
          >
            + Add
          </button>
        </div>
        <div className="mt-5 space-y-6">
          {education.map((item, index) => (
            <div key={index} className="grid gap-4 border-t border-[#f3eee7] pt-5 md:grid-cols-3">
              <Field
                label="University name"
                value={item.university}
                onChange={(value) => updateEducation(index, { university: value })}
              />
              <Field
                label="Degree"
                value={item.degree}
                onChange={(value) => updateEducation(index, { degree: value })}
              />
              <Field
                label="Major"
                value={item.major}
                onChange={(value) => updateEducation(index, { major: value })}
              />
              <Field
                label="Start date"
                value={item.startDate}
                onChange={(value) => updateEducation(index, { startDate: value })}
                icon={<CalendarIcon />}
              />
              <Field
                label="End date"
                value={item.endDate}
                onChange={(value) => updateEducation(index, { endDate: value })}
                icon={<CalendarIcon />}
              />
              <div className="flex items-end justify-end">
                <button
                  className={rowButton}
                  type="button"
                  onClick={() =>
                    setEducation((current) => current.filter((_, itemIndex) => itemIndex !== index))
                  }
                >
                  <TrashIcon />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      <div className="mt-6 flex justify-end gap-3">
        <Link
          href="/admin/profiles"
          className="rounded-lg border border-[#e3dcd2] bg-white px-5 py-2.5 text-sm font-medium"
        >
          Cancel
        </Link>
        <button
          className="rounded-lg bg-[#e87722] px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60"
          type="button"
          disabled={saving}
          onClick={onSave}
        >
          {saving ? "Saving…" : creating ? "Save profile" : "Save changes"}
        </button>
      </div>
    </section>
  );
}

function SectionTitle({ icon, title }: { icon: ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-[#3f4a55]">{icon}</span>
      <span className="h-6 w-px bg-[#e3dcd2]" />
      <h2 className="text-xl font-semibold">{title}</h2>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  icon,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  icon?: ReactNode;
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <span className="relative mt-2 block">
        {icon ? (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#6d7b8a]">
            {icon}
          </span>
        ) : null}
        <input
          className={`w-full rounded-lg border border-[#e3dcd2] py-2.5 font-normal outline-none focus:border-[#e87722] ${
            icon ? "pr-3 pl-10" : "px-3"
          }`}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
    </label>
  );
}

function PersonIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5 19a7 7 0 0 1 14 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function BriefcaseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="7" width="18" height="13" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function CapIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m2 10 10-5 10 5-10 5-10-5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M6 12v5c2 2 10 2 12 0v-5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 3v4M16 3v4M4 10h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}
