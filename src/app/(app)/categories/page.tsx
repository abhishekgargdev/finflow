import { CategoriesWorkspace } from '@/modules/categories/components/categories-workspace';

export const metadata = {
  title: 'Categories & Tags',
  description: 'Organize income and expense categories, subcategories, monthly budgets, and tags.',
};

export default function CategoriesPage() {
  return <CategoriesWorkspace />;
}
