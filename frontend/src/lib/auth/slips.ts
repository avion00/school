/** The data on a credential card and on printed slips (A4, eight to a page). Pure. */
export const SLIPS_PER_PAGE = 8;

export const SLIP_STEPS = ["Open the address below on a phone or computer.", "Type your username and this temporary password.", "Choose your own password when asked."];

export interface IssuedCredential {
  accountId: string;
  name: string;
  /** "Teacher" · "Student" · "School Admin" */
  roleName: string;
  /** "Class 8A · Roll 12" */
  detail: string;
  username: string;
  password: string;
  mustChangePassword: boolean;
}

/** A parent who already had an account: the new child was added to it, no new password. */
export interface LinkedAccount {
  accountId: string;
  name: string;
  username: string;
  /** Names of the children just linked. */
  children: string[];
}

export interface CredentialSlip extends IssuedCredential {
  schoolName: string;
  loginUrl: string;
  steps: string[];
}

export const loginUrl = (origin: string) => `${origin.replace(/\/+$/, "")}/login`;

export function buildSlips(credentials: IssuedCredential[], schoolName: string, origin: string): CredentialSlip[] {
  const url = loginUrl(origin);
  return credentials.map((c) => ({
    ...c,
    schoolName,
    loginUrl: url,
    steps: c.mustChangePassword ? SLIP_STEPS : SLIP_STEPS.slice(0, 2),
  }));
}

export function slipPages<T>(slips: T[], perPage = SLIPS_PER_PAGE): T[][] {
  return Array.from({ length: Math.ceil(slips.length / perPage) }, (_, i) => slips.slice(i * perPage, (i + 1) * perPage));
}

/** What "Copy" puts on the clipboard. */
export const credentialText = (c: CredentialSlip) =>
  [
    c.schoolName,
    `${c.name} (${c.roleName})`,
    `Sign in: ${c.loginUrl}`,
    `Username: ${c.username}`,
    `Temporary password: ${c.password}`,
    ...(c.mustChangePassword ? ["You must set your own password at the first sign-in."] : []),
  ].join("\n");

/** The SMS or email: never the password. */
export const loginMessage = (c: Pick<CredentialSlip, "schoolName" | "username" | "loginUrl">) =>
  `Your ${c.schoolName} account is ready. Username: ${c.username}. Sign in at ${c.loginUrl} with the password your school gave you, or choose "Forgot password?" to set one.`;
