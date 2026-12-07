import { redirect } from "next/navigation";

export default async function SaleIndex({ params }: PageProps<"/seller/sales/[id]">) {
  const { id } = await params;
  redirect(`/seller/sales/${id}/edit/basics`);
}
