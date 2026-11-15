import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpLeft, Zap, CalendarCheck, Clock, Inbox, RotateCcw, Search, X, Users, Plane } from "lucide-react";
import type { ChatStatus } from "ai";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { Conversation, ConversationContent, ConversationEmptyState, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea, type PromptInputMessage } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { Tool, ToolContent, ToolHeader, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import { ASSISTANT_SUGGESTIONS, type AssistantAudience } from "@/lib/assistant-rules";
import { AssistantOrb } from "./AssistantOrb";
import { matchQuickLinks, QUICK_LINKS, type QuickLink } from "@/lib/quick-router";

type ToolPart = { type: "tool"; id: string; name: string; label: string; state: "input-available" | "output-available" | "output-error"; input: Record<string, unknown>; summary?: string; error?: string };
type LinksPart = { type: "links"; links: QuickLink[] };
type Part = { type: "text"; text: string } | ToolPart | LinksPart;
type ChatMessage = { id: string; role: "user" | "assistant"; parts: Part[] };

const TOOL_ICONS: Record<string, typeof Clock> = { attendance_day: CalendarCheck, lateness_ranking: Clock, pending_requests: Inbox, leave_overview: Plane, find_employee: Search, team_overview: Users };

function useHistory(userId: string) {
  return useQuery({
    queryKey: ["assistant-history", userId],
    staleTime: Infinity,
    queryFn: async (): Promise<ChatMessage[]> => {
      const { data, error } = await supabase.from("ai_assistant_messages").select("id, role, content, parts, created_at").order("created_at", { ascending: false }).limit(60);
      if (error) throw error;
      return (data ?? []).reverse().map((m) => {
        const parts = Array.isArray(m.parts) && m.parts.length ? (m.parts as unknown as Part[]) : [{ type: "text" as const, text: m.content }];
        return { id: m.id, role: m.role === "user" ? "user" : "assistant", parts };
      });
    },
  });
}

export default function AssistantPanel({ open, onOpenChange, audience, userId, links }: { open: boolean; onOpenChange: (v: boolean) => void; audience: AssistantAudience; userId: string; links: string[] }) {
  const isMobile = useIsMobile();
  const qc = useQueryClient();
  const history = useHistory(userId);
  const [live, setLive] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ChatStatus>("ready");
  const abortRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const allowedLinks = new Set(links);
  const shortcuts = QUICK_LINKS.filter((l) => allowedLinks.has(l.screen)).slice(0, 4);
  const messages = [...(history.data ?? []), ...live];
  const busy = status === "submitted" || status === "streaming";

  const focusInput = useCallback(() => { requestAnimationFrame(() => boxRef.current?.querySelector("textarea")?.focus()); }, []);
  useEffect(() => { if (open && status === "ready") focusInput(); }, [open, status, focusInput]);

  const send = useCallback(async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    // Quick Router: navigation questions are answered locally, with no AI call or credit use.
    const quick = matchQuickLinks(question, allowedLinks);
    if (quick.length) {
      const now = Date.now();
      setLive((l) => [...l, { id: `live-u-${now}`, role: "user", parts: [{ type: "text", text: question }] }, { id: `live-q-${now}`, role: "assistant", parts: [{ type: "links", links: quick }] }]);
      return;
    }
    const assistantId = `live-a-${Date.now()}`;
    setLive((l) => [...l, { id: `live-u-${Date.now()}`, role: "user", parts: [{ type: "text", text: question }] }, { id: assistantId, role: "assistant", parts: [] }]);
    setStatus("submitted");
    const update = (fn: (parts: Part[]) => Part[]) => setLive((l) => l.map((m) => (m.id === assistantId ? { ...m, parts: fn(m.parts) } : m)));
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ message: question }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(err?.error ?? "تعذر الوصول للمساعد");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let failed: string | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          const ev = JSON.parse(line.slice(5)) as { type: string; delta?: string; message?: string; id?: string };
          if (ev.type === "text-delta" && ev.delta) {
            setStatus("streaming");
            update((parts) => {
              const last = parts[parts.length - 1];
              return last?.type === "text" ? [...parts.slice(0, -1), { type: "text", text: last.text + ev.delta }] : [...parts, { type: "text", text: ev.delta ?? "" }];
            });
          } else if (ev.type === "tool" && ev.id) {
            setStatus("streaming");
            const part = ev as unknown as ToolPart;
            update((parts) => (parts.some((p) => p.type === "tool" && p.id === part.id) ? parts.map((p) => (p.type === "tool" && p.id === part.id ? part : p)) : [...parts, part]));
          } else if (ev.type === "error") {
            failed = ev.message ?? "حصلت مشكلة أثناء الإجابة";
          }
        }
      }
      if (failed) throw new Error(failed);
      setStatus("ready");
      await qc.invalidateQueries({ queryKey: ["assistant-history", userId] });
      setLive([]);
    } catch (err) {
      if (controller.signal.aborted) { setStatus("ready"); return; }
      const message = err instanceof Error ? err.message : "حصلت مشكلة";
      update((parts) => [...parts, { type: "text", text: `⚠️ ${message}` }]);
      setStatus("error");
      setTimeout(() => setStatus("ready"), 1200);
    } finally {
      abortRef.current = null;
      focusInput();
    }
  }, [busy, qc, userId, focusInput]);

  const stop = () => abortRef.current?.abort();

  const clear = async () => {
    if (busy) return;
    const { error } = await supabase.from("ai_assistant_messages").delete().eq("user_id", userId);
    if (error) { toast.error("تعذر بدء محادثة جديدة"); return; }
    setLive([]);
    await qc.invalidateQueries({ queryKey: ["assistant-history", userId] });
    focusInput();
  };

  const onSubmit = (msg: PromptInputMessage) => { void send(msg.text ?? ""); };
  const lastAssistant = live[live.length - 1];
  const waiting = status === "submitted" && lastAssistant?.role === "assistant" && lastAssistant.parts.length === 0;

  return (
    <div role="dialog" aria-label="مساعد نواة" dir="rtl" onKeyDown={(e) => { if (e.key === "Escape") onOpenChange(false); }}
      className={(isMobile ? "inset-x-3 bottom-24 h-[70dvh]" : "bottom-24 left-6 h-[min(560px,calc(100dvh-8rem))] w-[370px]") + " fixed z-50 flex flex-col overflow-hidden rounded-3xl border bg-background shadow-2xl animate-in fade-in slide-in-from-bottom-4 zoom-in-95 duration-200 print:hidden"}>
        <div className="flex items-center gap-2.5 bg-gradient-to-l from-primary/15 to-transparent px-3 py-2.5">
          <AssistantOrb state={busy ? "thinking" : "idle"} wave={false} className="h-9 w-9 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold leading-tight">مساعد نواة</p>
            <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-primary" />{busy ? "بيراجع البيانات…" : audience === "hr" ? "متصل · بيانات شركتك" : "متصل · فريقك المباشر"}</p>
          </div>
          <Button variant="ghost" size="icon-sm" title="محادثة جديدة" aria-label="محادثة جديدة" onClick={clear} disabled={busy || messages.length === 0}><RotateCcw className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon-sm" aria-label="إغلاق" onClick={() => onOpenChange(false)}><X className="h-4 w-4" /></Button>
        </div>

        <Conversation className="min-h-0 flex-1">
          <ConversationContent className="gap-5 px-4 py-4">
            {messages.length === 0 && !history.isPending ? (
              <ConversationEmptyState className="gap-3 py-4" title="" description="">
                <AssistantOrb className="h-16 w-16" />
                <div className="rounded-2xl rounded-tr-sm bg-muted px-3 py-2 text-start text-sm">أهلاً 👋 أنا مساعدك. اسألني عن {audience === "hr" ? "شركتك" : "فريقك"} أو اختار من تحت.</div>
                <div className="grid w-full grid-cols-2 gap-2">
                  {ASSISTANT_SUGGESTIONS[audience].slice(0, 4).map((q) => (
                    <button key={q} type="button" disabled={busy} onClick={() => void send(q)} className="rounded-xl border bg-card p-2.5 text-start text-xs font-medium leading-5 transition-all hover:-translate-y-0.5 hover:border-primary hover:bg-accent active:scale-95 disabled:opacity-50">{q}</button>
                  ))}
                </div>
              </ConversationEmptyState>
            ) : (
              messages.map((m) => (
                <Message key={m.id} from={m.role}>
                  <MessageContent>
                    {m.parts.map((p, i) => p.type === "text" ? (
                      m.role === "assistant" ? <MessageResponse key={i} className="leading-7">{p.text}</MessageResponse> : <p key={i} className="whitespace-pre-wrap">{p.text}</p>
                    ) : p.type === "links" ? (
                      <QuickLinks key={i} links={p.links} onGo={() => onOpenChange(false)} />
                    ) : (
                      <ToolCard key={p.id} part={p} />
                    ))}
                  </MessageContent>
                </Message>
              ))
            )}
            {waiting && <Shimmer className="text-sm">بيفكر ويراجع البيانات…</Shimmer>}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        <div ref={boxRef} className="space-y-2 border-t bg-background/80 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
          {messages.length === 0 && (
            <Suggestions>
              {shortcuts.map((l) => <Suggestion key={l.screen} suggestion={l.title} onClick={() => void send(`افتح ${l.title}`)} disabled={busy} className="gap-1 rounded-full border-primary/40 bg-primary/5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground"><Zap className="h-3 w-3 text-primary" />{l.title}</Suggestion>)}
            </Suggestions>
          )}
          <PromptInput onSubmit={onSubmit} className="rounded-2xl">
            <PromptInputTextarea placeholder="اكتب سؤالك…" maxLength={1500} disabled={busy} className="min-h-10 py-2 text-sm" />
            <PromptInputFooter className="justify-end">
              <PromptInputSubmit status={status} onStop={stop} aria-label={busy ? "إيقاف" : "إرسال"} />
            </PromptInputFooter>
          </PromptInput>
          <p className="text-center text-[10px] text-muted-foreground">المساعد قد يخطئ — راجع الشاشة قبل أي قرار.</p>
        </div>
    </div>
  );
}

