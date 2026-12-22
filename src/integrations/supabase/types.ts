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
      account_provisioning: {
        Row: {
          email: string
          expires_at: string
          provisioned_by: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email: string
          expires_at?: string
          provisioned_by: string
          tenant_id: string
          user_id?: string
        }
        Update: {
          email?: string
          expires_at?: string
          provisioned_by?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_provisioning_provisioned_by_fkey"
            columns: ["provisioned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_provisioning_provisioned_by_fkey"
            columns: ["provisioned_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_provisioning_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_assistant_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          parts: NonNullable<Json>
          role: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          id?: string
          parts?: NonNullable<Json>
          role: string
          tenant_id?: string
          user_id?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          parts?: NonNullable<Json>
          role?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_assistant_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_month_locks: {
        Row: {
          id: string
          locked_at: string
          locked_by: string
          month_date: string
          tenant_id: string
        }
        ComputedFields: never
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
            foreignKeyName: "attendance_month_locks_locked_by_fkey"
            columns: ["locked_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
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
      demo_requests: {
        Row: {
          callback_at: string
          challenge: string | null
          city: string | null
          company_name: string
          contact_name: string
          contact_only: boolean
          created_at: string
          employee_count: number
          id: string
          job_title: string | null
          phone: string
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          callback_at: string
          challenge?: string | null
          city?: string | null
          company_name: string
          contact_name: string
          contact_only?: boolean
          created_at?: string
          employee_count: number
          id?: string
          job_title?: string | null
          phone: string
          source?: string
          status?: string
        }
        Update: {
          callback_at?: string
          challenge?: string | null
          city?: string | null
          company_name?: string
          contact_name?: string
          contact_only?: boolean
          created_at?: string
          employee_count?: number
          id?: string
          job_title?: string | null
          phone?: string
          source?: string
          status?: string
        }
        Relationships: []
      }
      dl_location_pings: {
        Row: {
          accuracy: number | null
          id: string
          latitude: number
          longitude: number
          recorded_at: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          id?: string
          latitude: number
          longitude: number
          recorded_at?: string
          tenant_id?: string
          user_id?: string
        }
        Update: {
          accuracy?: number | null
          id?: string
          latitude?: number
          longitude?: number
          recorded_at?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dl_location_pings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_location_pings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_location_pings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      dl_order_events: {
        Row: {
          actor_id: string | null
          courier_id: string | null
          created_at: string
          id: string
          latitude: number | null
          longitude: number | null
          note: string | null
          order_id: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          courier_id?: string | null
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          note?: string | null
          order_id: string
          status: string
          tenant_id: string
        }
        Update: {
          actor_id?: string | null
          courier_id?: string | null
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          note?: string | null
          order_id?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dl_order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "dl_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_order_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dl_orders: {
        Row: {
          address: string
          alt_phone: string | null
          area: string | null
          assigned_at: string | null
          cod_amount: number
          collected_amount: number | null
          courier_id: string | null
          courier_note: string | null
          created_at: string
          created_by: string | null
          customer_name: string
          delivered_at: string | null
          fail_reason: string | null
          id: string
          last_lat: number | null
          last_lng: number | null
          latitude: number | null
          longitude: number | null
          notes: string | null
          phone: string
          picked_at: string | null
          postponed_to: string | null
          proof_path: string | null
          ref: string | null
          scheduled_date: string
          seq: number
          settlement_id: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          alt_phone?: string | null
          area?: string | null
          assigned_at?: string | null
          cod_amount?: number
          collected_amount?: number | null
          courier_id?: string | null
          courier_note?: string | null
          created_at?: string
          created_by?: string | null
          customer_name: string
          delivered_at?: string | null
          fail_reason?: string | null
          id?: string
          last_lat?: number | null
          last_lng?: number | null
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          phone: string
          picked_at?: string | null
          postponed_to?: string | null
          proof_path?: string | null
          ref?: string | null
          scheduled_date?: string
          seq?: number
          settlement_id?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Update: {
          address?: string
          alt_phone?: string | null
          area?: string | null
          assigned_at?: string | null
          cod_amount?: number
          collected_amount?: number | null
          courier_id?: string | null
          courier_note?: string | null
          created_at?: string
          created_by?: string | null
          customer_name?: string
          delivered_at?: string | null
          fail_reason?: string | null
          id?: string
          last_lat?: number | null
          last_lng?: number | null
          latitude?: number | null
          longitude?: number | null
          notes?: string | null
          phone?: string
          picked_at?: string | null
          postponed_to?: string | null
          proof_path?: string | null
          ref?: string | null
          scheduled_date?: string
          seq?: number
          settlement_id?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dl_orders_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_orders_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_orders_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "dl_settlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      dl_settlements: {
        Row: {
          courier_id: string
          created_at: string
          difference: number
          expected_amount: number
          id: string
          notes: string | null
          orders_count: number
          received_amount: number
          returned_count: number
          settled_by: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          courier_id: string
          created_at?: string
          difference?: number
          expected_amount?: number
          id?: string
          notes?: string | null
          orders_count?: number
          received_amount?: number
          returned_count?: number
          settled_by: string
          tenant_id: string
        }
        Update: {
          courier_id?: string
          created_at?: string
          difference?: number
          expected_amount?: number
          id?: string
          notes?: string | null
          orders_count?: number
          received_amount?: number
          returned_count?: number
          settled_by?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dl_settlements_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_settlements_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_settlements_settled_by_fkey"
            columns: ["settled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_settlements_settled_by_fkey"
            columns: ["settled_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dl_settlements_tenant_id_fkey"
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
        ComputedFields: never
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
          opening_balance: boolean
          reference: string | null
          status: string
          tenant_id: string
          total_amount: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          disbursed_at?: string | null
          id?: string
          installments_count: number
          opening_balance?: boolean
          reference?: string | null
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
          opening_balance?: boolean
          reference?: string | null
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
          {
            foreignKeyName: "hr_advances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_attendance: {
        Row: {
          check_in_at: string | null
          check_in_lat: number | null
          check_in_lng: number | null
          check_in_selfie: string | null
          check_out_at: string | null
          check_out_lat: number | null
          check_out_lng: number | null
          check_out_selfie: string | null
          created_at: string
          date: string
          early_leave_minutes: number
          edit_reason: string | null
          edited_at: string | null
          edited_by: string | null
          id: string
          late_minutes: number
          offline_punch: boolean
          original_status: string | null
          overtime_minutes: number
          source: string
          status: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          check_in_at?: string | null
          check_in_lat?: number | null
          check_in_lng?: number | null
          check_in_selfie?: string | null
          check_out_at?: string | null
          check_out_lat?: number | null
          check_out_lng?: number | null
          check_out_selfie?: string | null
          created_at?: string
          date: string
          early_leave_minutes?: number
          edit_reason?: string | null
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          late_minutes?: number
          offline_punch?: boolean
          original_status?: string | null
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
          check_in_selfie?: string | null
          check_out_at?: string | null
          check_out_lat?: number | null
          check_out_lng?: number | null
          check_out_selfie?: string | null
          created_at?: string
          date?: string
          early_leave_minutes?: number
          edit_reason?: string | null
          edited_at?: string | null
          edited_by?: string | null
          id?: string
          late_minutes?: number
          offline_punch?: boolean
          original_status?: string | null
          overtime_minutes?: number
          source?: string
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_attendance_edited_by_fkey"
            columns: ["edited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_attendance_edited_by_fkey"
            columns: ["edited_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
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
          {
            foreignKeyName: "hr_attendance_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_attendance_capabilities: {
        Row: {
          gps_enabled: boolean
          selfie_enabled: boolean
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          gps_enabled?: boolean
          selfie_enabled?: boolean
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          gps_enabled?: boolean
          selfie_enabled?: boolean
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_attendance_capabilities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          row_id: string | null
          table_name: string
          tenant_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          row_id?: string | null
          table_name: string
          tenant_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          row_id?: string | null
          table_name?: string
          tenant_id?: string | null
        }
        Relationships: []
      }
      hr_clearance_requests: {
        Row: {
          created_at: string
          id: string
          last_working_day: string
          reason: string | null
          status: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_working_day: string
          reason?: string | null
          status?: string
          tenant_id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_working_day?: string
          reason?: string | null
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_clearance_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_clearance_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_clearance_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_clearance_steps: {
        Row: {
          decided_at: string | null
          decided_by: string | null
          id: string
          notes: string | null
          request_id: string
          status: string
          step_key: string
          step_order: number
        }
        ComputedFields: never
        Insert: {
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          notes?: string | null
          request_id: string
          status?: string
          step_key: string
          step_order: number
        }
        Update: {
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          notes?: string | null
          request_id?: string
          status?: string
          step_key?: string
          step_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "hr_clearance_steps_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_clearance_steps_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_clearance_steps_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "hr_clearance_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_company_screens: {
        Row: {
          blocked: string[]
          tenant_id: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          blocked?: string[]
          tenant_id: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          blocked?: string[]
          tenant_id?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_company_screens_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_company_setup: {
        Row: {
          draft: NonNullable<Json>
          revision: number
          status: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          draft?: NonNullable<Json>
          revision?: number
          status?: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          draft?: NonNullable<Json>
          revision?: number
          status?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_company_setup_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_company_setup_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_company_setup_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_custody: {
        Row: {
          created_at: string
          created_by: string | null
          handed_at: string
          id: string
          item: string
          notes: string | null
          returned_at: string | null
          serial: string | null
          tenant_id: string
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          handed_at?: string
          id?: string
          item: string
          notes?: string | null
          returned_at?: string | null
          serial?: string | null
          tenant_id: string
          user_id: string
          value?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          handed_at?: string
          id?: string
          item?: string
          notes?: string | null
          returned_at?: string | null
          serial?: string | null
          tenant_id?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "hr_custody_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_custody_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_custody_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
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
          work_policy_id: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          head_user_id?: string | null
          id?: string
          name: string
          parent_id?: string | null
          tenant_id: string
          work_policy_id?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string
          head_user_id?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          tenant_id?: string
          work_policy_id?: string | null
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
          {
            foreignKeyName: "hr_departments_work_policy_id_fkey"
            columns: ["work_policy_id"]
            isOneToOne: false
            referencedRelation: "hr_work_policies"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_device_status: {
        Row: {
          app_visible: boolean
          battery_pct: number | null
          charging: boolean | null
          last_seen: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_visible?: boolean
          battery_pct?: number | null
          charging?: boolean | null
          last_seen?: string
          tenant_id: string
          user_id: string
        }
        Update: {
          app_visible?: boolean
          battery_pct?: number | null
          charging?: boolean | null
          last_seen?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_device_status_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_device_status_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_device_status_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_devices: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          serial: string
          site_id: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          serial: string
          site_id?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          serial?: string
          site_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_devices_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_devices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_emergency_overrides: {
        Row: {
          created_at: string
          day: string
          granted_by: string
          id: string
          kind: string
          reason: string
          revoked_at: string | null
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day?: string
          granted_by: string
          id?: string
          kind: string
          reason: string
          revoked_at?: string | null
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          granted_by?: string
          id?: string
          kind?: string
          reason?: string
          revoked_at?: string | null
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_emergency_overrides_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_emergency_overrides_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_emergency_overrides_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_emergency_overrides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_emergency_overrides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_employee_documents: {
        Row: {
          created_at: string
          doc_type: string
          expires_on: string | null
          file_name: string
          file_path: string
          id: string
          mime_type: string | null
          notes: string | null
          size_bytes: number | null
          tenant_id: string
          uploaded_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doc_type: string
          expires_on?: string | null
          file_name: string
          file_path: string
          id?: string
          mime_type?: string | null
          notes?: string | null
          size_bytes?: number | null
          tenant_id: string
          uploaded_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          doc_type?: string
          expires_on?: string | null
          file_name?: string
          file_path?: string
          id?: string
          mime_type?: string | null
          notes?: string | null
          size_bytes?: number | null
          tenant_id?: string
          uploaded_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_employee_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_documents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employee_documents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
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
        ComputedFields: never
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
            foreignKeyName: "hr_forgotten_punches_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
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
          {
            foreignKeyName: "hr_forgotten_punches_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_hiring_checklist: {
        Row: {
          id: string
          item_key: string
          notes: string | null
          received: boolean
          received_at: string
          tenant_id: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          item_key: string
          notes?: string | null
          received?: boolean
          received_at?: string
          tenant_id: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          id?: string
          item_key?: string
          notes?: string | null
          received?: boolean
          received_at?: string
          tenant_id?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_hiring_checklist_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_hiring_checklist_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_hiring_checklist_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_leave_requests: {
        Row: {
          created_at: string
          days: number
          decided_at: string | null
          decided_by: string | null
          end_date: string
          id: string
          leave_type: string
          paid_days: number
          reason: string | null
          start_date: string
          status: string
          tenant_id: string
          unpaid_days: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days?: number
          decided_at?: string | null
          decided_by?: string | null
          end_date: string
          id?: string
          leave_type: string
          paid_days?: number
          reason?: string | null
          start_date: string
          status?: string
          tenant_id?: string
          unpaid_days?: number
          user_id: string
        }
        Update: {
          created_at?: string
          days?: number
          decided_at?: string | null
          decided_by?: string | null
          end_date?: string
          id?: string
          leave_type?: string
          paid_days?: number
          reason?: string | null
          start_date?: string
          status?: string
          tenant_id?: string
          unpaid_days?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_leave_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_leave_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_leave_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_leave_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_leave_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_master_account: {
        Row: {
          created_at: string
          singleton: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          singleton?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          singleton?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_master_account_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_master_account_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_master_scope: {
        Row: {
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          tenant_id: string
          user_id: string
        }
        Update: {
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_master_scope_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_master_scope_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_master_scope_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_menu_layouts: {
        Row: {
          id: string
          sections: NonNullable<Json>
          tenant_id: string
          updated_at: string
          updated_by: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          sections: NonNullable<Json>
          tenant_id: string
          updated_at?: string
          updated_by: string
          user_id?: string | null
        }
        Update: {
          id?: string
          sections?: NonNullable<Json>
          tenant_id?: string
          updated_at?: string
          updated_by?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_menu_layouts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_menu_layouts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_menu_layouts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_menu_layouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_menu_layouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_notification_rules: {
        Row: {
          enabled: boolean
          extra_recipient_id: string | null
          id: string
          kind: string
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          extra_recipient_id?: string | null
          id?: string
          kind: string
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          extra_recipient_id?: string | null
          id?: string
          kind?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_notification_rules_extra_recipient_id_fkey"
            columns: ["extra_recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_notification_rules_extra_recipient_id_fkey"
            columns: ["extra_recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_notification_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_notification_rules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_notification_rules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_notifications: {
        Row: {
          audience: string
          body: string | null
          created_at: string
          id: string
          is_read: boolean
          kind: string
          payroll_run_id: string | null
          pushed_at: string | null
          recipient_id: string | null
          ref_user_id: string | null
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          kind: string
          payroll_run_id?: string | null
          pushed_at?: string | null
          recipient_id?: string | null
          ref_user_id?: string | null
          tenant_id: string
          title: string
        }
        Update: {
          audience?: string
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          kind?: string
          payroll_run_id?: string | null
          pushed_at?: string | null
          recipient_id?: string | null
          ref_user_id?: string | null
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_notifications_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_notifications_ref_user_id_fkey"
            columns: ["ref_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_notifications_ref_user_id_fkey"
            columns: ["ref_user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_official_holidays: {
        Row: {
          approved_at: string
          approved_by: string | null
          created_at: string
          holiday_date: string
          id: string
          name: string
          official_date: string | null
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by?: string | null
          created_at?: string
          holiday_date: string
          id?: string
          name: string
          official_date?: string | null
          tenant_id?: string
        }
        Update: {
          approved_at?: string
          approved_by?: string | null
          created_at?: string
          holiday_date?: string
          id?: string
          name?: string
          official_date?: string | null
          tenant_id?: string
        }
        Relationships: []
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
        ComputedFields: never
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
          annual_borrow_limit: number | null
          annual_eligibility_months: number | null
          annual_max_days_per_request: number | null
          annual_min_days_per_request: number | null
          annual_monthly_accrual: number | null
          annual_monthly_limit: number | null
          annual_notice_days: number | null
          attendance_exempt: boolean
          casual_auto_approve: boolean | null
          casual_max_consecutive: number | null
          casual_max_per_year: number | null
          created_at: string
          default_shift_id: string | null
          early_leave_mode: string | null
          forgotten_punch_penalty_days: number | null
          free_forgotten_punches: number | null
          heavy_late_enabled: boolean
          heavy_late_threshold_minutes: number
          heavy_late_unapproved_penalty: number
          id: string
          income_tax_enabled: boolean
          late_deduction_enabled: boolean
          late_deduction_method: string | null
          late_deduction_multiplier: number
          late_grace_mode: string | null
          late_monthly_grace_minutes: number | null
          late_permissions_per_month: number | null
          late_tiers: Json | null
          medical_insurance_amount: number
          medical_insurance_enabled: boolean
          medical_insurance_is_percent: boolean
          monthly_late_grace_minutes: number
          name: string
          overtime_after: boolean
          overtime_early: boolean
          overtime_night_rate: number
          overtime_rate: number
          overtime_rest_rate: number
          pay_basis: string
          plan_no: number
          social_insurance_enabled: boolean
          tenant_id: string
          unrecorded_day_unpaid: boolean | null
          weekend_days: number[] | null
        }
        ComputedFields: never
        Insert: {
          absence_deduction_multiplier?: number
          annual_borrow_limit?: number | null
          annual_eligibility_months?: number | null
          annual_max_days_per_request?: number | null
          annual_min_days_per_request?: number | null
          annual_monthly_accrual?: number | null
          annual_monthly_limit?: number | null
          annual_notice_days?: number | null
          attendance_exempt?: boolean
          casual_auto_approve?: boolean | null
          casual_max_consecutive?: number | null
          casual_max_per_year?: number | null
          created_at?: string
          default_shift_id?: string | null
          early_leave_mode?: string | null
          forgotten_punch_penalty_days?: number | null
          free_forgotten_punches?: number | null
          heavy_late_enabled?: boolean
          heavy_late_threshold_minutes?: number
          heavy_late_unapproved_penalty?: number
          id?: string
          income_tax_enabled?: boolean
          late_deduction_enabled?: boolean
          late_deduction_method?: string | null
          late_deduction_multiplier?: number
          late_grace_mode?: string | null
          late_monthly_grace_minutes?: number | null
          late_permissions_per_month?: number | null
          late_tiers?: Json | null
          medical_insurance_amount?: number
          medical_insurance_enabled?: boolean
          medical_insurance_is_percent?: boolean
          monthly_late_grace_minutes?: number
          name: string
          overtime_after?: boolean
          overtime_early?: boolean
          overtime_night_rate?: number
          overtime_rate?: number
          overtime_rest_rate?: number
          pay_basis?: string
          plan_no: number
          social_insurance_enabled?: boolean
          tenant_id?: string
          unrecorded_day_unpaid?: boolean | null
          weekend_days?: number[] | null
        }
        Update: {
          absence_deduction_multiplier?: number
          annual_borrow_limit?: number | null
          annual_eligibility_months?: number | null
          annual_max_days_per_request?: number | null
          annual_min_days_per_request?: number | null
          annual_monthly_accrual?: number | null
          annual_monthly_limit?: number | null
          annual_notice_days?: number | null
          attendance_exempt?: boolean
          casual_auto_approve?: boolean | null
          casual_max_consecutive?: number | null
          casual_max_per_year?: number | null
          created_at?: string
          default_shift_id?: string | null
          early_leave_mode?: string | null
          forgotten_punch_penalty_days?: number | null
          free_forgotten_punches?: number | null
          heavy_late_enabled?: boolean
          heavy_late_threshold_minutes?: number
          heavy_late_unapproved_penalty?: number
          id?: string
          income_tax_enabled?: boolean
          late_deduction_enabled?: boolean
          late_deduction_method?: string | null
          late_deduction_multiplier?: number
          late_grace_mode?: string | null
          late_monthly_grace_minutes?: number | null
          late_permissions_per_month?: number | null
          late_tiers?: Json | null
          medical_insurance_amount?: number
          medical_insurance_enabled?: boolean
          medical_insurance_is_percent?: boolean
          monthly_late_grace_minutes?: number
          name?: string
          overtime_after?: boolean
          overtime_early?: boolean
          overtime_night_rate?: number
          overtime_rate?: number
          overtime_rest_rate?: number
          pay_basis?: string
          plan_no?: number
          social_insurance_enabled?: boolean
          tenant_id?: string
          unrecorded_day_unpaid?: boolean | null
          weekend_days?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_pay_plans_default_shift_id_fkey"
            columns: ["default_shift_id"]
            isOneToOne: false
            referencedRelation: "hr_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_pay_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_pending_punches: {
        Row: {
          check_in: string
          check_out: string | null
          created_at: string
          date: string
          employee_code: string
          id: string
          imported_by: string | null
          punches: number
          source_file: string | null
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          check_in: string
          check_out?: string | null
          created_at?: string
          date: string
          employee_code: string
          id?: string
          imported_by?: string | null
          punches?: number
          source_file?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          check_in?: string
          check_out?: string | null
          created_at?: string
          date?: string
          employee_code?: string
          id?: string
          imported_by?: string | null
          punches?: number
          source_file?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_pending_punches_imported_by_fkey"
            columns: ["imported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_pending_punches_imported_by_fkey"
            columns: ["imported_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_pending_punches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_punch_rules: {
        Row: {
          mode: string
          site_id: string | null
          tenant_id: string
          updated_at: string
          updated_by: string | null
          user_id: string
          zone_lat: number | null
          zone_lng: number | null
          zone_radius_m: number | null
        }
        ComputedFields: never
        Insert: {
          mode?: string
          site_id?: string | null
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
          zone_lat?: number | null
          zone_lng?: number | null
          zone_radius_m?: number | null
        }
        Update: {
          mode?: string
          site_id?: string | null
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
          zone_lat?: number | null
          zone_lng?: number | null
          zone_radius_m?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_punch_rules_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "hr_sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_punch_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_punch_rules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_punch_rules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_punch_rules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_punch_rules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          kind: string
          minutes: number
          reason: string | null
          request_date: string
          status: string
          tenant_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind: string
          minutes: number
          reason?: string | null
          request_date: string
          status?: string
          tenant_id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind?: string
          minutes?: number
          reason?: string | null
          request_date?: string
          status?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_saved_reports: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          created_by: string
          id: string
          name: string
          report_type: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          id?: string
          name: string
          report_type: string
          tenant_id?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          report_type?: string
          tenant_id?: string
        }
        Relationships: []
      }
      hr_screen_access: {
        Row: {
          screens: string[]
          tenant_id: string
          updated_at: string
          updated_by: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          screens?: string[]
          tenant_id: string
          updated_at?: string
          updated_by: string
          user_id: string
        }
        Update: {
          screens?: string[]
          tenant_id?: string
          updated_at?: string
          updated_by?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_screen_access_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_screen_access_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_screen_access_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles_access"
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
        ComputedFields: never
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
          address: string | null
          code: string
          created_at: string
          default_pay_plan_id: string | null
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          mobile_attendance_method: string | null
          name: string
          radius_meters: number
          tenant_id: string
          work_policy_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          code: string
          created_at?: string
          default_pay_plan_id?: string | null
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          mobile_attendance_method?: string | null
          name: string
          radius_meters?: number
          tenant_id: string
          work_policy_id?: string | null
        }
        Update: {
          address?: string | null
          code?: string
          created_at?: string
          default_pay_plan_id?: string | null
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          mobile_attendance_method?: string | null
          name?: string
          radius_meters?: number
          tenant_id?: string
          work_policy_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hr_sites_default_pay_plan_id_fkey"
            columns: ["default_pay_plan_id"]
            isOneToOne: false
            referencedRelation: "hr_pay_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_sites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_sites_work_policy_id_fkey"
            columns: ["work_policy_id"]
            isOneToOne: false
            referencedRelation: "hr_work_policies"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_work_policies: {
        Row: {
          annual_borrow_limit: number
          annual_eligibility_months: number
          annual_max_days_per_request: number
          annual_min_days_per_request: number
          annual_monthly_accrual: number
          annual_monthly_limit: number
          annual_notice_days: number
          casual_auto_approve: boolean
          casual_max_consecutive: number
          casual_max_per_year: number
          created_at: string
          default_shift_id: string | null
          early_leave_mode: string
          forgotten_punch_penalty_days: number
          free_forgotten_punches: number
          id: string
          late_deduction_method: string
          late_grace_mode: string
          late_monthly_grace_minutes: number
          late_tiers: NonNullable<Json>
          name: string
          tenant_id: string
          unrecorded_day_unpaid: boolean
          updated_at: string
          weekend_days: number[]
        }
        ComputedFields: never
        Insert: {
          annual_borrow_limit?: number
          annual_eligibility_months?: number
          annual_max_days_per_request?: number
          annual_min_days_per_request?: number
          annual_monthly_accrual?: number
          annual_monthly_limit?: number
          annual_notice_days?: number
          casual_auto_approve?: boolean
          casual_max_consecutive?: number
          casual_max_per_year?: number
          created_at?: string
          default_shift_id?: string | null
          early_leave_mode?: string
          forgotten_punch_penalty_days?: number
          free_forgotten_punches?: number
          id?: string
          late_deduction_method?: string
          late_grace_mode?: string
          late_monthly_grace_minutes?: number
          late_tiers?: NonNullable<Json>
          name: string
          tenant_id: string
          unrecorded_day_unpaid?: boolean
          updated_at?: string
          weekend_days?: number[]
        }
        Update: {
          annual_borrow_limit?: number
          annual_eligibility_months?: number
          annual_max_days_per_request?: number
          annual_min_days_per_request?: number
          annual_monthly_accrual?: number
          annual_monthly_limit?: number
          annual_notice_days?: number
          casual_auto_approve?: boolean
          casual_max_consecutive?: number
          casual_max_per_year?: number
          created_at?: string
          default_shift_id?: string | null
          early_leave_mode?: string
          forgotten_punch_penalty_days?: number
          free_forgotten_punches?: number
          id?: string
          late_deduction_method?: string
          late_grace_mode?: string
          late_monthly_grace_minutes?: number
          late_tiers?: NonNullable<Json>
          name?: string
          tenant_id?: string
          unrecorded_day_unpaid?: boolean
          updated_at?: string
          weekend_days?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "hr_work_policies_default_shift_id_fkey"
            columns: ["default_shift_id"]
            isOneToOne: false
            referencedRelation: "hr_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_work_policies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      op_collections: {
        Row: {
          amount: number
          created_at: string
          id: string
          order_id: string
          receipt: string
          rep_id: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          order_id: string
          receipt: string
          rep_id: string
          tenant_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          order_id?: string
          receipt?: string
          rep_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_collections_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "op_sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_collections_rep_id_fkey"
            columns: ["rep_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_collections_rep_id_fkey"
            columns: ["rep_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_collections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      op_commission_plans: {
        Row: {
          config: NonNullable<Json>
          model: string
          tenant_id: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          model: string
          tenant_id: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          config?: NonNullable<Json>
          model?: string
          tenant_id?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_commission_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_commission_plans_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_commission_plans_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      op_customers: {
        Row: {
          address: string
          created_at: string
          id: string
          lat: number | null
          lng: number | null
          name: string
          phone: string
          rep_id: string
          route_name: string
          tenant_id: string
          visit_days: number[]
        }
        ComputedFields: never
        Insert: {
          address?: string
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          phone?: string
          rep_id: string
          route_name?: string
          tenant_id: string
          visit_days?: number[]
        }
        Update: {
          address?: string
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          phone?: string
          rep_id?: string
          route_name?: string
          tenant_id?: string
          visit_days?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "op_customers_rep_id_fkey"
            columns: ["rep_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_customers_rep_id_fkey"
            columns: ["rep_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      op_form_requests: {
        Row: {
          answers: NonNullable<Json>
          approvers: string[]
          created_at: string
          decisions: NonNullable<Json>
          fields: NonNullable<Json>
          form_id: string
          id: string
          status: string
          step: number
          tenant_id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers: NonNullable<Json>
          approvers: string[]
          created_at?: string
          decisions?: NonNullable<Json>
          fields: NonNullable<Json>
          form_id: string
          id?: string
          status?: string
          step?: number
          tenant_id: string
          title: string
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          approvers?: string[]
          created_at?: string
          decisions?: NonNullable<Json>
          fields?: NonNullable<Json>
          form_id?: string
          id?: string
          status?: string
          step?: number
          tenant_id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_form_requests_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "op_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_form_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_form_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_form_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      op_forms: {
        Row: {
          approvers: string[]
          created_at: string
          created_by: string
          fields: NonNullable<Json>
          id: string
          published: boolean
          tenant_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          approvers?: string[]
          created_at?: string
          created_by: string
          fields?: NonNullable<Json>
          id?: string
          published?: boolean
          tenant_id: string
          title: string
        }
        Update: {
          approvers?: string[]
          created_at?: string
          created_by?: string
          fields?: NonNullable<Json>
          id?: string
          published?: boolean
          tenant_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_forms_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      op_products: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          tenant_id: string
          unit: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          tenant_id: string
          unit?: string
          unit_price: number
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          tenant_id?: string
          unit?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "op_products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      op_sales_orders: {
        Row: {
          created_at: string
          customer_id: string
          delivered_at: string | null
          id: string
          items: NonNullable<Json>
          order_date: string
          receiver_name: string
          rep_id: string
          signature_path: string | null
          status: string
          tenant_id: string
          total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          delivered_at?: string | null
          id?: string
          items: NonNullable<Json>
          order_date?: string
          receiver_name?: string
          rep_id: string
          signature_path?: string | null
          status?: string
          tenant_id: string
          total: number
        }
        Update: {
          created_at?: string
          customer_id?: string
          delivered_at?: string | null
          id?: string
          items?: NonNullable<Json>
          order_date?: string
          receiver_name?: string
          rep_id?: string
          signature_path?: string | null
          status?: string
          tenant_id?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "op_sales_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "op_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_sales_orders_rep_id_fkey"
            columns: ["rep_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_sales_orders_rep_id_fkey"
            columns: ["rep_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_sales_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      op_stock_balances: {
        Row: {
          product_id: string
          quantity: number
          reserved: number
          tenant_id: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          product_id: string
          quantity?: number
          reserved?: number
          tenant_id: string
          warehouse_id: string
        }
        Update: {
          product_id?: string
          quantity?: number
          reserved?: number
          tenant_id?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_stock_balances_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "op_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_stock_balances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_stock_balances_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "op_warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      op_stock_movements: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          kind: string
          order_id: string | null
          product_id: string
          quantity_delta: number
          reason: string
          reserved_delta: number
          tenant_id: string
          transfer_id: string | null
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          kind: string
          order_id?: string | null
          product_id: string
          quantity_delta?: number
          reason: string
          reserved_delta?: number
          tenant_id: string
          transfer_id?: string | null
          warehouse_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          kind?: string
          order_id?: string | null
          product_id?: string
          quantity_delta?: number
          reason?: string
          reserved_delta?: number
          tenant_id?: string
          transfer_id?: string | null
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_stock_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_stock_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_stock_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "op_sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "op_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_stock_movements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_stock_movements_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "op_warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      op_task_limits: {
        Row: {
          daily_max: number
          daily_min: number
          tenant_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          daily_max?: number
          daily_min?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          daily_max?: number
          daily_min?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_task_limits_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      op_tasks: {
        Row: {
          assignee_id: string
          created_at: string
          created_by: string
          description: string
          due_date: string
          id: string
          notes: string
          priority: string
          proof_required: boolean
          proof_url: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id: string
          created_at?: string
          created_by: string
          description?: string
          due_date: string
          id?: string
          notes?: string
          priority?: string
          proof_required?: boolean
          proof_url?: string | null
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string
          created_at?: string
          created_by?: string
          description?: string
          due_date?: string
          id?: string
          notes?: string
          priority?: string
          proof_required?: boolean
          proof_url?: string | null
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_tasks_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_tasks_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_tasks_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      op_visits: {
        Row: {
          created_at: string
          customer_id: string
          ended_at: string | null
          id: string
          notes: string
          outcome: string
          rep_id: string
          start_lat: number | null
          start_lng: number | null
          started_at: string | null
          status: string
          tenant_id: string
          visit_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          ended_at?: string | null
          id?: string
          notes?: string
          outcome?: string
          rep_id: string
          start_lat?: number | null
          start_lng?: number | null
          started_at?: string | null
          status?: string
          tenant_id: string
          visit_date: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          ended_at?: string | null
          id?: string
          notes?: string
          outcome?: string
          rep_id?: string
          start_lat?: number | null
          start_lng?: number | null
          started_at?: string | null
          status?: string
          tenant_id?: string
          visit_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_visits_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "op_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_visits_rep_id_fkey"
            columns: ["rep_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_visits_rep_id_fkey"
            columns: ["rep_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "op_visits_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      op_warehouses: {
        Row: {
          address: string
          created_at: string
          id: string
          name: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          created_at?: string
          id?: string
          name: string
          tenant_id: string
        }
        Update: {
          address?: string
          created_at?: string
          id?: string
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "op_warehouses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      payroll_entries: {
        Row: {
          absence_deductions: number
          absent_days: number
          advance_deduction: number
          base_salary: number
          bonuses: number
          created_at: string
          early_leave_minutes: number
          emergency_fund: number
          gross_salary: number
          id: string
          income_tax: number
          late_deductions: number
          late_minutes: number
          leave_days: number
          martyrs_fund: number
          medical_insurance: number
          net_salary: number
          non_taxable_salary: number
          other_deductions: number
          overtime_earnings: number
          overtime_minutes: number
          paid_days: number
          payroll_run_id: string
          penalty_deductions: number
          purchases_deduction: number
          social_insurance_comp: number
          social_insurance_emp: number
          unpaid_days: number
          user_id: string
          worked_days: number
        }
        ComputedFields: never
        Insert: {
          absence_deductions?: number
          absent_days?: number
          advance_deduction?: number
          base_salary: number
          bonuses?: number
          created_at?: string
          early_leave_minutes?: number
          emergency_fund?: number
          gross_salary: number
          id?: string
          income_tax?: number
          late_deductions?: number
          late_minutes?: number
          leave_days?: number
          martyrs_fund?: number
          medical_insurance?: number
          net_salary: number
          non_taxable_salary: number
          other_deductions?: number
          overtime_earnings?: number
          overtime_minutes?: number
          paid_days?: number
          payroll_run_id: string
          penalty_deductions?: number
          purchases_deduction?: number
          social_insurance_comp?: number
          social_insurance_emp?: number
          unpaid_days?: number
          user_id: string
          worked_days?: number
        }
        Update: {
          absence_deductions?: number
          absent_days?: number
          advance_deduction?: number
          base_salary?: number
          bonuses?: number
          created_at?: string
          early_leave_minutes?: number
          emergency_fund?: number
          gross_salary?: number
          id?: string
          income_tax?: number
          late_deductions?: number
          late_minutes?: number
          leave_days?: number
          martyrs_fund?: number
          medical_insurance?: number
          net_salary?: number
          non_taxable_salary?: number
          other_deductions?: number
          overtime_earnings?: number
          overtime_minutes?: number
          paid_days?: number
          payroll_run_id?: string
          penalty_deductions?: number
          purchases_deduction?: number
          social_insurance_comp?: number
          social_insurance_emp?: number
          unpaid_days?: number
          user_id?: string
          worked_days?: number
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
          {
            foreignKeyName: "payroll_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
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
        ComputedFields: never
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
            foreignKeyName: "payroll_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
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
      payroll_settings: {
        Row: {
          activity_attendance_min: number
          annual_borrow_limit: number
          attendance_start_date: string | null
          annual_eligibility_months: number
          annual_max_days_per_request: number
          annual_min_days_per_request: number
          annual_monthly_accrual: number
          annual_monthly_limit: number
          annual_notice_days: number
          attendance_start_date: string | null
          casual_auto_approve: boolean
          casual_max_consecutive: number
          casual_max_per_year: number
          cycle_start_day: number
          default_shift_id: string | null
          early_leave_mode: string
          forgotten_punch_penalty_days: number
          free_forgotten_punches: number
          gps_attendance_enabled: boolean
          late_deduction_method: string
          late_grace_mode: string
          late_monthly_grace_minutes: number
          late_tiers: NonNullable<Json>
          mobile_attendance_method: string | null
          salary_day_divisor: number
          tenant_id: string
          trusted_device_required: boolean
          unrecorded_day_unpaid: boolean
          updated_at: string
          updated_by: string | null
          weekend_days: number[]
          work_hours_per_day: number
        }
        ComputedFields: never
        Insert: {
          activity_attendance_min?: number
          annual_borrow_limit?: number
          attendance_start_date?: string | null
          annual_eligibility_months?: number
          annual_max_days_per_request?: number
          annual_min_days_per_request?: number
          annual_monthly_accrual?: number
          annual_monthly_limit?: number
          annual_notice_days?: number
          attendance_start_date?: string | null
          casual_auto_approve?: boolean
          casual_max_consecutive?: number
          casual_max_per_year?: number
          cycle_start_day?: number
          default_shift_id?: string | null
          early_leave_mode?: string
          forgotten_punch_penalty_days?: number
          free_forgotten_punches?: number
          gps_attendance_enabled?: boolean
          late_deduction_method?: string
          late_grace_mode?: string
          late_monthly_grace_minutes?: number
          late_tiers?: NonNullable<Json>
          mobile_attendance_method?: string | null
          salary_day_divisor?: number
          tenant_id: string
          trusted_device_required?: boolean
          unrecorded_day_unpaid?: boolean
          updated_at?: string
          updated_by?: string | null
          weekend_days?: number[]
          work_hours_per_day?: number
        }
        Update: {
          activity_attendance_min?: number
          annual_borrow_limit?: number
          attendance_start_date?: string | null
          annual_eligibility_months?: number
          annual_max_days_per_request?: number
          annual_min_days_per_request?: number
          annual_monthly_accrual?: number
          annual_monthly_limit?: number
          annual_notice_days?: number
          attendance_start_date?: string | null
          casual_auto_approve?: boolean
          casual_max_consecutive?: number
          casual_max_per_year?: number
          cycle_start_day?: number
          default_shift_id?: string | null
          early_leave_mode?: string
          forgotten_punch_penalty_days?: number
          free_forgotten_punches?: number
          gps_attendance_enabled?: boolean
          late_deduction_method?: string
          late_grace_mode?: string
          late_monthly_grace_minutes?: number
          late_tiers?: NonNullable<Json>
          mobile_attendance_method?: string | null
          salary_day_divisor?: number
          tenant_id?: string
          trusted_device_required?: boolean
          unrecorded_day_unpaid?: boolean
          updated_at?: string
          updated_by?: string | null
          weekend_days?: number[]
          work_hours_per_day?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_settings_default_shift_id_fkey"
            columns: ["default_shift_id"]
            isOneToOne: false
            referencedRelation: "hr_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          bank_account: string | null
          base_salary: number
          contract_end: string | null
          contract_start: string | null
          contract_type: string | null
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
          probation_end: string | null
          religion: string | null
          shift_id: string | null
          site_id: string | null
          social_status: string | null
          tenant_id: string
          work_policy_id: string | null
        }
        ComputedFields: never
        Insert: {
          bank_account?: string | null
          base_salary?: number
          contract_end?: string | null
          contract_start?: string | null
          contract_type?: string | null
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
          probation_end?: string | null
          religion?: string | null
          shift_id?: string | null
          site_id?: string | null
          social_status?: string | null
          tenant_id: string
          work_policy_id?: string | null
        }
        Update: {
          bank_account?: string | null
          base_salary?: number
          contract_end?: string | null
          contract_start?: string | null
          contract_type?: string | null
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
          probation_end?: string | null
          religion?: string | null
          shift_id?: string | null
          site_id?: string | null
          social_status?: string | null
          tenant_id?: string
          work_policy_id?: string | null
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
            foreignKeyName: "profiles_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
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
          {
            foreignKeyName: "profiles_work_policy_id_fkey"
            columns: ["work_policy_id"]
            isOneToOne: false
            referencedRelation: "hr_work_policies"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          tenant_id: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          tenant_id: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          tenant_id?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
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
        ComputedFields: never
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
          {
            foreignKeyName: "registered_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          created_at: string
          features: string[]
          id: string
          max_employees: number
          name: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          features?: string[]
          id?: string
          max_employees: number
          name: string
          sort?: number
        }
        Update: {
          created_at?: string
          features?: string[]
          id?: string
          max_employees?: number
          name?: string
          sort?: number
        }
        Relationships: []
      }
      tenant_subscriptions: {
        Row: {
          created_at: string
          id: string
          modules: string[]
          plan_id: string
          starts_at: string
          status: string
          tenant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          modules?: string[]
          plan_id: string
          starts_at?: string
          status?: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          modules?: string[]
          plan_id?: string
          starts_at?: string
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      tenants: {
        Row: {
          activity: string | null
          address: string | null
          commercial_register: string | null
          contact_email: string | null
          contact_name: string | null
          created_at: string
          email_domain: string | null
          id: string
          is_platform: boolean
          name: string
          phone: string | null
          suspend_reason: string | null
          suspended_at: string | null
          tax_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity?: string | null
          address?: string | null
          commercial_register?: string | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          email_domain?: string | null
          id?: string
          is_platform?: boolean
          name: string
          phone?: string | null
          suspend_reason?: string | null
          suspended_at?: string | null
          tax_id?: string | null
        }
        Update: {
          activity?: string | null
          address?: string | null
          commercial_register?: string | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          email_domain?: string | null
          id?: string
          is_platform?: boolean
          name?: string
          phone?: string | null
          suspend_reason?: string | null
          suspended_at?: string | null
          tax_id?: string | null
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
        ComputedFields: never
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
      profiles_access: {
        Row: {
          bank_account: string | null
          base_salary: number | null
          created_at: string | null
          department_id: string | null
          department_name: string | null
          education: string | null
          employee_code: string | null
          full_name: string | null
          hire_date: string | null
          hr_file_pending: boolean | null
          hr_hidden: boolean | null
          id: string | null
          insurance_number: string | null
          insurance_wage: number | null
          is_active: boolean | null
          job_title: string | null
          manager_id: string | null
          military_status: string | null
          national_id: string | null
          non_taxable_salary: number | null
          pay_basis: string | null
          pay_plan_id: string | null
          personal_email: string | null
          phone: string | null
          religion: string | null
          shift_id: string | null
          site_id: string | null
          social_status: string | null
          tenant_id: string | null
          work_policy_id: string | null
        }
        ComputedFields: never
        Insert: {
          bank_account?: never
          base_salary?: never
          created_at?: string | null
          department_id?: string | null
          department_name?: string | null
          education?: string | null
          employee_code?: string | null
          full_name?: string | null
          hire_date?: string | null
          hr_file_pending?: boolean | null
          hr_hidden?: boolean | null
          id?: string | null
          insurance_number?: string | null
          insurance_wage?: never
          is_active?: boolean | null
          job_title?: string | null
          manager_id?: string | null
          military_status?: string | null
          national_id?: string | null
          non_taxable_salary?: never
          pay_basis?: string | null
          pay_plan_id?: string | null
          personal_email?: string | null
          phone?: string | null
          religion?: string | null
          shift_id?: string | null
          site_id?: string | null
          social_status?: string | null
          tenant_id?: string | null
          work_policy_id?: string | null
        }
        Update: {
          bank_account?: never
          base_salary?: never
          created_at?: string | null
          department_id?: string | null
          department_name?: string | null
          education?: string | null
          employee_code?: string | null
          full_name?: string | null
          hire_date?: string | null
          hr_file_pending?: boolean | null
          hr_hidden?: boolean | null
          id?: string | null
          insurance_number?: string | null
          insurance_wage?: never
          is_active?: boolean | null
          job_title?: string | null
          manager_id?: string | null
          military_status?: string | null
          national_id?: string | null
          non_taxable_salary?: never
          pay_basis?: string | null
          pay_plan_id?: string | null
          personal_email?: string | null
          phone?: string | null
          religion?: string | null
          shift_id?: string | null
          site_id?: string | null
          social_status?: string | null
          tenant_id?: string | null
          work_policy_id?: string | null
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
            foreignKeyName: "profiles_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "profiles_access"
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
          {
            foreignKeyName: "profiles_work_policy_id_fkey"
            columns: ["work_policy_id"]
            isOneToOne: false
            referencedRelation: "hr_work_policies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      attach_pending_punches: { Args: { _profile: string }; Returns: number }
      attendance_lateness: {
        Args: { _in: string; _out: string; _tenant: string; _user: string }
        Returns: Record<string, unknown>
      }
      commit_mobile_punch: {
        Args: {
          _lat?: number
          _lng?: number
          _method: string
          _photo?: string
          _tenant: string
          _user: string
        }
        Returns: Json
      }
      commit_mobile_punch_at_internal: {
        Args: {
          _at: string
          _lat: number
          _lng: number
          _method: string
          _offline: boolean
          _photo: string
          _tenant: string
          _user: string
        }
        Returns: Json
      }
      commit_mobile_punch_internal: {
        Args: {
          _lat: number
          _lng: number
          _method: string
          _photo: string
          _tenant: string
          _user: string
        }
        Returns: Json
      }
      commit_mobile_punch_offline: {
        Args: {
          _at: string
          _lat?: number
          _lng?: number
          _method: string
          _tenant: string
          _user: string
        }
        Returns: Json
      }
      company_attendance_method: {
        Args: { _method: string }
        Returns: undefined
      }
      company_setup_command: {
        Args: { _action: string; _draft: Json; _revision: number }
        Returns: number
      }
      company_setup_owner: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      current_subscription: { Args: Record<PropertyKey, never>; Returns: Json }
      current_tenant_id: { Args: Record<PropertyKey, never>; Returns: string }
      dl_can_access_order_path: { Args: { _order: string }; Returns: boolean }
      dl_couriers: {
        Args: Record<PropertyKey, never>
        Returns: {
          balance: number
          cash_in_hand: number
          employee_code: string
          full_name: string
          id: string
          last_lat: number
          last_lng: number
          last_seen: string
          open_orders: number
          phone: string
        }[]
      }
      dl_settle: {
        Args: { _courier: string; _notes: string; _received: number }
        Returns: string
      }
      dl_status_label: { Args: { _s: string }; Returns: string }
      dl_transition_ok: {
        Args: { _dispatcher: boolean; _from: string; _to: string }
        Returns: boolean
      }
      dl_valid_courier: {
        Args: { _tenant: string; _user: string }
        Returns: boolean
      }
      effective_settings: {
        Args: { _tenant: string; _user: string }
        Returns: {
          activity_attendance_min: number
          annual_borrow_limit: number
          annual_eligibility_months: number
          annual_max_days_per_request: number
          annual_min_days_per_request: number
          annual_monthly_accrual: number
          annual_monthly_limit: number
          annual_notice_days: number
          attendance_start_date: string | null
          casual_auto_approve: boolean
          casual_max_consecutive: number
          casual_max_per_year: number
          cycle_start_day: number
          default_shift_id: string | null
          early_leave_mode: string
          forgotten_punch_penalty_days: number
          free_forgotten_punches: number
          gps_attendance_enabled: boolean
          late_deduction_method: string
          late_grace_mode: string
          late_monthly_grace_minutes: number
          late_tiers: NonNullable<Json>
          mobile_attendance_method: string | null
          salary_day_divisor: number
          tenant_id: string
          trusted_device_required: boolean
          unrecorded_day_unpaid: boolean
          updated_at: string
          updated_by: string | null
          weekend_days: number[]
          work_hours_per_day: number
        }
        SetofOptions: {
          from: "*"
          to: "payroll_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      employee_work_policy_id: { Args: { _user: string }; Returns: string }
      governance_master_required: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hr_activity_count: {
        Args: { _day: string; _tenant: string; _user: string }
        Returns: number
      }
      hr_activity_days: {
        Args: { _from: string; _to: string }
        Returns: {
          activity: number
          day: string
          required: number
          user_id: string
        }[]
      }
      hr_apply_activity_day: {
        Args: { _day: string; _user: string }
        Returns: string
      }
      hr_finalize_payroll: {
        Args: { _due_month: string; _run: string }
        Returns: number
      }
      hr_import_opening_advances: { Args: { _rows: Json }; Returns: number }
      hr_recompute_lateness: {
        Args: { _from: string; _to: string }
        Returns: number
      }
      hr_retro_attendance_upsert: {
        Args: {
          _check_in: string
          _check_out: string
          _date: string
          _early: number
          _late: number
          _overtime: number
          _reason: string
          _status: string
          _user: string
        }
        Returns: string
      }
      hr_retro_leave: {
        Args: {
          _from: string
          _reason: string
          _to: string
          _type: string
          _user: string
        }
        Returns: string
      }
      is_courier: { Args: { _user: string }; Returns: boolean }
      is_dispatcher: { Args: { _user: string }; Returns: boolean }
      is_hr: { Args: { _user_id: string }; Returns: boolean }
      is_manager_of: {
        Args: { _employee: string; _manager: string }
        Returns: boolean
      }
      is_master: { Args: { _user: string }; Returns: boolean }
      master_attendance_capabilities: {
        Args: { _gps: boolean; _selfie: boolean; _tenant: string }
        Returns: undefined
      }
      master_governance_action: {
        Args: {
          _action: string
          _approved: boolean
          _enabled: boolean
          _id: string
          _kind: string
          _reason: string
          _user: string
        }
        Returns: string
      }
      master_set_company_suspended: {
        Args: { _reason: string; _suspended: boolean; _tenant: string }
        Returns: undefined
      }
      master_switch_company: { Args: { _tenant: string }; Returns: undefined }
      mobile_attendance_config: { Args: { _tenant: string }; Returns: Json }
      my_company_blocked_screens: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_company_suspension: { Args: Record<PropertyKey, never>; Returns: Json }
      my_screen_access: { Args: Record<PropertyKey, never>; Returns: Json }
      normalize_employee_code: { Args: { _c: string }; Returns: string }
      op_field_command: {
        Args: { _action: string; _data: Json }
        Returns: string
      }
      op_form_command: {
        Args: { _action: string; _data: Json }
        Returns: string
      }
      op_import_customers: { Args: { _rows: Json }; Returns: Json }
      op_inventory_command: {
        Args: { _action: string; _data: Json }
        Returns: string
      }
      op_manager: { Args: Record<PropertyKey, never>; Returns: boolean }
      op_sales_command: {
        Args: { _action: string; _data: Json }
        Returns: string
      }
      op_save_commission_plan: {
        Args: { _config: Json; _model: string }
        Returns: undefined
      }
      op_screen: { Args: { _key: string }; Returns: boolean }
      op_task_command: {
        Args: { _action: string; _data: Json }
        Returns: string
      }
      payroll_run_published: { Args: { _run: string }; Returns: boolean }
      payroll_run_tenant: { Args: { _run: string }; Returns: string }
      plan_notification_allowed: {
        Args: { _tenant: string; _user: string }
        Returns: boolean
      }
      relink_pending_punches: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      report_device_status: {
        Args: { _battery: number; _charging: boolean; _visible: boolean }
        Returns: undefined
      }
      save_company_screens: {
        Args: { _blocked: string[]; _tenant: string }
        Returns: boolean
      }
      save_menu_layout: {
        Args: { _sections: Json; _user: string }
        Returns: undefined
      }
      save_staff_screen_access: {
        Args: { _screens: string[]; _user_id: string }
        Returns: boolean
      }
      store_campaign_lead:
        | {
            Args: {
              p_challenge: string
              p_city: string
              p_company: string
              p_count: number
              p_name: string
              p_phone: string
              p_source: string
            }
            Returns: string
          }
        | {
            Args: {
              p_challenge: string
              p_city: string
              p_company: string
              p_count: number
              p_job_title: string
              p_name: string
              p_phone: string
              p_source: string
            }
            Returns: string
          }
      store_demo_request: {
        Args: {
          p_callback: string
          p_company: string
          p_count: number
          p_name: string
          p_phone: string
        }
        Returns: string
      }
      store_pending_punches: {
        Args: { _file: string; _rows: Json }
        Returns: number
      }
      store_quick_campaign_lead: {
        Args: { p_name: string; p_phone: string; p_source: string }
        Returns: string
      }
      tenant_has_feature: {
        Args: { _feature: string; _tenant: string }
        Returns: boolean
      }
      tenant_plan_limit: { Args: { _tenant: string }; Returns: number }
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
        | "delivery_manager"
        | "courier"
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
        "delivery_manager",
        "courier",
      ],
    },
  },
} as const
