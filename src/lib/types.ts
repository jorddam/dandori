// The records the app keeps. Every record has an id, a type, and `_t`: for each field, the stamp of the change that last set it.
export type Id = string
export type Priority = 1 | 2 | 3 | 4   // 1 is the most urgent, as in Todoist

/** A repeat rule. Dates are local "YYYY-MM-DD" strings everywhere in the app. */
export interface Rule {
  freq: 'day' | 'week' | 'month' | 'year'
  interval: number
  days?: number[]            // week: which weekdays (0 = Sunday)
  monthDay?: number | 'last' // month and year: day of the month
  nth?: number               // month: the nth weekday (1 to 5, or -1 for the last), used with `weekday`
  weekday?: number
  month?: number             // year: 1 to 12
  fromCompletion?: boolean   // "every!": the next date counts from the day the task was completed
  until?: string             // last day the task may fall on
}

export interface Due { date: string; time?: string; recur?: Rule; text?: string }
/** What a task points at in one of the media apps: a book in the ereader, a video in the player, or an article. */
export interface Link { kind: 'book' | 'video' | 'article' | 'game'; title?: string; url?: string; thumb?: string; ref?: Record<string, unknown> }

interface Base { id: Id; deleted: boolean; _t: Record<string, string> }

export interface Task extends Base {
  type: 'task'
  content: string
  description: string
  projectId: Id              // 'inbox' for the Inbox
  sectionId: Id | null
  parentId: Id | null
  order: string
  priority: Priority
  labels: Id[]
  due: Due | null
  link: Link | null
  completedAt: number | null
  createdAt: number
  collapsed: boolean
  viewOn?: string | null    // the day (YYYY-MM-DD) it was put in the roadmap's "Today's view"; not a due date, and nothing else reads it
  needs?: Id[]              // roadmap links: tasks or projects from elsewhere that have to be done first. Records saved before this field read as having none
}
export interface Project extends Base {
  type: 'project'; name: string; color: string; parentId: Id | null; order: string; favorite: boolean; archived: boolean; createdAt: number
  completedAt?: number | null // when it was marked done; a done project stays where it is, only drawn as finished
  description: string        // notes shown at the top of the project page; its first line is the summary shown in lists
  viewOn?: string | null     // the day it was put in the roadmap's "Today's view", as on a task
  needs?: Id[]               // roadmap links, as on a task
}
export interface Section extends Base { type: 'section'; name: string; projectId: Id; order: string; collapsed: boolean }
export interface Label extends Base { type: 'label'; name: string; color: string; favorite: boolean; order: string }
/** One per completion, so a repeating task keeps its history. */
export interface Completion extends Base { type: 'completion'; taskId: Id; date: string | null; at: number }

export type Entity = Task | Project | Section | Label | Completion
export type EntityType = Entity['type']

/** One change: "set these fields of this record". The id is its timestamp, and decides which change wins. */
export interface Op { id: string; e: EntityType; k: Id; f: Record<string, unknown> }
export type Change = Omit<Op, 'id'>

export const INBOX: Id = 'inbox'
export const COLORS: Record<string, string> = {
  grey: '#8d919b', red: '#e2725b', orange: '#e8954a', amber: '#f2b84b', green: '#7fb685', teal: '#5fb3a8',
  blue: '#6ea8d8', indigo: '#8d8fe0', purple: '#b48ad6', pink: '#dc8fb4',
}
