import { hashKey, type QueryKey } from "@tanstack/react-query";

import { currentSchoolId } from "./context";

/** The school is the first segment of every query's identity: one school never reads another's cache. */
export const tenantQueryHash = (key: QueryKey) => hashKey([currentSchoolId(), ...key]);
