import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { PortalDay } from "@/lib/portal-rules";

const STATUS = {
  present: "حاضر", late: "حاضر — متأخر", absent: "غياب", leave: "إجازة بإذن",
  mission: "مأمورية", off: "راحة أسبوعية", holiday: "إجازة رسمية",
  unrecorded: "غياب — لا يوجد تسجيل", future: "لم يحن موعده",
};
const LEAVE: Record<string, string> = { annual: "اعتيادية", casual: "عارضة", sick: "مرضية", unpaid: "بدون أجر" };
export const attendanceTime = (iso: string | null) => iso
  ? new Date(iso).toLocaleTimeString("ar-EG", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" }) : "—";

export function MyAttendanceReport({ open, onOpenChange, days, month }: {
  open: boolean; onOpenChange: (open: boolean) => void; days: PortalDay[]; month: string;
}) {
  const title = new Date(month + "-01T12:00:00Z").toLocaleDateString("ar-EG", { month: "long", year: "numeric", timeZone: "Africa/Cairo" });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl overflow-hidden p-0">
        <DialogHeader className="border-b py-5 pl-5 pr-12 text-right sm:text-right">
          <DialogTitle>تقرير حضوري — {title}</DialogTitle>
          <DialogDescription>سجل الدخول والخروج وحالة كل يوم · بتوقيت القاهرة</DialogDescription>
        </DialogHeader>
        <div className="max-h-[65dvh] overflow-auto px-4 pb-4">
          <table className="w-full table-fixed text-right text-xs sm:text-sm">
            <thead className="sticky top-0 bg-card"><tr className="border-b text-muted-foreground">
              <th className="w-[25%] py-3 font-medium">اليوم</th><th className="w-[19%] font-medium">الدخول</th><th className="w-[19%] font-medium">الخروج</th><th className="w-[37%] font-medium">الحالة</th>
            </tr></thead>
            <tbody>{days.map((day) => (
              <tr key={day.date} className="border-b last:border-0">
                <td className="py-3 align-top"><span className="block font-medium">{new Date(day.date + "T12:00:00Z").toLocaleDateString("ar-EG", { weekday: "long", timeZone: "Africa/Cairo" })}</span><span className="num text-muted-foreground" dir="ltr">{day.date.slice(5)}</span></td>
                <td className="py-3 align-top" dir="ltr">{attendanceTime(day.checkIn)}</td>
                <td className="py-3 align-top" dir="ltr">{attendanceTime(day.checkOut)}</td>
                <td className="py-3 align-top"><span className={day.status === "absent" || day.status === "unrecorded" ? "text-destructive" : day.status === "present" || day.status === "off" ? "text-primary" : "text-foreground"}>{STATUS[day.status]}</span>
                  {day.status === "leave" && day.leaveType && <span className="block text-muted-foreground">{LEAVE[day.leaveType] ?? day.leaveType}</span>}
                  {day.holidayName && <span className="block text-muted-foreground">{day.holidayName}</span>}
                  {day.permissionMinutes > 0 && <span className="block text-primary">إذن معتمد: {day.permissionMinutes} دقيقة</span>}
                  {day.checkIn && !day.checkOut && <span className="block text-muted-foreground">لم يُسجل الانصراف</span>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}