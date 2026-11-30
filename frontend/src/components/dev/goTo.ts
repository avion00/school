/** The app listens (TenantProvider): the development panel sits outside the router. */
export const goTo = (path: string) => window.dispatchEvent(new CustomEvent("app:navigate", { detail: path }));
