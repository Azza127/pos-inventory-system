export interface ActivityLogCauser {
    id: number | string;
    full_name: string;
    avatar: string | null;
    }

    export interface ActivityLogSubject {
        type: string | null;
        id: number | string | null;
    }
    
    export interface ActivityLog {
        id: number;
        description: string;
        event: string | null;
        causer: ActivityLogCauser | null;
        subject: ActivityLogSubject;
        properties: Record<string, unknown>;
        created_at: string;
    }
    
    export interface ActivityLogPage {
        logs: ActivityLog[];
        currentPage: number;
        lastPage: number;
        total: number;
        perPage: number;
    }