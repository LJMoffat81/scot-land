import type { Metadata } from "next";
import ContentPageFooter from "@/components/ContentPageFooter";
import ResearchBanner from "@/components/ResearchBanner";
import SiteNav from "@/components/SiteNav";
import {
  NOT_FOUND_BODY,
  NOT_FOUND_HEADING,
  NOT_FOUND_LINK,
  NOT_FOUND_TITLE,
} from "@/lib/notFoundCopy";

// 404-WORDING-1: unknown URLs get the content-page chrome (nav, one standard
// research banner, footer) and a way back to the map. Next sends HTTP 404.
export const metadata: Metadata = {
  title: NOT_FOUND_TITLE,
};

export default function NotFound() {
  return (
    <main className="methodology-page" data-testid="not-found-page">
      <SiteNav />
      <h1>{NOT_FOUND_HEADING}</h1>
      <ResearchBanner />
      <p data-testid="not-found-body">{NOT_FOUND_BODY}</p>
      <p>
        <a className="not-found-back" href="/" data-testid="not-found-back">
          {NOT_FOUND_LINK}
        </a>
      </p>
      <ContentPageFooter />
    </main>
  );
}
