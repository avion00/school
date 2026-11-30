import { useSyncExternalStore } from "react";

import { isOnline, subscribeConnectivity } from "@/services/connectivity";

export const useOnline = () => useSyncExternalStore(subscribeConnectivity, isOnline, () => true);
