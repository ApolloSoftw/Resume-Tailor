import { ProfileEditor } from "@/admin/ProfileEditor";
import type { ProfileDetails } from "@/lib/profile-fields";

const blank: ProfileDetails = {
  id: "",
  name: "",
  email: "",
  password: "",
  phone: "",
  age: null,
  address: "",
  city: "",
  state: "",
  zipcode: "",
  linkedinUrl: "",
  workHistory: [],
  education: [],
};

export default function Page() {
  return <ProfileEditor profile={blank} />;
}
