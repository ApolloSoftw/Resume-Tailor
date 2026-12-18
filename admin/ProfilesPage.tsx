import { ProfileList, type ProfileItem, type TechSkillOption } from "@/admin/ProfileList";
import Link from "next/link";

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
        <h1 className="font-serif text-4xl tracking-tight">Profile settings</h1>
        <Link
          href="/admin/profiles/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-4 py-2 text-sm font-medium"
        >
          <span aria-hidden="true">+</span>
          Add profile
        </Link>
      </div>
      <ProfileList profiles={profiles} skills={skills} />
    </section>
  );
}
