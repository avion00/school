import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { platformSupportService, supportService } from "@/services/supportService";
import type { NewTicketInput, SupportPriority, SupportStatus } from "@/types/support";

const SCHOOL = ["support"] as const;
const PLATFORM = ["platform", "support"] as const;

/* ── School desk & requesters ─────────────────────────────────────────── */

export const useSupportTickets = () => useQuery({ queryKey: [...SCHOOL, "list"], queryFn: supportService.list });
export const useSupportStats = () => useQuery({ queryKey: [...SCHOOL, "stats"], queryFn: supportService.stats });
export const useSupportTicket = (id: string | null) => useQuery({ queryKey: [...SCHOOL, "ticket", id], queryFn: () => supportService.get(id!), enabled: !!id });
export const useSupportAgents = () => useQuery({ queryKey: [...SCHOOL, "agents"], queryFn: supportService.agents, staleTime: Infinity });
export const useSupportMe = () => useQuery({ queryKey: [...SCHOOL, "me"], queryFn: supportService.me, staleTime: Infinity });
export const useMyChildren = () => useQuery({ queryKey: [...SCHOOL, "children"], queryFn: supportService.myChildren, staleTime: Infinity });
export const useMyRequests = () => useQuery({ queryKey: [...SCHOOL, "mine"], queryFn: supportService.mine });
export const useMyRequest = (id: string | null) => useQuery({ queryKey: [...SCHOOL, "mine", id], queryFn: () => supportService.getMine(id!), enabled: !!id });

export function useSupportActions() {
  const client = useQueryClient();
  const onSuccess = () => client.invalidateQueries({ queryKey: SCHOOL });
  return {
    create: useMutation({ mutationFn: (input: NewTicketInput) => supportService.create(input), onSuccess }),
    askPlatform: useMutation({ mutationFn: (input: NewTicketInput) => supportService.askPlatform(input), onSuccess }),
    reply: useMutation({ mutationFn: (v: { id: string; body: string; internal?: boolean }) => supportService.reply(v.id, v.body, v.internal), onSuccess }),
    setStatus: useMutation({ mutationFn: (v: { id: string; status: SupportStatus; resolution?: string }) => supportService.setStatus(v.id, v.status, v.resolution), onSuccess }),
    assign: useMutation({ mutationFn: (v: { id: string; agentId: string | null }) => supportService.assign(v.id, v.agentId), onSuccess }),
    setPriority: useMutation({ mutationFn: (v: { id: string; priority: SupportPriority }) => supportService.setPriority(v.id, v.priority), onSuccess }),
    escalate: useMutation({ mutationFn: (v: { id: string; note: string }) => supportService.escalate(v.id, v.note), onSuccess }),
    rate: useMutation({ mutationFn: (v: { id: string; rating: number; feedback?: string }) => supportService.rate(v.id, v.rating, v.feedback), onSuccess }),
    reopen: useMutation({ mutationFn: (v: { id: string; reason: string }) => supportService.reopen(v.id, v.reason), onSuccess }),
  };
}

/* ── Platform support ─────────────────────────────────────────────────── */

export const usePlatformTickets = () => useQuery({ queryKey: [...PLATFORM, "list"], queryFn: platformSupportService.list });
export const usePlatformSupportStats = () => useQuery({ queryKey: [...PLATFORM, "stats"], queryFn: platformSupportService.stats });
export const usePlatformSchoolLoad = () => useQuery({ queryKey: [...PLATFORM, "schools"], queryFn: platformSupportService.schoolStats });
export const usePlatformTicket = (schoolId: string | null, id: string | null) =>
  useQuery({ queryKey: [...PLATFORM, "ticket", schoolId, id], queryFn: () => platformSupportService.get(schoolId!, id!), enabled: !!schoolId && !!id });
export const usePlatformAgents = () => useQuery({ queryKey: [...PLATFORM, "agents"], queryFn: platformSupportService.agents, staleTime: Infinity });

export function usePlatformSupportActions() {
  const client = useQueryClient();
  const onSuccess = () => {
    void client.invalidateQueries({ queryKey: PLATFORM });
    void client.invalidateQueries({ queryKey: SCHOOL });
  };
  return {
    reply: useMutation({ mutationFn: (v: { schoolId: string; id: string; body: string; internal?: boolean }) => platformSupportService.reply(v.schoolId, v.id, v.body, v.internal), onSuccess }),
    setStatus: useMutation({ mutationFn: (v: { schoolId: string; id: string; status: SupportStatus; resolution?: string }) => platformSupportService.setStatus(v.schoolId, v.id, v.status, v.resolution), onSuccess }),
    assign: useMutation({ mutationFn: (v: { schoolId: string; id: string; agentId: string | null }) => platformSupportService.assign(v.schoolId, v.id, v.agentId), onSuccess }),
    setPriority: useMutation({ mutationFn: (v: { schoolId: string; id: string; priority: SupportPriority }) => platformSupportService.setPriority(v.schoolId, v.id, v.priority), onSuccess }),
    takeOver: useMutation({ mutationFn: (v: { schoolId: string; id: string }) => platformSupportService.takeOver(v.schoolId, v.id), onSuccess }),
    returnToSchool: useMutation({ mutationFn: (v: { schoolId: string; id: string; note: string }) => platformSupportService.returnToSchool(v.schoolId, v.id, v.note), onSuccess }),
  };
}
