import { ProfileList, type ProfileItem, type TechSkillOption } from "@/admin/ProfileList";

export function ProfilesPage({
  profiles,
  skills,
}: {
  profiles: ProfileItem[];
  skills: TechSkillOption[];
}) {
  return (
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-serif text-5xl tracking-tight">Profile settings</h1>
        <button
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium"
          type="button"
        >
          <span aria-hidden="true">+</span>
          Add profile
        </button>
      </div>
      <ProfileList profiles={profiles} skills={skills} />
    </section>
  );
}