function ToolCard({ part }: { part: ToolPart }) {
  const Icon = TOOL_ICONS[part.name] ?? Search;
  return (
    <div className="space-y-1.5">
      <Tool defaultOpen={false} className="mb-0">
        <ToolHeader type="dynamic-tool" toolName={part.name} title={part.label} state={part.state} />
        <ToolContent>
          <ToolInput input={part.input} />
          {part.error && <ToolOutput output={undefined} errorText={part.error} />}
        </ToolContent>
      </Tool>
      {part.summary && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5 text-primary" /> {part.summary}</p>}
    </div>
  );
}

function QuickLinks({ links, onGo }: { links: QuickLink[]; onGo: () => void }) {
  return (
    <div className="w-full space-y-2">
      <p className="flex items-center gap-1 text-xs text-muted-foreground"><Zap className="h-3 w-3 text-primary" /> رابط سريع — بدون استهلاك رصيد</p>
      {links.map((l) => (
        <Link key={l.screen} to={l.to} search={l.search as never} onClick={onGo} className="flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:border-primary hover:bg-accent">
          <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{l.title}</p><p className="text-xs text-muted-foreground">{l.hint}</p></div>
          <ArrowUpLeft className="h-4 w-4 shrink-0 text-primary" />
        </Link>
      ))}
    </div>
  );
}
