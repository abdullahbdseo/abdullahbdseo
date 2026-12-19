import { NextResponse } from "next/server";
import { PUBLIC_CMS_KEYS, readCmsDoc, readCmsDocsByKeys, isServerFirestoreAvailable } from "@/lib/firebase-admin";
import * as staticData from "@/lib/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const section = searchParams.get("section");

    // Block requests for non-public / sensitive document keys
    if (section && !PUBLIC_CMS_KEYS.includes(section)) {
      return NextResponse.json({ success: false, error: "Section not found" }, { status: 404 });
    }

    // Default to bundled public data only
    const result = {
      siteSettings: staticData.siteSettings || {},
      serviceCategories: staticData.serviceCategories || [],
      services: staticData.services || [],
      pricingPlans: staticData.pricingPlans || staticData.pricingRetainers || [],
      pricingRetainers: staticData.pricingRetainers || staticData.pricingPlans || [],
      caseStudies: staticData.caseStudies || [],
      testimonials: staticData.testimonials || [],
      blogPosts: staticData.blogPosts || [],
      faqs: staticData.faqs || staticData.globalFaqs || [],
      processSteps: staticData.processSteps || [],
      freeTools: staticData.freeTools || [],
      backlinkCalculator: staticData.backlinkCalculator || null,
    };

    if (isServerFirestoreAvailable()) {
      try {
        if (section) {
          const single = await readCmsDoc(section);
          if (single.exists && single.value !== undefined) {
            result[section] = single.value;
          }
        } else {
          // Strict allowlist fetch — NEVER exposes admin_credentials, orders, inquiries, leads, or logs
          const cloudDocs = await readCmsDocsByKeys(PUBLIC_CMS_KEYS);
          for (const key of PUBLIC_CMS_KEYS) {
            if (cloudDocs[key] !== undefined) {
              result[key] = cloudDocs[key];
            }
          }
        }

        // Ensure newly added built-in tools are not lost if Firestore has older freeTools
        if (Array.isArray(result.freeTools) && Array.isArray(staticData.freeTools)) {
          const existingSlugs = new Set(result.freeTools.map((t) => t.slug));
          staticData.freeTools.forEach((defaultTool) => {
            if (!existingSlugs.has(defaultTool.slug)) {
              result.freeTools.push(defaultTool);
            }
          });
        }

        // Ensure newly published blog posts from lib/data.js are not lost if Firestore has older blogPosts
        if (Array.isArray(result.blogPosts) && Array.isArray(staticData.blogPosts)) {
          const existingBlogSlugs = new Set(result.blogPosts.map((p) => p.slug || p.id));
          const newStaticPosts = staticData.blogPosts.filter(
            (p) => !existingBlogSlugs.has(p.slug || p.id)
          );
          if (newStaticPosts.length > 0) {
            result.blogPosts = [...newStaticPosts, ...result.blogPosts];
          }
        }

        if (!result.backlinkCalculator && staticData.backlinkCalculator) {
          result.backlinkCalculator = staticData.backlinkCalculator;
        }
      } catch (fbErr) {
        console.warn("Firestore fetch error in /api/cms:", fbErr.message);
      }
    }

    const headers = {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    };

    if (section) {
      return NextResponse.json({ success: true, data: result[section] }, { headers });
    }

    return NextResponse.json({ success: true, data: result }, { headers });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
