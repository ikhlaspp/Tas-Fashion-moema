import { OrderPage } from "@/components/commerce/order-pages";
export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return <OrderPage id={orderId} payment />;
}
