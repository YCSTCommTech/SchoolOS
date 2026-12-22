// Row types. Field names match the tables in supabase/schema.sql exactly,
// so the preview store and the live database hold the same shapes.

export type Role = 'student' | 'teacher' | 'counselor' | 'administrator' | 'it' | 'parent' | 'kiosk'
export type PassStatus = 'pending' | 'active' | 'done' | 'denied' | 'canceled'
export type IvStatus = 'pending' | 'approved' | 'denied' | 'arrived' | 'canceled'
export type WorkStatus = 'Not started' | 'Working' | 'Paused' | 'Submitted' | 'Done'
export type Lang = 'en' | 'es'
export type Id = string
export type Time = string // ISO timestamp

export interface Person {
  id: Id; role: Role; name: string; email: string; grade?: number; program?: string; title?: string
  counselor_id?: Id; iv_teacher_id?: Id; room?: string; lang: Lang; active: boolean
  /** Student ID: graduating year (2 digits) + 3 digits, e.g. 30371 */
  student_number?: string
}
export interface Class { id: Id; name: string; teacher_id: Id; periods: string[]; lunch?: 'A' | 'B' | 'C' | 'D'; room: string }
export interface Enrollment { class_id: Id; student_id: Id }
export interface GuardianLink { id: Id; guardian_id: Id; student_id: Id; status: 'waiting' | 'verified' | 'blocked' }
export interface BellDay { day: string; schedule: string }
export interface PassRules { hold: boolean; daily_limit: number; caps: Record<string, number>; uncapped: string[]; max_minutes: number; keep_restroom_days: number }
export interface KeepApart { a: Id; b: Id }
export interface RoomSettings { teacher_id: Id; auto_device: string[]; auto_kiosk: string[]; kiosk_on: boolean; comments_on: boolean; student_posts: boolean }
export interface Pass {
  id: Id; student_id: Id; teacher_id: Id; destination: string; via: 'device' | 'kiosk' | 'teacher' | 'counselor'
  note?: string; status: PassStatus; requested_at: Time; started_at?: Time; ended_at?: Time
}
export interface IvPass { id: Id; student_id: Id; teacher_id: Id; day: string; reason: string; status: IvStatus; created_at: Time }
export interface Assignment { id: Id; class_id: Id; title: string; instructions: string; due: string; created_at: Time }
export interface Submission { assignment_id: Id; student_id: Id; status: WorkStatus; note?: string; feedback?: string; submitted_at?: Time; updated_at: Time }
export interface Checkin { student_id: Id; day: string; working_on: string; next_step: string; created_at: Time }
export interface Skill { id: Id; program: string; name: string }
export interface SkillSignoff { skill_id: Id; student_id: Id; signed_by: Id; signed_at: Time }
export interface ProjectStep { id: Id; student_id: Id; project: string; step: string; done: boolean; position: number }
export interface Post { id: Id; class_id: Id; author_id: Id; body: string; assignment_id?: Id; created_at: Time }
export interface Comment { id: Id; post_id: Id; author_id: Id; body: string; created_at: Time }
export interface Announcement { id: Id; title: string; body: string; title_es?: string; body_es?: string; audiences: Role[]; urgent: boolean; author_id: Id; created_at: Time }
export interface Thread { id: Id; guardian_id: Id; teacher_id: Id; student_id: Id }
export interface Message { id: Id; thread_id: Id; author_id: Id; body: string; read_at?: Time; created_at: Time }
export interface Group { id: Id; name: string; created_by: Id; created_at: Time }
export interface GroupMember { group_id: Id; student_id: Id }
export interface GroupMessage { id: Id; group_key: string; group_name: string; recipients: Id[]; to_families: boolean; body: string; author_id: Id; created_at: Time }
export interface Activity { id: Id; name: string; description: string; teacher_id: Id; days: string[]; starts: string; ends: string; room: string; capacity: number; open: boolean }
export interface ActivityMember { activity_id: Id; student_id: Id }
export interface ActivityAttendance { activity_id: Id; student_id: Id; day: string }
export interface ActivityMessage { id: Id; activity_id: Id; body: string; created_at: Time }
export interface Meeting { id: Id; student_id: Id; counselor_id: Id; reason: string; status: 'asked' | 'set' | 'done'; meets_at?: Time; created_at: Time }
export interface AuditEntry { id: number; actor?: Id; action: string; at: Time }

export interface DB {
  people: Person[]; classes: Class[]; enrollments: Enrollment[]; guardian_links: GuardianLink[]
  bell_days: BellDay[]; pass_rules: PassRules; keep_apart: KeepApart[]; room_settings: RoomSettings[]
  passes: Pass[]; iv_passes: IvPass[]; assignments: Assignment[]; submissions: Submission[]; checkins: Checkin[]
  skills: Skill[]; skill_signoffs: SkillSignoff[]; project_steps: ProjectStep[]
  posts: Post[]; comments: Comment[]; announcements: Announcement[]; threads: Thread[]; messages: Message[]
  groups: Group[]; group_members: GroupMember[]; group_messages: GroupMessage[]
  activities: Activity[]; activity_members: ActivityMember[]; activity_attendance: ActivityAttendance[]; activity_messages: ActivityMessage[]
  meetings: Meeting[]; audit_log: AuditEntry[]
}
