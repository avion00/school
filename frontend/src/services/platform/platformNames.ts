import { platformState } from "@/services/platform/platformStore";

export const identityName = (id: string) => platformState().identities.find((i) => i.id === id)?.name ?? id;
