/**
 * «مساعد نواة» server loop (phase 1, read-only). Runs only on the server:
 * verifies the caller, reads company data with the caller's own permissions
 * (row security applies), and streams the model answer as simple SSE events.
 */
import { GatewayError, streamResponse, type ResponsesInputItem } from "@lovable.dev/ai-gateway";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { canAccessApprovals } from "./role-rules";
import { screenAllowed, SCREEN_CHOICES } from "./screen-access";
import { QUICK_LINKS } from "./quick-router";
import { routeFeature, type Entitlement } from "./subscription-rules";
import {
  allowedTools, assistantAudience, ASSISTANT_DAILY_LIMIT, ASSISTANT_HISTORY_TURNS, ASSISTANT_TOOLS, clampRange,
  dailyLimitReached, rankLateness, summarizeDay, toolScreen, toolSummary, validateQuestion, validDay,
  type AssistantAudience, type AssistantToolName, type Person,
} from "./assistant-rules";

type Db = SupabaseClient<Database>;
const MODEL = "openai/gpt-6-astra" as const;
const MAX_ROUNDS = 5;
const LEAVE: Record<string, string> = { annual: "اعتيادية", casual: "عارضة", sick: "مرضية", unpaid: "بدون أجر", mission: "مأمورية" };
const REQ: Record<string, string> = { overtime: "عمل إضافي", permission: "إذن" };

const cairoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function userClient(token: string): Db {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("backend not configured");
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

type Actor = {
  db: Db; userId: string; tenantId: string; audience: AssistantAudience; tools: AssistantToolName[]; links: string[];
  firstName: string; companyName: string;
};

async function resolveActor(request: Request): Promise<Actor | Response> {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (token.split(".").length !== 3) return Response.json({ error: "سجّل الدخول أولًا" }, { status: 401 });
  const db = userClient(token);
  const { data: claims, error } = await db.auth.getClaims(token);
  const userId = claims?.claims?.sub;
  if (error || !userId) return Response.json({ error: "سجّل الدخول أولًا" }, { status: 401 });

  const [roles, reports, access, master, scope, blocked, suspended, me] = await Promise.all([
    db.from("user_roles").select("role").eq("user_id", userId),
    db.from("profiles_access").select("id").eq("manager_id", userId).limit(1),
    db.rpc("my_screen_access"),
    db.rpc("is_master", { _user: userId }),
    db.rpc("current_tenant_id"),
    db.rpc("my_company_blocked_screens"),
    db.rpc("my_company_suspension"),
    db.from("profiles_access").select("full_name").eq("id", userId).maybeSingle(),
  ]);
  if (roles.error || reports.error || master.error || scope.error || !scope.data) return Response.json({ error: "تعذر التحقق من صلاحياتك" }, { status: 403 });
  if (suspended.data) return Response.json({ error: "حساب الشركة موقوف حاليًا" }, { status: 403 });
  const r = (roles.data ?? []).map((x) => String(x.role));
  const hasReports = (reports.data?.length ?? 0) > 0;
  const isMaster = master.data === true;
  const audience = assistantAudience({ roles: r, isMaster, hasReports });
  if (!audience) return Response.json({ error: "المساعد متاح حاليًا لمديري الموارد والمديرين المباشرين" }, { status: 403 });

  const tenantId = String(scope.data);
  const screens = Array.isArray(access.data) ? access.data.filter((k): k is string => typeof k === "string") : null;
  const blockedList = Array.isArray(blocked.data) ? blocked.data.filter((k): k is string => typeof k === "string") : [];
  const ctx = { roles: r, canApprove: canAccessApprovals(r as never, hasReports), isMaster, blocked: blockedList };

  // Plan features touched by the assistant's screens, checked once.
  const needed = new Set<Entitlement>();
  for (const t of Object.values(ASSISTANT_TOOLS)) {
    for (const key of [t.hrScreen, "self:team", ...QUICK_LINKS.map((l) => l.screen)]) {
      const choice = SCREEN_CHOICES.find((c) => c.key === key);
      const f = choice?.feature ?? (key.startsWith("/") ? routeFeature(key) : undefined);
      if (f) needed.add(f);
    }
  }
  const featureMap = new Map<string, boolean>();
  await Promise.all([...needed].map(async (f) => {
    const { data } = await db.rpc("tenant_has_feature", { _feature: f, _tenant: tenantId });
    featureMap.set(f, data === true);
  }));
  const can = (screen: string) => screenAllowed(screen, ctx, screens, (f) => featureMap.get(f) === true);
  const tools = allowedTools(audience, can);
  const links = [...new Set(QUICK_LINKS.map((l) => l.screen))].filter((k) => (k === "self:team" ? audience === "manager" : audience === "hr") && can(k));
  if (!tools.length) return Response.json({ error: "لا توجد شاشات مسموحة لك يعتمد عليها المساعد" }, { status: 403 });

  const { data: tenant } = await db.from("tenants").select("name").eq("id", tenantId).maybeSingle();
  return { db, userId, tenantId, audience, tools, links, firstName: (me.data?.full_name ?? "").split(" ")[0] ?? "", companyName: tenant?.name ?? "" };
}

type Emp = Person & { code: string | null; job: string | null; department: string | null; manager_id: string | null; hire_date: string | null; phone: string | null };

async function loadPeople(a: Actor): Promise<Emp[]> {
  let q = a.db.from("profiles_access")
    .select("id, full_name, employee_code, job_title, department_name, manager_id, hire_date, phone, hr_hidden, is_active")
    .eq("tenant_id", a.tenantId).order("full_name").limit(3000);
  if (a.audience === "manager") q = q.eq("manager_id", a.userId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? [])
    .filter((p) => p.id && !p.hr_hidden && p.is_active !== false && p.id !== (a.audience === "manager" ? "" : null))
    .map((p) => ({ id: p.id!, name: p.full_name ?? "—", code: p.employee_code, job: p.job_title, department: p.department_name, manager_id: p.manager_id, hire_date: p.hire_date, phone: a.audience === "hr" ? p.phone : null }));
}

async function pages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, max = 20000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function runTool(a: Actor, name: AssistantToolName, args: Record<string, unknown>, cache: { people?: Emp[] }): Promise<Record<string, unknown>> {
  const today = cairoToday();
  const people = cache.people ??= await loadPeople(a);
  const ids = people.map((p) => p.id);
  const idSet = new Set(ids);
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const scopeIds = <Q extends { in: (c: string, v: string[]) => Q }>(q: Q): Q => (a.audience === "manager" ? q.in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]) : q);

  switch (name) {
    case "attendance_day": {
      const date = validDay(args["date"], today);
      const rows = await pages((f, t) => scopeIds(a.db.from("hr_attendance").select("user_id, status, late_minutes, check_in_at").eq("tenant_id", a.tenantId).eq("date", date)).order("id").range(f, t));
      return { date, scope: a.audience === "hr" ? "الشركة" : "فريقي", ...summarizeDay(rows, people) };
    }
    case "lateness_ranking": {
      const range = clampRange(args["from"], args["to"], today);
      const limit = typeof args["limit"] === "number" ? args["limit"] : 10;
      const rows = await pages((f, t) => scopeIds(a.db.from("hr_attendance").select("user_id, late_minutes").eq("tenant_id", a.tenantId).gte("date", range.from).lte("date", range.to).gt("late_minutes", 0)).order("id").range(f, t));
      const ranking = rankLateness(rows, people, limit);
      return { ...range, count: ranking.length, ranking };
    }
    case "pending_requests": {
      const [lv, rq, adv] = await Promise.all([
        scopeIds(a.db.from("hr_leave_requests").select("user_id, leave_type, start_date, end_date, days, created_at").eq("tenant_id", a.tenantId).eq("status", "pending")).order("created_at").limit(300),
        scopeIds(a.db.from("hr_requests").select("user_id, kind, request_date, minutes, created_at").eq("tenant_id", a.tenantId).eq("status", "pending")).order("created_at").limit(300),
        a.audience === "hr" ? a.db.from("hr_advances").select("user_id, total_amount, installments_count, created_at").eq("tenant_id", a.tenantId).eq("status", "pending").order("created_at").limit(300) : Promise.resolve({ data: [], error: null }),
      ]);
      for (const r of [lv, rq, adv]) if (r.error) throw new Error(r.error.message);
      const items = [
        ...(lv.data ?? []).filter((x) => idSet.has(x.user_id)).map((x) => ({ employee: nameOf.get(x.user_id), type: `إجازة ${LEAVE[x.leave_type] ?? x.leave_type}`, detail: `${x.start_date} → ${x.end_date} (${x.days} يوم)`, submitted: x.created_at.slice(0, 10) })),
        ...(rq.data ?? []).filter((x) => idSet.has(x.user_id)).map((x) => ({ employee: nameOf.get(x.user_id), type: REQ[x.kind] ?? x.kind, detail: `${x.request_date} · ${x.minutes} دقيقة`, submitted: x.created_at.slice(0, 10) })),
        ...((adv.data ?? []) as { user_id: string; total_amount: number; installments_count: number; created_at: string }[]).filter((x) => idSet.has(x.user_id)).map((x) => ({ employee: nameOf.get(x.user_id), type: "سلفة", detail: `${Number(x.total_amount).toLocaleString("ar-EG")} ج على ${x.installments_count} قسط`, submitted: x.created_at.slice(0, 10) })),
      ];
      return { count: items.length, items: items.slice(0, 60), open_screen: "/inbox" };
    }
    case "leave_overview": {
      const range = typeof args["from"] === "string" || typeof args["to"] === "string" ? clampRange(args["from"], args["to"] ?? args["from"], "9999-12-31", 1) : { from: today, to: today };
      const { data, error } = await scopeIds(a.db.from("hr_leave_requests").select("user_id, leave_type, start_date, end_date, days").eq("tenant_id", a.tenantId).eq("status", "approved").lte("start_date", range.to).gte("end_date", range.from)).order("start_date").limit(500);
      if (error) throw new Error(error.message);
      const items = (data ?? []).filter((x) => idSet.has(x.user_id)).map((x) => ({ employee: nameOf.get(x.user_id), type: LEAVE[x.leave_type] ?? x.leave_type, from: x.start_date, to: x.end_date, days: x.days }));
      return { ...range, count: items.length, items: items.slice(0, 80) };
    }
    case "find_employee": {
      const q = String(args["query"] ?? "").trim().toLowerCase();
      if (q.length < 2) return { count: 0, matches: [], note: "اكتب حرفين على الأقل من الاسم أو الكود" };
      const matches = people.filter((p) => p.name.toLowerCase().includes(q) || (p.code ?? "").toLowerCase() === q).slice(0, 5);
      const from = clampRange(undefined, today, today, 30).from;
      const rows = matches.length ? await pages((f, t) => a.db.from("hr_attendance").select("user_id, status, late_minutes").eq("tenant_id", a.tenantId).in("user_id", matches.map((m) => m.id)).gte("date", from).lte("date", today).order("id").range(f, t)) : [];
      return {
        count: matches.length,
        matches: matches.map((m) => {
          const mine = rows.filter((r) => r.user_id === m.id);
          return {
            name: m.name, code: m.code, job: m.job, department: m.department, manager: m.manager_id ? nameOf.get(m.manager_id) ?? null : null, hire_date: m.hire_date, phone: m.phone ?? undefined,
            last_30_days: { present: mine.filter((r) => ["present", "late", "mission"].includes(r.status)).length, late_days: mine.filter((r) => r.late_minutes > 0).length, late_minutes: mine.reduce((s, r) => s + r.late_minutes, 0), absent: mine.filter((r) => r.status === "absent").length },
          };
        }),
      };
    }
    case "team_overview": {
      const byDept = new Map<string, number>();
      for (const p of people) byDept.set(p.department ?? "بدون قسم", (byDept.get(p.department ?? "بدون قسم") ?? 0) + 1);
      const cutoff = clampRange(undefined, today, today, 90).from;
      return {
        employees: people.length,
        departments: [...byDept.entries()].sort((x, y) => y[1] - x[1]).map(([department, count]) => ({ department, count })),
        new_hires_90_days: people.filter((p) => p.hire_date && p.hire_date >= cutoff).map((p) => ({ name: p.name, hire_date: p.hire_date })).slice(0, 30),
        members: a.audience === "manager" ? people.map((p) => ({ name: p.name, job: p.job })) : undefined,
      };
    }
  }
}

