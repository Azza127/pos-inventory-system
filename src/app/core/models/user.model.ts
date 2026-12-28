export interface User {
  id: string;
  username: string;
  password: string;
  name: string;
  role: 'Owner' | 'Manager' | 'Employee';
  status: 'Active' | 'Inactive';

  // Profile information
  first_name?: string;
  last_name?: string;
  email?: string;
  avatar?: string | null;
  phone_number?: string | null;
}