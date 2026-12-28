export interface Customer {
    id: string;
    first_name: string;
    last_name: string;
    full_name: string;
    phone_number: string;
    governorate: string;
    city: string;
    area: string;
    street: string;
    building_number: string | null;
    floor_number: string | null;
    apartment_number: string | null;
    landmark: string | null;
    is_active: boolean;
    created_at?: string | null;
    updated_at?: string | null;
}

export interface CustomerPayload {
    first_name: string;
    last_name: string;
    phone_number: string;
    governorate: string;
    city: string;
    area: string;
    street: string;
    building_number: string | null;
    floor_number: string | null;
    apartment_number: string | null;
    landmark: string | null;
}