const TOOL_DEFS: Record<AssistantToolName, { description: string; parameters: Record<string, unknown> }> = {
  attendance_day: { description: "ملخص حضور يوم واحد: الحاضرون والمتأخرون (بالدقائق) والغائبون والإجازات ومن لم يسجل بصمة.", parameters: { type: "object", properties: { date: { type: ["string", "null"], description: "YYYY-MM-DD؛ null = اليوم" } }, required: ["date"], additionalProperties: false } },
  lateness_ranking: { description: "ترتيب الموظفين حسب مجموع دقائق التأخير وعدد أيام التأخير في فترة (حد أقصى 92 يومًا).", parameters: { type: "object", properties: { from: { type: ["string", "null"] }, to: { type: ["string", "null"] }, limit: { type: ["number", "null"] } }, required: ["from", "to", "limit"], additionalProperties: false } },
  pending_requests: { description: "كل الطلبات المنتظرة للقرار: إجازات، أذونات، عمل إضافي، وسلف (لمديري الموارد فقط).", parameters: { type: "object", properties: {}, additionalProperties: false } },
  leave_overview: { description: "الإجازات المعتمدة المتقاطعة مع فترة؛ بدون تواريخ = من في إجازة اليوم. يقبل تواريخ مستقبلية.", parameters: { type: "object", properties: { from: { type: ["string", "null"] }, to: { type: ["string", "null"] } }, required: ["from", "to"], additionalProperties: false } },
  find_employee: { description: "بحث عن موظف بالاسم أو الكود: الوظيفة والقسم والمدير وتاريخ التعيين وملخص حضور آخر 30 يومًا.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false } },
  team_overview: { description: "عدد الموظفين وتوزيعهم على الأقسام والمعينون الجدد آخر 90 يومًا (وأعضاء الفريق للمدير).", parameters: { type: "object", properties: {}, additionalProperties: false } },
};

function instructions(a: Actor) {
  return [
    `أنت «مساعد نواة» داخل منصة نواة للموارد البشرية والرواتب في شركة «${a.companyName}». تتحدث مع ${a.firstName || "المستخدم"} (${a.audience === "hr" ? "إدارة الموارد البشرية — يرى الشركة كلها" : "مدير مباشر — يرى فريقه المباشر فقط"}).`,
    `تاريخ اليوم في القاهرة: ${cairoToday()}.`,
    "قواعد صارمة:",
    "- أي رقم أو اسم أو حالة يجب أن يأتي من أداة في هذه المحادثة. لا تخمّن ولا تختلق بيانات. لو الأداة لا تغطي السؤال قل ذلك بوضوح واقترح الشاشة المناسبة.",
    "- أنت للقراءة فقط في هذه المرحلة: لا تعتمد ولا ترفض طلبات ولا تعدّل حضورًا أو رواتب. للتنفيذ وجّه المستخدم للشاشة (صندوق الطلبات /inbox، الحضور /attendance، الموظفون /employees).",
    "- لا تتحدث عن الرواتب أو المبالغ إلا ما تعيده الأدوات.",
    "- اكتب بالعربية المصرية المهنية المختصرة. ابدأ بالجواب مباشرة، واستخدم قوائم أو جداول Markdown قصيرة عند وجود أسماء كثيرة.",
    "- لو السؤال عن قانون العمل فالمرجع قانون العمل المصري 14 لسنة 2025 والتأمينات 148 لسنة 2019، ونبّه أن الإجابة استرشادية.",
  ].join("\n");
}

type Sse = (event: Record<string, unknown>) => void;

export async function handleAssistantRequest(request: Request): Promise<Response> {
  let body: { message?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "طلب غير صالح" }, { status: 400 }); }
  const question = validateQuestion(body.message);
  if (!question.ok) return Response.json({ error: question.error }, { status: 400 });

  const actor = await resolveActor(request);
  if (actor instanceof Response) return actor;

  const dayStart = new Date(`${cairoToday()}T00:00:00+02:00`).toISOString();
  const { count } = await actor.db.from("ai_assistant_messages").select("id", { count: "exact", head: true }).eq("user_id", actor.userId).eq("role", "user").gte("created_at", dayStart);
  if (dailyLimitReached(count ?? 0)) return Response.json({ error: `وصلت للحد اليومي (${ASSISTANT_DAILY_LIMIT} سؤال). جرّب بكرة.` }, { status: 429 });

  const { data: history, error: histErr } = await actor.db.from("ai_assistant_messages").select("role, content").eq("user_id", actor.userId).order("created_at", { ascending: false }).limit(ASSISTANT_HISTORY_TURNS);
  if (histErr) return Response.json({ error: "تعذر تحميل المحادثة" }, { status: 500 });

  const input: ResponsesInputItem[] = [
    ...(history ?? []).reverse().filter((m) => m.content).map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    { role: "user", content: question.text },
  ];
  const tools = actor.tools.map((t) => ({ type: "function" as const, name: t, description: TOOL_DEFS[t].description, parameters: TOOL_DEFS[t].parameters, strict: Object.keys((TOOL_DEFS[t].parameters["properties"] as object) ?? {}).length > 0 }));

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send: Sse = (e) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
      const parts: Record<string, unknown>[] = [];
      let text = "";
      const cache: { people?: Emp[] } = {};
      try {
        for (let round = 0; round < MAX_ROUNDS; round++) {
          const events = await streamResponse({
            model: MODEL,
            instructions: instructions(actor),
            input,
            tools,
            include: ["reasoning.encrypted_content"],
            reasoning: { effort: "low" },
            max_output_tokens: 4000,
          }, { signal: request.signal, metadata: { feature: "nawah_assistant" } });
          let output: unknown[] = [];
          let roundText = "";
          for await (const ev of events) {
            if (ev.type === "response.output_text.delta") {
              if (!roundText && text) { text += "\n\n"; send({ type: "text-delta", delta: "\n\n" }); }
              roundText += ev.delta; text += ev.delta;
              send({ type: "text-delta", delta: ev.delta });
            } else if (ev.type === "response.completed") {
              output = ev.response.output ?? [];
            }
          }
          const calls = output.filter((o): o is { type: "function_call"; call_id: string; name: string; arguments: string } => (o as { type?: string }).type === "function_call");
          if (!calls.length) break;
          input.push(...(output as ResponsesInputItem[]));
          for (const call of calls) {
            const name = call.name as AssistantToolName;
            let args: Record<string, unknown> = {};
            try { args = JSON.parse(call.arguments || "{}"); } catch { /* keep empty */ }
            send({ type: "tool", id: call.call_id, name, label: ASSISTANT_TOOLS[name]?.label ?? name, state: "input-available", input: args });
            let result: Record<string, unknown>;
            let part: Record<string, unknown>;
            if (!actor.tools.includes(name)) {
              result = { error: "هذه الأداة غير مسموحة لك" };
              part = { type: "tool", id: call.call_id, name, label: name, state: "output-error", input: args, error: "غير مسموحة" };
            } else {
              try {
                result = await runTool(actor, name, args, cache);
                part = { type: "tool", id: call.call_id, name, label: ASSISTANT_TOOLS[name].label, state: "output-available", input: args, summary: toolSummary(name, result) };
              } catch (err) {
                console.error("[assistant] tool failed", name, err);
                result = { error: "تعذر قراءة البيانات الآن" };
                part = { type: "tool", id: call.call_id, name, label: ASSISTANT_TOOLS[name].label, state: "output-error", input: args, error: "تعذر قراءة البيانات" };
              }
            }
            parts.push(part);
            send(part);
            input.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) } as ResponsesInputItem);
          }
        }
        if (!text) { text = "لم أتمكن من تكوين إجابة. جرّب صياغة السؤال بشكل مختلف."; send({ type: "text-delta", delta: text }); }
        parts.push({ type: "text", text });
        const { error: saveErr } = await actor.db.from("ai_assistant_messages").insert([
          { user_id: actor.userId, tenant_id: actor.tenantId, role: "user", content: question.text, parts: [{ type: "text", text: question.text }] },
          { user_id: actor.userId, tenant_id: actor.tenantId, role: "assistant", content: text.slice(0, 20000), parts: parts as never },
        ]);
        if (saveErr) console.error("[assistant] save failed", saveErr.message);
        send({ type: "done", saved: !saveErr });
      } catch (err) {
        if (err instanceof GatewayError) console.error("[assistant] gateway", err.code, err.httpStatus, err.ids);
        else console.error("[assistant] failed", err);
        const msg = err instanceof GatewayError && err.httpStatus === 402 ? "رصيد الذكاء الاصطناعي للمنصة انتهى. تواصل مع إدارة نواة."
          : err instanceof GatewayError && err.httpStatus === 429 ? "المساعد مشغول حاليًا. جرّب بعد دقيقة."
          : "حصلت مشكلة أثناء الإجابة. جرّب تاني.";
        send({ type: "error", message: msg });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

/** Which audience/suggestions the signed-in user gets (or a refusal), without running the model. */
export async function assistantAccess(request: Request): Promise<Response> {
  const actor = await resolveActor(request);
  if (actor instanceof Response) return actor;
  return Response.json({ audience: actor.audience, tools: actor.tools, links: actor.links }, { headers: { "cache-control": "no-store" } });
}
