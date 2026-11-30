/** Who may open a report: any one of its permission codes. Pure, so pages can use it without the catalogue. */
export const canAccess = (report: { permissions: string[] }, has: (code: string) => boolean) => report.permissions.some(has);
