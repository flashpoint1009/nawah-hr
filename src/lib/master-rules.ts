/** Master identity is verified by the database, never by email or username. */
export function canGovern(roles: readonly string[], verifiedMaster: boolean): boolean {
  return verifiedMaster && roles.includes("admin");
}
export function loginAddress(value: string): string {
  return value.trim().toLowerCase() === "master" ? "master@nawah.storhup.com" : value.trim();
}