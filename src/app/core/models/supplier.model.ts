export type SupplierType = 'company' | 'individual';

export interface Supplier {
  id: string;

  name: string;
  supplierType?: SupplierType;

  phone: string;
  email?: string | null;
  taxNumber?: string | null;

  governorate?: string;
  city?: string;
  area?: string;
  street?: string;
  buildingNumber?: string | null;
  floorNumber?: string | null;
  landmark?: string | null;

  // Display address assembled from Laravel address fields.
  address?: string;

  // Kept for backward compatibility with existing frontend code.
  // Laravel does not currently persist these two fields.
  notes?: string;
  balance: number;

  status: 'Active' | 'Inactive';
}

export interface SupplierSavePayload {
  name: string;
  supplierType: SupplierType;
  phone: string;

  email: string | null;
  taxNumber: string | null;

  governorate: string;
  city: string;
  area: string;
  street: string;

  buildingNumber: string | null;
  floorNumber: string | null;
  landmark: string | null;
}

export type SupplierInput =
  Partial<Supplier> & Partial<SupplierSavePayload>;