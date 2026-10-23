import { describe, expect, it } from "vitest";
import { importDate, reviewEmployeeRows } from "../employee-import";

const validRow = {
  "كود الموظف": "312", "الاسم": "عماد عبد الناصر", "الوظيفة": "محاسب",
  "تاريخ التعيين": "2023-05-01", "الهاتف": "01000000000", "الرقم القومي": "29001010101010",
  "القسم": "الحسابات", "الفرع": "المقر", "الوردية": "صباحية",
  "الراتب الأساسي": 9500, "غير الخاضع": 5500, "الأجر التأميني": 7300,
  "الرقم التأميني": "123456", "الحساب البنكي": "1205232410010200",
};

describe("reviewEmployeeRows", () => {
  it("accepts a fully filled row", () => {
    const [r] = reviewEmployeeRows([validRow], new Set());
    expect(r!.error).toBeUndefined();
    expect(r!.employee?.code).toBe("312");
    expect(r!.employee?.base).toBe(9500);
    expect(r!.employee?.nonTaxable).toBe(5500);
    expect(r!.employee?.insuranceWage).toBe(7300);
    expect(r!.employee?.hireDate).toBe("2023-05-01");
  });

  it("maps alias headers (الكود / الإدارة / راتب شهري)", () => {
    const [r] = reviewEmployeeRows(
      [{ "الكود": "A-7", "الاسم": "أحمد", "الإدارة": "المبيعات", "راتب شهري": "4,500" }],
      new Set(),
    );
    expect(r!.error).toBeUndefined();
    expect(r!.employee?.code).toBe("A-7");
    expect(r!.employee?.department).toBe("المبيعات");
    expect(r!.employee?.base).toBe(4500);
  });

  it("rejects a missing code and a missing name", () => {
    const [noCode, noName] = reviewEmployeeRows(
      [{ "الاسم": "بدون كود" }, { "كود الموظف": "9" }],
      new Set(),
    );
    expect(noCode!.error).toBe("الكود مفقود");
    expect(noName!.error).toBe("الاسم مفقود");
  });

  it("rejects duplicate codes inside the file and codes already in the company", () => {
    const rows = reviewEmployeeRows(
      [{ "كود الموظف": "312", "الاسم": "أ" }, { "كود الموظف": "312", "الاسم": "ب" }, { "كود الموظف": "100", "الاسم": "ج" }],
      new Set(["100"]),
    );
    expect(rows[0]!.error).toBeUndefined();
    expect(rows[1]!.error).toBe("الكود مكرر داخل الملف");
    expect(rows[2]!.error).toBe("الكود مسجل مسبقًا في الشركة");
  });

  it("rejects negative or non-numeric salaries", () => {
    const [r] = reviewEmployeeRows([{ ...validRow, "الراتب الأساسي": "abc" }], new Set());
    expect(r!.error).toBe("راتب غير صالح — راجع أعمدة الرواتب");
  });

  it("rejects codes with Arabic letters or symbols", () => {
    const [r] = reviewEmployeeRows([{ "كود الموظف": "موظف١", "الاسم": "أ" }], new Set());
    expect(r!.error).toContain("أرقامًا أو حروفًا إنجليزية");
  });
});

describe("importDate", () => {
  it("converts Excel serial dates", () => {
    // 45413 = 2024-05-01
    expect(importDate(45413)).toBe("2024-05-01");
  });
  it("accepts ISO and DD/MM/YYYY", () => {
    expect(importDate("2024-05-01")).toBe("2024-05-01");
    expect(importDate("1/5/2024")).toBe("2024-05-01");
  });
  it("returns empty for garbage", () => {
    expect(importDate("قريبًا")).toBe("");
  });
});
