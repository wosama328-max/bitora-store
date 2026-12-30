import { ArrowUpDown } from "lucide-react";
import { getAllCategoriesAdmin } from "@/lib/db/categories";
import { getProductOrderItemsAdmin } from "@/lib/db/products";
import { EmptyState } from "@/components/ui/empty-state";
import { formatNumber } from "@/lib/format";
import {
  ProductOrderManager,
  type ProductOrderCategory,
} from "@/components/admin/product-order-manager";

export const dynamic = "force-dynamic";

export default async function AdminProductOrderPage() {
  const [categories, products] = await Promise.all([
    getAllCategoriesAdmin(),
    getProductOrderItemsAdmin(),
  ]);

  const categoryRows: ProductOrderCategory[] = categories.map((category) => ({
    id: category.id,
    name: category.name,
    slug: category.slug,
    isActive: category.isActive,
    products: products
      .filter((product) => product.categoryId === category.id)
      .sort(
        (a, b) =>
          a.categorySortOrder - b.categorySortOrder ||
          b.createdAt.localeCompare(a.createdAt)
      )
      .map((product) => ({
        id: product.id,
        name: product.name,
        slug: product.slug,
        imageUrl: product.imageUrl,
        price: product.price,
        isActive: product.isActive,
      })),
  }));

  const uncategorizedCount = products.filter(
    (product) => !product.categoryId
  ).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">ترتيب المنتجات داخل التصنيفات</h1>
        <p className="mt-1 text-sm text-muted">
          تحكم في ترتيب ظهور المنتجات داخل كل تصنيف في صفحة المنتجات — استخدم
          الأسهم لرفع أو خفض ترتيب المنتج. ترتيب «كل المنتجات» العام يظل كما هو
          من صفحة المنتجات.
        </p>
      </header>

      {categories.length === 0 ? (
        <EmptyState
          icon={ArrowUpDown}
          title="لا توجد تصنيفات بعد"
          description="أضف تصنيفات من صفحة التصنيفات أولًا، ثم ارجع هنا لترتيب المنتجات داخل كل تصنيف."
        />
      ) : (
        <ProductOrderManager categories={categoryRows} />
      )}

      {uncategorizedCount > 0 ? (
        <p className="text-xs leading-6 text-muted">
          يوجد {formatNumber(uncategorizedCount)} منتجًا بدون تصنيف — لن تظهر في
          أي تصنيف حتى تربطهم بتصنيف من صفحة تعديل المنتج.
        </p>
      ) : null}
    </div>
  );
}
