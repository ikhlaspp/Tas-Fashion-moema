export const demoId = (group, number) => `de000000-0000-4000-8${group}00-${String(number).padStart(12, "0")}`;
export const demoAdmin = { id: demoId(6, 1), email: "demo-admin@example.com", name: "MOEMA Admin" };

export function demoFixtures(origin) {
  const image = (bucket, name) => `${origin}/storage/v1/object/public/${bucket}/demo/${name}.webp`;
  const colors = [
    ["Black", "#171717"], ["Cream", "#EADFCB"], ["Brown", "#825A3C"], ["Olive", "#89801D"],
  ].map(([name, hex], index) => ({ id: demoId(1, index + 1), name, hex }));
  /** @type {Array<[string, string, string, number]>} */
  const models = [
    ["Aurora", "Black", "Totes", 349000], ["Aurora", "Cream", "Totes", 349000],
    ["Luna", "Brown", "Shoulder Bags", 279000], ["Luna", "Black", "Shoulder Bags", 279000],
    ["Aria", "Cream", "Crossbody", 249000], ["Mila", "Olive", "Mini Bags", 199000],
    ["Nara", "Black", "Clutches", 229000], ["Alma", "Brown", "Backpacks", 399000],
  ];
  const products = models.map(([model, color, category, price], index) => ({
    id: demoId(2, index + 1), name: `${model} ${color}`, baseName: `${model}`,
    slug: `demo-${model}-${color}`.toLowerCase(), sku: `MOEMA-${String(index + 1).padStart(3, "0")}`,
    color, category, price, stock: 20, is_archived: false,
    dimensions: "28 cm x 12 cm x 22 cm",
    description: "Tas MOEMA dengan desain elegan untuk melengkapi aktivitas sehari-hari.",
    images: [image("product-images", `bag-${index + 1}`)],
  }));
  const states = [["pending", "idle"], ["paid", "processing"], ["paid", "shipped"], ["paid", "delivered"], ["failed", "idle"]];
  const orders = states.map(([paymentStatus, shippingStatus], index) => {
    const product = products[index];
    if (paymentStatus === "paid") product.stock -= 1;
    return {
      id: demoId(4, index + 1), customerName: `Customer ${index + 1}`,
      customerEmail: `customer-${index + 1}@example.com`, customerPhone: "000000000000",
      address: "DEMO ONLY — Jalan Contoh No. 1, Jakarta 00000. Jangan dikirim.",
      subtotal: product.price, shippingFee: 0, total: product.price,
      paymentStatus, shippingStatus, stockApplied: paymentStatus === "paid",
      trackingNumber: ["shipped", "delivered"].includes(shippingStatus) ? `MOEMA-TRACK-${index + 1}` : null,
      idempotencyKey: demoId(7, index + 1),
    };
  });
  const items = orders.map((order, index) => ({
    id: demoId(5, index + 1), orderId: order.id, productId: products[index].id,
    quantity: 1, price: products[index].price, productName: products[index].name,
    productColor: products[index].color, productImage: products[index].images[0],
  }));
  const showcases = [
    { title: "The MOEMA Collection", subtitle: "MOEMA / NEW COLLECTION", image_url: image("showcase-images", "hero-banner"), link_url: "/catalog", position: 0 },
    { title: "Everyday Totes — Demo", subtitle: "Designed for your everyday", image_url: image("product-images", "bag-1"), link_url: "/catalog?category=totes", position: 1 },
    { title: "Small Essentials — Demo", subtitle: "Explore the mini collection", image_url: image("product-images", "bag-6"), link_url: "/catalog?category=mini-bags", position: 2 },
  ].map((entry, index) => ({ id: demoId(3, index + 1), ...entry, is_active: true }));
  return { Color: colors, Product: products, Showcase: showcases, Order: orders, OrderItem: items };
}
