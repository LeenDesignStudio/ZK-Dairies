export type Category = 'MILK' | 'YOGURT' | 'BUTTER_GHEE' | 'OTHER';
export type Product = {
  id: string;
  name: string;
  unit: string;
  price: number;
  active: boolean;
  addon: boolean;
  category: Category | null;
  inApp: boolean;
  reorderAt: number;
  onHand: number;
  stock: 'OK' | 'LOW' | 'OUT';
  soldThisWeek: number;
  nextPrice: { id: string; price: number; from: string } | null;
};
export type Catalog = { products: Product[]; rules: { changeCutoff: string; weekday: number; hour: number; reminderDays: number[] } };
