import { ProfileEditor } from "@/admin/ProfileEditor";
import { asEducation, asWorkHistory, type ProfileDetails } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await prisma.profile.findUnique({ where: { id } });
  if (!profile || profile.deletedStatus) {
    redirect("/admin/profiles");
  }

  const details: ProfileDetails = {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    password: profile.password,
    phone: profile.phone,
    age: profile.age,
    address: profile.address,
    city: profile.city,
    state: profile.state,
    zipcode: profile.zipcode,
    linkedinUrl: profile.linkedinUrl,
    workHistory: asWorkHistory(profile.workHistory),
    education: asEducation(profile.education),
  };

  return <ProfileEditor profile={details} />;
}
