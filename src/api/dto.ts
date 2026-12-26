// Rows → what the Mini App gets. Hidden products, other people's reserves and the team's notes never leave the server.
import type { BannerDto, CardDto, CategoryDto, Delivery, OrderDto, ProductDto, VariantDto } from "../../shared/types";
import type { AdminOrder, Banner, CatalogProduct, Category, Product, Variant } from "../data/types";
import { available } from "../shop/stock";

/** `covers`: photos of the preset's categories. */
export const categoryDto = (covers: Readonly<Record<string, string>>) => ({ id, nameUk, nameEn, icon, tint }: Category): CategoryDto => ({ id, nameUk, nameEn, icon, tint, image: covers[id] ?? null });
export const bannerDto = ({ id, image, titleUk, titleEn, link }: Banner): BannerDto => ({ id, image, titleUk, titleEn, link });

const variantDto = (v: Variant): VariantDto => ({
  id: v.id,
  labelUk: v.labelUk,
  labelEn: v.labelEn,
  amount: v.amount,
  unit: v.unit,
  price: v.price,
  oldPrice: v.oldPrice,
  stock: available(v),
  reserved: 0,
});

export const cardDto = (p: CatalogProduct): CardDto => ({
  id: p.id,
  categoryId: p.categoryId,
  nameUk: p.nameUk,
  nameEn: p.nameEn,
  image: p.images[0]?.src ?? null,
  skinTypes: p.skinTypes,
  concerns: p.concerns,
  badges: p.badges,
  popularity: p.popularity,
  sort: p.sort,
  searchText: p.searchText,
  variants: p.variants.map(variantDto),
});

export const productDto = (p: Product): ProductDto => ({
  ...cardDto(p),
  shortUk: p.shortUk,
  shortEn: p.shortEn,
  descUk: p.descUk,
  descEn: p.descEn,
  usageUk: p.usageUk,
  usageEn: p.usageEn,
  cautionsUk: p.cautionsUk,
  cautionsEn: p.cautionsEn,
  ingredients: p.ingredients,
  images: p.images.map((i) => i.src),
});

export const orderDto = (o: AdminOrder): OrderDto => ({
  id: o.id,
  no: o.no,
  status: o.status,
  paymentMethod: o.paymentMethod,
  itemsTotal: o.itemsTotal,
  discount: o.discount,
  deliveryCost: o.deliveryCost,
  total: o.total,
  promoCode: o.promoCode,
  contactName: o.contactName,
  phone: o.phone,
  delivery: JSON.parse(o.delivery) as Delivery,
  comment: o.comment,
  ttn: o.ttn,
  cancelReason: o.cancelReason,
  holdUntil: o.holdUntil,
  createdAt: o.createdAt,
  items: o.items.map(({ variantId, productId, nameUk, nameEn, labelUk, labelEn, price, qty, image }) => ({ variantId, productId, nameUk, nameEn, labelUk, labelEn, price, qty, image })),
});
