/**
 * The school the user is working in, for staff who can see several schools.
 *
 * Sent as `X-School-ID` on every API request (see lib/api.ts); the server scopes
 * reads, new records, permissions and "today" (timezone) to it. `null` means
 * "all schools I can access". Remembered per browser.
 */
const KEY = "active-school";

export function getActiveSchool(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setActiveSchool(id: string | null) {
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the selection lasts for this page load only */
  }
}
