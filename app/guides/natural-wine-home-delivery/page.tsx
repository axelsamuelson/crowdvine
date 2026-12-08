import type { Metadata } from "next";

import { FaqGuideLinkTracker } from "@/components/faq/faq-guide-link-tracker";
import { naturalWineHomeDeliveryArticle } from "@/lib/guides/articles/natural-wine-home-delivery";
import {
  buildArticleGuideMetadata,
  renderArticleGuidePage,
} from "@/lib/guides/render-article-guide";

export const revalidate = 600;

export function generateMetadata(): Promise<Metadata> {
  return buildArticleGuideMetadata(naturalWineHomeDeliveryArticle, "en");
}

export default async function NaturalWineHomeDeliveryGuidePage() {
  return (
    <>
      {await renderArticleGuidePage(naturalWineHomeDeliveryArticle, "en")}
      <FaqGuideLinkTracker locale="en" />
    </>
  );
}
