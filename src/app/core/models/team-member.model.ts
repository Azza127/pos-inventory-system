export type TeamRole = 'owner' | 'manager' | 'employee';
export type ManagedTeamRole = 'manager' | 'employee';

export interface TeamMember {
    id: string;

    first_name: string;
    last_name: string;
    email: string;

    phone_number: string | null;
    avatar: string | null;

    role: TeamRole;
    roles: TeamRole[];

    is_active: boolean;
    deleted_at: string | null;

    created_at?: string;
    updated_at?: string;
}

export interface CreateTeamMemberPayload {
    first_name: string;
    last_name: string;
    email: string;
    phone_number: string | null;
    password: string;
    password_confirmation: string;
    role: ManagedTeamRole;
}

export interface UpdateTeamMemberPayload {
    first_name: string;
    last_name: string;
    email: string;
    phone_number: string | null;
}

export interface ResetTeamMemberPasswordPayload {
    password: string;
    password_confirmation: string;
}