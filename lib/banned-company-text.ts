export function companyNameKey(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function bannedCompanyMessage(company: string) {
  const name = company.trim() || "This company";
  return `This job was not added because ${name} is a banned company.`;
}

export function bannedBidMessage(company: string) {
  const name = company.trim() || "This company";
  return `${name} is banned for job applications.`;
}
