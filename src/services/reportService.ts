import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';

import { Task, Course } from '../types';

export interface ReportInput {
  tasks: Task[];
  courses: Course[];
  studentName?: string;
}

const PRIORITY_LABEL: Record<string, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

/** Escapes text coming from task titles / course names before it lands in HTML. */
function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(value?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
}

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/**
 * Derives every figure the report prints. Kept separate from the screen so the
 * exported document and the on-screen cards cannot drift apart.
 */
export function buildReportData({ tasks, courses }: ReportInput) {
  const now = new Date();
  const completed = tasks.filter(t => t.completed);
  const pending = tasks.filter(t => !t.completed);
  const overdue = pending.filter(t => t.dueDate && new Date(t.dueDate) < now);
  const lateCompletions = completed.filter(
    t => t.dueDate && new Date(t.updatedAt) > new Date(t.dueDate)
  );

  const onTimeCompletions = completed.length - lateCompletions.length;
  const deadlineTotal = overdue.length + lateCompletions.length + onTimeCompletions;

  const courseRows = courses
    .map(course => {
      const courseTasks = tasks.filter(t => t.courseId === course.id);
      const done = courseTasks.filter(t => t.completed).length;
      return {
        course,
        total: courseTasks.length,
        done,
        rate: courseTasks.length > 0 ? done / courseTasks.length : 0,
      };
    })
    .filter(row => row.total > 0)
    .sort((a, b) => b.rate - a.rate);

  const overdueTasks = [...overdue].sort(
    (a, b) => new Date(a.dueDate as string).getTime() - new Date(b.dueDate as string).getTime()
  );

  const allTasks = [...tasks].sort((a, b) => {
    const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
    const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
    return aDue - bDue;
  });

  return {
    generatedAt: now,
    total: tasks.length,
    completed: completed.length,
    pending: pending.length,
    overdue: overdue.length,
    lateCompletions: lateCompletions.length,
    missedDeadlines: overdue.length + lateCompletions.length,
    onTimeRate: deadlineTotal > 0 ? onTimeCompletions / deadlineTotal : 0,
    completionRate: tasks.length > 0 ? completed.length / tasks.length : 0,
    courseRows,
    overdueTasks,
    allTasks,
  };
}

