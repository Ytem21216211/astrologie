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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      chapter_edit_history: {
        Row: {
          chapter_id: string
          created_at: string
          id: string
          modified_by: Database["public"]["Enums"]["edit_actor"]
          new_content: string
          previous_content: string
          user_instruction: string
        }
        Insert: {
          chapter_id: string
          created_at?: string
          id?: string
          modified_by: Database["public"]["Enums"]["edit_actor"]
          new_content: string
          previous_content: string
          user_instruction: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          id?: string
          modified_by?: Database["public"]["Enums"]["edit_actor"]
          new_content?: string
          previous_content?: string
          user_instruction?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_edit_history_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "report_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      prompt_templates: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          offer_level: Database["public"]["Enums"]["prompt_offer_level"]
          step_type: Database["public"]["Enums"]["prompt_step_type"]
          system_prompt: string
          updated_at: string
          updated_by: string | null
          user_prompt_template: string
          version: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          offer_level: Database["public"]["Enums"]["prompt_offer_level"]
          step_type: Database["public"]["Enums"]["prompt_step_type"]
          system_prompt?: string
          updated_at?: string
          updated_by?: string | null
          user_prompt_template?: string
          version?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          offer_level?: Database["public"]["Enums"]["prompt_offer_level"]
          step_type?: Database["public"]["Enums"]["prompt_step_type"]
          system_prompt?: string
          updated_at?: string
          updated_by?: string | null
          user_prompt_template?: string
          version?: number
        }
        Relationships: []
      }
      report_chapters: {
        Row: {
          chapter_brief: Json | null
          chapter_content: string
          chapter_index: number
          chapter_title: string
          generated_at: string | null
          id: string
          prompt_template_id: string | null
          status: Database["public"]["Enums"]["chapter_status"]
          submission_id: string
          updated_at: string
        }
        Insert: {
          chapter_brief?: Json | null
          chapter_content?: string
          chapter_index: number
          chapter_title?: string
          generated_at?: string | null
          id?: string
          prompt_template_id?: string | null
          status?: Database["public"]["Enums"]["chapter_status"]
          submission_id: string
          updated_at?: string
        }
        Update: {
          chapter_brief?: Json | null
          chapter_content?: string
          chapter_index?: number
          chapter_title?: string
          generated_at?: string | null
          id?: string
          prompt_template_id?: string | null
          status?: Database["public"]["Enums"]["chapter_status"]
          submission_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_chapters_prompt_template_id_fkey"
            columns: ["prompt_template_id"]
            isOneToOne: false
            referencedRelation: "prompt_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "report_chapters_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      report_inputs: {
        Row: {
          astro_analysis: string | null
          chapter_briefs: Json | null
          created_at: string
          id: string
          questionnaire_analysis: string | null
          submission_id: string
          updated_at: string
        }
        Insert: {
          astro_analysis?: string | null
          chapter_briefs?: Json | null
          created_at?: string
          id?: string
          questionnaire_analysis?: string | null
          submission_id: string
          updated_at?: string
        }
        Update: {
          astro_analysis?: string | null
          chapter_briefs?: Json | null
          created_at?: string
          id?: string
          questionnaire_analysis?: string | null
          submission_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_inputs_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          answers: Json
          birth_date: string
          birth_place: string
          birth_time: string
          created_at: string
          docx_base64: string
          email: string
          error_message: string | null
          filename: string
          first_name: string
          id: string
          last_name: string
          pipeline_status: Database["public"]["Enums"]["pipeline_status"]
          tier: string
        }
        Insert: {
          answers?: Json
          birth_date: string
          birth_place: string
          birth_time: string
          created_at?: string
          docx_base64: string
          email: string
          error_message?: string | null
          filename: string
          first_name: string
          id?: string
          last_name: string
          pipeline_status?: Database["public"]["Enums"]["pipeline_status"]
          tier?: string
        }
        Update: {
          answers?: Json
          birth_date?: string
          birth_place?: string
          birth_time?: string
          created_at?: string
          docx_base64?: string
          email?: string
          error_message?: string | null
          filename?: string
          first_name?: string
          id?: string
          last_name?: string
          pipeline_status?: Database["public"]["Enums"]["pipeline_status"]
          tier?: string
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
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
      chapter_status: "pending" | "generating" | "completed" | "failed"
      edit_actor: "admin" | "client"
      pipeline_status:
        | "pending"
        | "analyzing"
        | "briefing"
        | "writing"
        | "completed"
        | "failed"
      prompt_offer_level: "decouverte" | "approfondie" | "signature" | "all"
      prompt_step_type:
        | "astro_analysis"
        | "questionnaire_analysis"
        | "summary_brief"
        | "chapter_1"
        | "chapter_2"
        | "chapter_3"
        | "chapter_4"
        | "chapter_5"
        | "chapter_6"
        | "chapter_7"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "user"],
      chapter_status: ["pending", "generating", "completed", "failed"],
      edit_actor: ["admin", "client"],
      pipeline_status: [
        "pending",
        "analyzing",
        "briefing",
        "writing",
        "completed",
        "failed",
      ],
      prompt_offer_level: ["decouverte", "approfondie", "signature", "all"],
      prompt_step_type: [
        "astro_analysis",
        "questionnaire_analysis",
        "summary_brief",
        "chapter_1",
        "chapter_2",
        "chapter_3",
        "chapter_4",
        "chapter_5",
        "chapter_6",
        "chapter_7",
      ],
    },
  },
} as const
