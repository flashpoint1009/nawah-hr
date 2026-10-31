/** Hidden administrative accounts remain available for access management, not HR lists. */
export function hrEmployeeProfiles<T extends { hr_hidden: boolean }>(profiles: readonly T[]): T[] {
  return profiles.filter((profile) => !profile.hr_hidden);
}