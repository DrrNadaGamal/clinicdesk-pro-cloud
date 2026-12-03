// The same permission names the browser app uses, enforced here instead of in the browser.
export const PERMS = {
  owner: ['patients.view', 'patients.edit', 'clinical.view', 'clinical.edit', 'appointments.manage', 'billing.view', 'billing.edit', 'reports.view', 'trash.manage', 'team.manage', 'log.view', 'settings.edit'],
  manager: ['patients.view', 'patients.edit', 'clinical.view', 'clinical.edit', 'appointments.manage', 'billing.view', 'billing.edit', 'reports.view', 'trash.manage', 'team.manage', 'log.view'],
  doctor: ['patients.view', 'patients.edit', 'clinical.view', 'clinical.edit', 'appointments.manage', 'billing.view', 'reports.view', 'log.view'],
  reception: ['patients.view', 'patients.edit', 'appointments.manage', 'billing.view', 'billing.edit', 'log.view'],
  nurse: ['patients.view', 'clinical.view', 'clinical.edit', 'appointments.manage'],
  accountant: ['billing.view', 'billing.edit', 'reports.view', 'log.view'],
};

export const STORE_PERM = {
  labOrders: 'clinical.edit', visits: 'clinical.edit', attachments: 'clinical.edit', dental: 'clinical.edit',
  procedures: 'clinical.edit', vascular: 'clinical.edit', vaccinations: 'clinical.edit', growth: 'clinical.edit',
  invoices: 'billing.edit', expenses: 'billing.edit', patients: 'patients.edit', doctors: 'settings.edit',
};

export const can = (role, perm) => (PERMS[role] || []).includes(perm);
export const canWriteStore = (role, store) => { const need = STORE_PERM[store]; return need ? can(role, need) : true; };