export function buildReportHtml(input: ReportInput): string {
  const d = buildReportData(input);
  const courseName = (id?: string) =>
    input.courses.find(c => c.id === id)?.code ?? '—';

  const statCard = (label: string, value: string, color: string) => `
    <div class="stat">
      <div class="stat-value" style="color:${color}">${esc(value)}</div>
      <div class="stat-label">${esc(label)}</div>
    </div>`;

  const courseRows = d.courseRows.length
    ? d.courseRows
        .map(
          row => `
      <tr>
        <td><span class="dot" style="background:${esc(row.course.color || '#667eea')}"></span>${esc(row.course.code)}</td>
        <td>${esc(row.course.name || '')}</td>
        <td class="num">${row.total}</td>
        <td class="num">${row.done}</td>
        <td class="num">${pct(row.rate)}</td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="5" class="empty">No subjects with tasks yet.</td></tr>';

  const overdueRows = d.overdueTasks.length
    ? d.overdueTasks
        .map(
          t => `
      <tr>
        <td>${esc(t.title)}</td>
        <td>${esc(courseName(t.courseId))}</td>
        <td>${esc(PRIORITY_LABEL[t.priority] || t.priority)}</td>
        <td>${esc(formatDate(t.dueDate))}</td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="empty">Nothing overdue.</td></tr>';

  const taskRows = d.allTasks.length
    ? d.allTasks
        .map(
          t => `
      <tr>
        <td>${esc(t.title)}</td>
        <td>${esc(courseName(t.courseId))}</td>
        <td>${esc(PRIORITY_LABEL[t.priority] || t.priority)}</td>
        <td>${esc(formatDate(t.dueDate))}</td>
        <td>${t.completed ? 'Done' : 'Pending'}</td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="5" class="empty">No tasks recorded yet.</td></tr>';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, Helvetica, Arial, sans-serif;
         color: #1F2937; margin: 0; padding: 32px; font-size: 12px; }
  header { border-bottom: 3px solid #F59E0B; padding-bottom: 16px; margin-bottom: 24px; }
  h1 { margin: 0 0 4px; font-size: 24px; color: #111827; }
  .meta { color: #6B7280; font-size: 11px; }
  h2 { font-size: 14px; margin: 28px 0 10px; color: #111827;
       border-left: 4px solid #F59E0B; padding-left: 8px; }
  .stats { display: flex; gap: 10px; margin-bottom: 8px; }
  .stat { flex: 1; border: 1px solid #E5E7EB; border-radius: 8px;
          padding: 12px 8px; text-align: center; }
  .stat-value { font-size: 22px; font-weight: 700; }
  .stat-label { font-size: 10px; color: #6B7280; text-transform: uppercase;
                letter-spacing: 0.4px; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  th { text-align: left; background: #F9FAFB; color: #374151; font-size: 10px;
       text-transform: uppercase; letter-spacing: 0.4px;
       padding: 7px 8px; border-bottom: 1px solid #E5E7EB; }
  td { padding: 7px 8px; border-bottom: 1px solid #F3F4F6; }
  td.num { text-align: right; }
  .empty { color: #9CA3AF; font-style: italic; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 4px;
         margin-right: 6px; }
  footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #E5E7EB;
           color: #9CA3AF; font-size: 10px; text-align: center; }
</style>
</head>
<body>
  <header>
    <h1>TaskChamp &mdash; Task Completion Report</h1>
    <div class="meta">
      ${input.studentName ? `Prepared for ${esc(input.studentName)} &middot; ` : ''}Generated ${esc(d.generatedAt.toLocaleString())}
    </div>
  </header>

  <h2>Summary</h2>
  <div class="stats">
    ${statCard('Total', String(d.total), '#1F2937')}
    ${statCard('Done', String(d.completed), '#059669')}
    ${statCard('Pending', String(d.pending), '#D97706')}
    ${statCard('Overdue', String(d.overdue), '#DC2626')}
  </div>
  <div class="stats">
    ${statCard('Completion Rate', pct(d.completionRate), '#4A90E2')}
    ${statCard('On-Time Rate', pct(d.onTimeRate), '#059669')}
    ${statCard('Missed Deadlines', String(d.missedDeadlines), '#DC2626')}
    ${statCard('Completed Late', String(d.lateCompletions), '#D97706')}
  </div>

  <h2>Performance by Subject</h2>
  <table>
    <thead><tr><th>Code</th><th>Subject</th><th>Tasks</th><th>Done</th><th>Rate</th></tr></thead>
    <tbody>${courseRows}</tbody>
  </table>

  <h2>Overdue Tasks (${d.overdueTasks.length})</h2>
  <table>
    <thead><tr><th>Task</th><th>Subject</th><th>Priority</th><th>Due</th></tr></thead>
    <tbody>${overdueRows}</tbody>
  </table>

  <h2>All Tasks (${d.allTasks.length})</h2>
  <table>
    <thead><tr><th>Task</th><th>Subject</th><th>Priority</th><th>Due</th><th>Status</th></tr></thead>
    <tbody>${taskRows}</tbody>
  </table>

  <footer>Generated by TaskChamp</footer>
</body>
</html>`;
}

function reportFileName(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `TaskChamp-Report-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.pdf`;
}

export type ExportResult =
  | { status: 'shared'; fileName: string }
  | { status: 'saved'; fileName: string; uri: string };

/**
 * Renders the report to a PDF and hands it to the system share sheet.
 * If sharing is unavailable the PDF is still written and its path is returned.
 */
export async function exportReportPdf(input: ReportInput): Promise<ExportResult> {
  const html = buildReportHtml(input);
  const { uri } = await Print.printToFileAsync({ html, base64: false });

  // printToFileAsync names the file with a random UUID; rename it so the share
  // sheet and the saved document show something meaningful.
  const fileName = reportFileName(new Date());
  let finalUri = uri;
  try {
    const source = new File(uri);
    const target = new File(Paths.cache, fileName);
    if (target.exists) {
      target.delete();
    }
    source.move(target);
    finalUri = target.uri;
  } catch {
    // Renaming is cosmetic - fall back to the generated path.
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(finalUri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share task completion report',
      UTI: 'com.adobe.pdf',
    });
    return { status: 'shared', fileName };
  }

  return { status: 'saved', fileName, uri: finalUri };
}
