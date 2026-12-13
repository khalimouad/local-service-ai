import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontBySlug } from "@/lib/data/storefront";
import { StorefrontView } from "@/components/StorefrontView";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getStorefrontBySlug(slug);

  if (!data) {
    return { title: "Business Not Found" };
  }

  const { client } = data;
  const title = client.tagline
    ? `${client.business_name} — ${client.tagline}`
    : client.business_name;
  const description =
    client.description ||
    `Get instant service quotes and pricing from ${client.business_name}.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: client.hero_image_url ? [{ url: client.hero_image_url }] : undefined,
    },
  };
}

export default async function ClientStorefrontPage({ params }: PageProps) {
  const { slug } = await params;
  const data = await getStorefrontBySlug(slug);

  if (!data) {
    notFound();
  }

  const { client, reviews } = data;

  const avgRating =
    reviews.length > 0
      ? Number((reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1))
      : undefined;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: client.business_name,
    description: client.description || client.tagline || undefined,
    image: client.hero_image_url || client.logo_url || undefined,
    telephone: client.phone_number || undefined,
    address: client.address
      ? {
          "@type": "PostalAddress",
          streetAddress: client.address,
        }
      : undefined,
    aggregateRating:
      avgRating && reviews.length > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: avgRating,
            reviewCount: reviews.length,
          }
        : undefined,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <StorefrontView data={data} />
    </>
  );
}
