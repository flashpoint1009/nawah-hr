export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      attendance_month_locks: {
        Row: {
          id: string
          locked_at: string
          locked_by: string
          month_date: string
          tenant_id: string
        }
        Insert: {
          id?: string
          locked_at?: string
          locked_by: string
          month_date: string
          tenant_id?: string
        }
        Update: {
          id?: string
          locked_at?: string
          locked_by?: string
          month_date?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_month_locks_locked_by_fkey"
            columns: ["locked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_month_locks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_advance_installments: {
        Row: {
          advance_id: string
          amount: number
          due_month: string
          id: string
          installment_no: number
          payroll_run_id: string | null
          settled_at: string | null
          status: string
        }
        Insert: {
          advance_id: string
          amount: number
          due_month: string
          id?: string
          installment_no: number
          payroll_run_id?: string | null
          settled_at?: string | null
          status?: string
        }
        Update: {
          advance_id?: string
          amount?: number
          due_month?: string
          id?: string
          installment_no?: number
          payroll_run_id?: string | null
          settled_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_advance_installments_advance_id_fkey"
            columns: ["advance_id"]
            isOneToOne: false
            referencedRelation: "hr_advances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_advance_installments_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_advances: {
        Row: {
          created_at: string
          disbursed_at: string | null
          id: string
          installments_count: number
          status: string
          tenant_id: string
          total_amount: number
          user_id: string
        }
        Insert: {
          created_at?: string
          disbursed_at?: string | null
          id?: string
          installments_count: number
          status?: string
          tenant_id?: string
          total_amount: number
          user_id: string
        }
        Update: {
          created_at?: string
          disbursed_at?: string | null
          id?: string
          installments_count?: number
          status?: string
          tenant_id?: string
          total_amount?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_advances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_advances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_attendance: {
        Row: {
          check_in_at: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_out_at: string | null
          check_out_lat: number | null
          check_out_lng: number | null
          created_at: string
          date: string
          early_leave_minutes: number
          id: string
          late_minutes: number
          overtime_minutes: number
          source: string
          status: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          check_in_at?: string | null
          check_in_lat?: number | null
          check_in_lng?: number | null
          check_out_at?: string | null
          check_out_lat?: number | null
          check_out_lng?: number | null
          created_at?: string
          date: string
          early_leave_minutes?: number
          id?: string
          late_minutes?: number
          overtime_minutes?: number
          source?: string
          status?: string
          tenant_id?: string
          user_id: string
        }
        Update: {
          check_in_at?: string | null
          check_in_lat?: number | null
          check_in_lng?: number | null
          check_out_at?: string | null
          check_out_lat?: number | null
          check_out_lng?: number | null
          created_at?: string
          date?: string
          early_leave_minutes?: number
          id?: string
          late_minutes?: number
          overtime_minutes?: number
          source?: string
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_attendance_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_attendance_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_departments: {
        Row: {
          code: string | null
          created_at: string
          head_user_id: string | null
          id: string
          name: string
          parent_id: string | null
          tenant_id: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          head_user_id?: string | null
          id?: string
          name: string
          parent_id?: string | null
          tenant_id: string
        }
        Update: {
          code?: string | null
          created_at?: string
          head_user_id?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_departments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "hr_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_departments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_forgotten_punches: {
        Row: {
          adjusted_time: string
          created_at: string
          date: string
          id: string
          monthly_sequence: number
          notes: string | null
          penalty_days: number
          punch_type: string
          recorded_by: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          adjusted_time: string
          created_at?: string
          date: string
          id?: string
          monthly_sequence: number
          notes?: string | null
          penalty_days?: number
          punch_type: string
          recorded_by: string
          tenant_id?: string
          user_id: string
        }
        Update: {
          adjusted_time?: string
          created_at?: string
          date?: string
          id?: string
          monthly_sequence?: number
          notes?: string | null
          penalty_days?: number
          punch_type?: string
          recorded_by?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_forgotten_punches_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_forgotten_punches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_forgotten_punches_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_pay_plan_items: {
        Row: {
          amount: number
          id: string
          is_percent: boolean
          kind: string
          label: string
          plan_id: string
        }
        Insert: {
          amount?: number
          id?: string
          is_percent?: boolean
          kind: string
          label: string
          plan_id: string
        }
        Update: {
          amount?: number
          id?: string
          is_percent?: boolean
          kind?: string
          label?: string
          plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_pay_plan_items_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "hr_pay_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_pay_plans: {
        Row: {
          absence_deduction_multiplier: number
          attendance_exempt: boolean
          created_at: string
          heavy_late_enabled: boolean
          heavy_late_threshold_minutes: number
          heavy_late_unapproved_penalty: number
          id: string
          income_tax_enabled: boolean
          late_deduction_enabled: boolean
          late_deduction_multiplier: number
          late_permissions_per_month: number | null
          medical_insurance_enabled: boolean
          monthly_late_grace_minutes: number
          name: string
          overtime_after: boolean
          overtime_early: boolean
          overtime_night_rate: number
          overtime_rate: number
          pay_basis: string
          plan_no: number
          social_insurance_enabled: boolean
          tenant_id: string
        }
        Insert: {
          absence_deduction_multiplier?: number
          attendance_exempt?: boolean
          created_at?: string
          heavy_late_enabled?: boolean
          heavy_late_threshold_minutes?: number
          heavy_late_unapproved_penalty?: number
          id?: string
          income_tax_enabled?: boolean
          late_deduction_enabled?: boolean
          late_deduction_multiplier?: number
          late_permissions_per_month?: number | null
          medical_insurance_enabled?: boolean
          monthly_late_grace_minutes?: number
          name: string
          overtime_after?: boolean
          overtime_early?: boolean
          overtime_night_rate?: number
          overtime_rate?: number
          pay_basis?: string
          plan_no: number
          social_insurance_enabled?: boolean
          tenant_id?: string
        }
        Update: {
          absence_deduction_multiplier?: number
          attendance_exempt?: boolean
          created_at?: string
          heavy_late_enabled?: boolean
          heavy_late_threshold_minutes?: number
          heavy_late_unapproved_penalty?: number
          id?: string
          income_tax_enabled?: boolean
          late_deduction_enabled?: boolean
          late_deduction_multiplier?: number
          late_permissions_per_month?: number | null
          medical_insurance_enabled?: boolean
          monthly_late_grace_minutes?: number
          name?: string
          overtime_after?: boolean
          overtime_early?: boolean
          overtime_night_rate?: number
          overtime_rate?: number
          pay_basis?: string
          plan_no?: number
          social_insurance_enabled?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_pay_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_shifts: {
        Row: {
          created_at: string
          end_time: string
          grace_minutes: number
          id: string
          is_overnight: boolean
          name: string
          overtime_cap_time: string | null
          ramadan_end_time: string | null
          ramadan_start_time: string | null
          start_time: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          end_time: string
          grace_minutes?: number
          id?: string
          is_overnight?: boolean
          name: string
          overtime_cap_time?: string | null
          ramadan_end_time?: string | null
          ramadan_start_time?: string | null
          start_time: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          end_time?: string
          grace_minutes?: number
          id?: string
          is_overnight?: boolean
          name?: string
          overtime_cap_time?: string | null
          ramadan_end_time?: string | null
          ramadan_start_time?: string | null
          start_time?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_shifts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_sites: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          name: string
          radius_meters: number
          tenant_id: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
          radius_meters?: number
          tenant_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
          radius_meters?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_sites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_entries: {
        Row: {
          absence_deductions: number
          advance_deduction: number
          base_salary: number
          created_at: string
          emergency_fund: number
          gross_salary: number
          id: string
          income_tax: number
          late_deductions: number
          martyrs_fund: number
          net_salary: number
          non_taxable_salary: number
          overtime_earnings: number
          payroll_run_id: string
          social_insurance_comp: number
          social_insurance_emp: number
          user_id: string
        }
        Insert: {
          absence_deductions?: number
          advance_deduction?: number
          base_salary: number
          created_at?: string
          emergency_fund?: number
          gross_salary: number
          id?: string
          income_tax?: number
          late_deductions?: number
          martyrs_fund?: number
          net_salary: number
          non_taxable_salary: number
          overtime_earnings?: number
          payroll_run_id: string
          social_insurance_comp?: number
          social_insurance_emp?: number
          user_id: string
        }
        Update: {
          absence_deductions?: number
          advance_deduction?: number
          base_salary?: number
          created_at?: string
          emergency_fund?: number
          gross_salary?: number
          id?: string
          income_tax?: number
          late_deductions?: number
          martyrs_fund?: number
          net_salary?: number
          non_taxable_salary?: number
          overtime_earnings?: number
          payroll_run_id?: string
          social_insurance_comp?: number
          social_insurance_emp?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_entries_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          created_at: string
          created_by: string
          finalized_at: string | null
          id: string
          period_end: string
          period_start: string
          status: string
          tenant_id: string
          total_gross: number
          total_net: number
        }
        Insert: {
          created_at?: string
          created_by: string
          finalized_at?: string | null
          id?: string
          period_end: string
          period_start: string
          status?: string
          tenant_id?: string
          total_gross?: number
          total_net?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          finalized_at?: string | null
          id?: string
          period_end?: string
          period_start?: string
          status?: string
          tenant_id?: string
          total_gross?: number
          total_net?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          base_salary: number
          created_at: string
          department_id: string | null
          department_name: string | null
          education: string | null
          employee_code: string
          full_name: string
          hire_date: string
          hr_file_pending: boolean
          hr_hidden: boolean
          id: string
          insurance_number: string | null
          insurance_wage: number
          is_active: boolean
          job_title: string
          manager_id: string | null
          military_status: string | null
          national_id: string | null
          non_taxable_salary: number
          pay_basis: string
          pay_plan_id: string | null
          personal_email: string | null
          phone: string | null
          religion: string | null
          shift_id: string | null
          site_id: string | null
          social_status: string | null
          tenant_id: string
        }
        Insert: {
          base_salary?: number
          created_at?: string
          department_id?: string | null
          department_name?: string | null
          education?: string | null
          employee_code: string
          full_name: string
          hire_date: string
          hr_file_pending?: boolean
          hr_hidden?: boolean
          id: string
          insurance_number?: string | null
          insurance_wage?: number
          is_active?: boolean
          job_title: string
          manager_id?: string | null
          military_status?: string | null
          national_id?: string | null
          non_taxable_salary?: number
          pay_basis?: string
          pay_plan_id?: string | null
          personal_email?: string | null
          phone?: string | null
          religion?: string | null
          shift_id?: string | null
          site_id?: string | null
          social_status?: string | null
          tenant_id: string
        }
        Update: {
          base_salary?: number
          created_at?: string
          department_id?: string | null
          department_name?: string | null
          education?: string | null
          employee_code?: string
          full_name?: string
          hire_date?: string
          hr_file_pending?: boolean
          hr_hidden?: boolean
          id?: string
          insurance_number?: string | null
          insurance_wage?: number
          is_active?: boolean
          job_title?: string
          manager_id?: string | null
          military_status?: string | null
          national_id?: string | null
          non_taxable_salary?: number
          pay_basis?: string
          pay_plan_id?: string | null
          personal_email?: string | null
          phone?: string | null
          religion?: string | null
          shift_id?: string | null
          site_id?: string | null
          social_status?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "hr_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_pay_plan_id_fkey"
            columns: ["pay_plan_id"]
            isOneToOne: false
            referencedRelation: "hr_pay_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "hr_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      registered_devices: {
        Row: {
          approved_at: string | null
          created_at: string
          device_fingerprint: string
          device_model: string | null
          id: string
          status: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          approved_at?: string | null
          created_at?: string
          device_fingerprint: string
          device_model?: string | null
          id?: string
          status?: string
          tenant_id?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          created_at?: string
          device_fingerprint?: string
          device_model?: string | null
          id?: string
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "registered_devices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registered_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      current_tenant_id: { Args: never; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_hr: { Args: { _user_id: string }; Returns: boolean }
      payroll_run_published: { Args: { _run: string }; Returns: boolean }
      payroll_run_tenant: { Args: { _run: string }; Returns: string }
      user_in_payroll_run: {
        Args: { _run: string; _user: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "hr_manager"
        | "hr_clerk"
        | "manager"
        | "employee"
        | "developer"
        | "company_admin"
        | "hr"
        | "factory_clerk"
        | "supervisor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "admin",
        "hr_manager",
        "hr_clerk",
        "manager",
        "employee",
        "developer",
        "company_admin",
        "hr",
        "factory_clerk",
        "supervisor",
      ],
    },
  },
} as const
