import type { Dish, MenuCategory } from './repo';

export type Dietary = Dish['dietary'];
export type Allergen = Dish['allergens'][number];

export interface DishBadge {
  label: string;
}

export interface QuickTag {
  id: string;
  label: string;
  color: string;
}

export const QUICK_TAGS: QuickTag[] = [
  { id: 'must-reorder', label: 'Must Reorder', color: 'bg-[#F5EFE6] text-[#785E45]' },
  { id: 'great-value', label: 'Great Value', color: 'bg-[#F5EFE6] text-[#785E45]' },
  { id: 'too-spicy', label: 'Too Spicy', color: 'bg-[#F9EBE4] text-[#B34B26]' },
  { id: 'ask-mild', label: 'Ask Mild', color: 'bg-[#F9EBE4] text-[#B34B26]' },
  { id: 'skip-next-time', label: 'Skip Next Time', color: 'bg-[#F9EBE4] text-[#B34B26]' },
  { id: 'shareable', label: 'Shareable', color: 'bg-[#F5EFE6] text-[#785E45]' },
];

export type { Dish, MenuCategory };
