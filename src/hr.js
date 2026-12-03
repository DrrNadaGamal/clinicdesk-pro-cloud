// Light HR: staff records, leave requests and a simple monthly pay sheet.
// Nothing here is payroll: no tax, no social insurance, no bank files.
export const STAFF_ROLES = ['Receptionist', 'Nurse', 'Accountant', 'Lab technician', 'Cleaner', 'Manager', 'Other'];
export const LEAVE_TYPES = ['annual', 'sick', 'unpaid'];
export const LEAVE_LABEL = { annual: 'Annual leave', sick: 'Sick leave', unpaid: 'Unpaid leave' };
export const LEAVE_STATUS = ['pending', 'approved', 'rejected'];
export const STAFF_STATUS = ['active', 'left'];

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Days between two dates, both included. A same-day leave is one day.
export function leaveDays(from, to) {
  if (!from || !to) return 0;
  const a = new Date(from + 'T00:00:00'); const b = new Date(to + 'T00:00:00');
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return 0;
  return Math.round((b - a) / 86400000) + 1;
}

// Leave that overlaps a month, counted in days inside that month only.
export function daysInMonth(from, to, month) {
  if (!from || !to || !month) return 0;
  const start = `${month}-01`; const end = `${month}-31`;
  const a = from > start ? from : start; const b = to < end ? to : end;
  return leaveDays(a, b);
}

export const overlapsMonth = (leave, month) => !!month && leave.from <= `${month}-31` && leave.to >= `${month}-01`;

export function leaveTotals(list) {
  return (list || []).reduce((acc, l) => {
    const d = leaveDays(l.from, l.to);
    acc.count += 1;
    if (l.status === 'pending') acc.pending += 1;
    if (l.status === 'approved') { acc.approved += 1; acc.days += d; acc.byType[l.type] = (acc.byType[l.type] || 0) + d; }
    return acc;
  }, { count: 0, pending: 0, approved: 0, days: 0, byType: {} });
}

// One line of the monthly pay sheet for one staff member.
// Unpaid leave inside the month is deducted at 1/30 of the monthly salary per day.
export function payLine(staff, leaves, month, extra = 0) {
  const salary = round2(staff.salary);
  const unpaidDays = (leaves || [])
    .filter((l) => l.staffId === staff.id && l.status === 'approved' && l.type === 'unpaid' && overlapsMonth(l, month))
    .reduce((s, l) => s + daysInMonth(l.from, l.to, month), 0);
  const daily = round2(salary / 30);
  const deduction = round2(Math.min(salary, daily * unpaidDays));
  const net = round2(salary - deduction + (Number(extra) || 0));
  return { salary, unpaidDays, daily, deduction, extra: round2(extra), net };
}

export const monthKeyOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
