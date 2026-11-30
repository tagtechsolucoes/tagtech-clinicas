/** Papéis na clínica. O dono vem do cadastro; os outros entram por convite. */
export const CLINIC_ROLES = ['owner', 'manager', 'reception', 'professional'] as const;
export type ClinicRole = (typeof CLINIC_ROLES)[number];
export type InvitableRole = Exclude<ClinicRole, 'owner'>;

export const ROLE_LABELS: Record<ClinicRole, string> = {
  owner: 'Dono',
  manager: 'Gerente',
  reception: 'Recepção',
  professional: 'Profissional',
};

/**
 * Quem pode dar (ou tirar) qual papel. O dono cuida de todos menos de outros donos;
 * o gerente cuida de recepção e profissionais. Ninguém mexe no próprio papel.
 */
export function rolesManagedBy(actor: string): InvitableRole[] {
  if (actor === 'owner') return ['manager', 'reception', 'professional'];
  if (actor === 'manager') return ['reception', 'professional'];
  return [];
}

export function canManage(actor: string, target: string): boolean {
  return (rolesManagedBy(actor) as string[]).includes(target);
}

/**
 * Permissões por colaborador, além do papel. Cada uma vale para um papel e tem um padrão
 * igual ao que o papel sempre permitiu, para nada mudar até o dono ajustar.
 */
export const PERMISSIONS = {
  finance: {
    role: 'reception',
    label: 'Vê o financeiro',
    hint: 'A tela Financeiro: recebimentos e o caixa do dia.',
    default: true,
  },
  stock: {
    role: 'reception',
    label: 'Vê o estoque',
    hint: 'Materiais, compras e validade.',
    default: true,
  },
  ownAgenda: {
    role: 'professional',
    label: 'Vê só a própria agenda',
    hint: 'Agenda, recepção e pacientes só com os atendimentos de quem está ligado a ela em Profissionais.',
    default: false,
  },
} as const satisfies Record<
  string,
  { role: InvitableRole; label: string; hint: string; default: boolean }
>;
export type PermissionKey = keyof typeof PERMISSIONS;
export type Permissions = Partial<Record<PermissionKey, boolean | undefined>>;

/** A permissão vale para este papel? Se vale, o que o colaborador tem (ou o padrão). */
export function hasPermission(
  role: string,
  permissions: Permissions | null | undefined,
  key: PermissionKey,
): boolean {
  const p = PERMISSIONS[key];
  if (role !== p.role) {
    // Dono e gerente veem tudo; o outro papel segue as regras de sempre.
    return key === 'ownAgenda' ? false : role !== 'professional';
  }
  return permissions?.[key] ?? p.default;
}

/** As permissões que se ajustam para um papel, na ordem da tela. */
export function permissionsFor(role: string): PermissionKey[] {
  return (Object.keys(PERMISSIONS) as PermissionKey[]).filter((k) => PERMISSIONS[k].role === role);
}
