import { tenantKey } from "@/lib/tenancy/storage";

/** Development: the occasional made-up notification can be switched off. */
const simKey = () => tenantKey("sim-notifications");

export const simulationOn = () => {
  try {
    return window.localStorage.getItem(simKey()) !== "off";
  } catch {
    return true;
  }
};
export const setSimulation = (on: boolean) => {
  try {
    window.localStorage.setItem(simKey(), on ? "on" : "off");
  } catch {
    /* lasts for this page */
  }
};
