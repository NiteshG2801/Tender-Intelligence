import { redirect } from 'next/navigation';

export default function TenderIndexPage({ params }: { params: { id: string } }) {
  redirect(`/tenders/${params.id}/upload`);
}
