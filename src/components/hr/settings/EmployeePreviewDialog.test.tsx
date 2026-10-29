import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmployeePreviewDialog } from "./EmployeePreviewDialog";

vi.mock("@/hooks/use-me", () => ({ useMe: () => ({ data: { roles: ["admin"], isMaster: true } }) }));
vi.mock("@/hooks/use-subscription", () => ({ useSubscription: () => ({ has: () => true, isPending: false, isError: false }) }));
afterEach(cleanup);
describe("safe preview controls", () => {
  it("opens employee punching preview without executing a punch, then closes", () => {
    const close = vi.fn();
    render(<EmployeePreviewDialog staff={{ id: "employee-x", full_name: "موظف تجربة", roles: ["employee"], canApprove: false, screens: ["self:attendance", "self:requests"] }} onClose={close} />);
    fireEvent.click(screen.getByRole("button", { name: "معاينة البصمة" }));
    expect(screen.getByText("قبول البصمة الفعلية يظل خاضعًا لتفعيل الشركة وقاعدة الموقع الخاصة بالموظف.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "إنهاء المعاينة" }));
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("offers only selected services in navigation even when forbidden HR screen is selected", () => {
    render(<EmployeePreviewDialog staff={{ id: "employee-x", full_name: "موظف تجربة", roles: ["employee"], canApprove: false, screens: ["self:requests", "/employees"] }} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /^الشاشات والتقارير$/ }));
    expect(screen.getByRole("button", { name: "طلباتي وتقديم طلب جديد" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "دليل الموظفين وملفاتهم" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "معاينة البصمة" })).not.toBeInTheDocument();
  });
});